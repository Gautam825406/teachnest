"""Student-facing mobile API (Phase 3).

OTP auth: demo OTP "123456" when no SMS provider is configured. When
MSG91_API_KEY is set the OTP is sent by MSG91 SMS (and verified against
the stored OTP); Exotel SMS is used as a fallback provider when its
credentials are set. Password auth (v3.1.0): POST /student/auth/register
and POST /student/auth/login create / sign in a student with a bcrypt
password — no OTP needed. Demo purchase creates a real SUCCESS Order with
a DEMO- transaction id; real purchases go through Cashfree (Phase 4).
All endpoints are tenant-scoped to the authenticated student's tenant.
"""
import secrets
import uuid
from datetime import datetime, timedelta

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from jose import jwt
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .. import config as cfg
from ..config import ALGORITHM, SECRET_KEY
from ..database import get_db
from ..deps import get_current_student
from ..security import hash_password, verify_password
from .integrations import (
    create_cashfree_order,
    fetch_cashfree_payments,
    mark_paid_and_grant,
    new_order_id,
    txn_out,
)
from ..tenant_cashfree import resolve_tenant_cashfree
from ..models import (
    Banner,
    Bundle,
    Course,
    CourseVideo,
    CurrentAffair,
    Ebook,
    Enquiry,
    Job,
    Note,
    Notification,
    Order,
    OtpUsage,
    PaymentTransaction,
    PreviousPaper,
    Question,
    Score,
    Seminar,
    Student,
    StudentTestAssignment,
    Subject,
    Submission,
    Teacher,
    Tenant,
    TestAssignment,
    TestSeries,
    Testimonial,
    Topper,
    Topic,
    VideoAssignment,
    YoutubeVideo,
)
from ..schemas import (
    BannerOut,
    BundleOut,
    CourseOut,
    CurrentAffairOut,
    EbookOut,
    EnquiryOut,
    JobOut,
    NoteOut,
    NotificationOut,
    OrderOut,
    PaginatedBanners,
    PaginatedBundles,
    PaginatedCourses,
    PaginatedCurrentAffairs,
    PaginatedEbooks,
    PaginatedJobs,
    PaginatedNotes,
    PaginatedNotifications,
    PaginatedOrders,
    PaginatedPreviousPapers,
    PaginatedScores,
    PaginatedSeminars,
    PaginatedTestSeriess,
    PaginatedTestimonials,
    PaginatedToppers,
    PaginatedYoutubeVideos,
    PreviousPaperOut,
    ScoreOut,
    SeminarOut,
    StudentTestAssignmentOut,
    SubmissionOut,
    TeacherOut,
    TestSeriesOut,
    TestimonialOut,
    TopperOut,
    VideoAssignmentOut,
    TestAssignmentOut,
    YoutubeVideoOut,
    mask_phone,
)

router = APIRouter(prefix="/student", tags=["student"])

DEMO_OTP = "123456"
_OPTION_LETTERS = ("A", "B", "C", "D")


class PaginatedTeachers(BaseModel):
    """{items, total} teacher list (admin teachers endpoint is unpaginated,
    so this shape is defined here for the student API)."""

    items: list[TeacherOut]
    total: int


# ---------- Request bodies ----------
class RequestOtpIn(BaseModel):
    org_code: str
    phone: str


class VerifyOtpIn(BaseModel):
    org_code: str
    phone: str
    otp: str
    name: str | None = None


class RegisterIn(BaseModel):
    org_code: str
    name: str
    phone: str
    password: str


class PasswordLoginIn(BaseModel):
    org_code: str
    phone: str
    password: str


class AttemptIn(BaseModel):
    # {question_id: selected_option_index} — index 0..3 maps to options A..D.
    answers: dict[str, int] = {}


class VideoSubmitIn(BaseModel):
    text: str | None = None
    file_name: str | None = None


class EnquiryIn(BaseModel):
    name: str | None = None
    message: str
    enquiry_type_id: int | None = None


class StudentCreateOrderIn(BaseModel):
    item_type: str  # course|bundle
    item_id: int


class StudentVerifyIn(BaseModel):
    order_id: str


# ---------- Helpers ----------
def _validate_phone(phone: str) -> str:
    if not isinstance(phone, str) or not phone.isdigit() or len(phone) != 10:
        raise HTTPException(status_code=400, detail="phone must be exactly 10 digits")
    return phone


def _tenant_by_org_code(db: Session, org_code: str) -> Tenant:
    tenant = db.query(Tenant).filter(Tenant.org_code == org_code).first()
    if tenant is None:
        raise HTTPException(status_code=404, detail="Organisation not found")
    return tenant


def _require_not_suspended(tenant: Tenant) -> None:
    """Suspension is enforced at login only: existing student sessions
    are NOT revoked — JWTs are stateless and stay valid until they expire."""
    if tenant.suspended:
        raise HTTPException(status_code=403, detail="Institute suspended")


def _course_list(db: Session, tenant_id: int, course_ids: list) -> list:
    if not course_ids:
        return []
    courses = db.query(Course).filter(Course.tenant_id == tenant_id, Course.id.in_(course_ids)).all()
    by_id = {c.id: c for c in courses}
    return [{"id": cid, "title": by_id[cid].title} if cid in by_id else {"id": cid} for cid in course_ids]


def _student_profile(db: Session, student: Student) -> dict:
    tenant = db.query(Tenant).filter(Tenant.id == student.tenant_id).first()
    return {
        "id": student.id,
        "name": student.name,
        "phone": student.phone,
        "masked_phone": mask_phone(student.phone),
        "email": student.email,
        "city": student.city,
        "state": student.state,
        "signup_date": student.signup_date,
        "courses": _course_list(db, student.tenant_id, student.course_ids or []),
        "tenant_id": student.tenant_id,
        "tenant_name": tenant.name if tenant else "",
        "org_code": tenant.org_code if tenant else "",
    }


def _list(q, page: int, per_page: int, order):
    total = q.count()
    items = q.order_by(order).offset((page - 1) * per_page).limit(per_page).all()
    return {"items": items, "total": total}


def _student_token(student: Student) -> str:
    payload = {
        "sub": f"student:{student.id}",
        "tenant_id": student.tenant_id,
        "username": student.phone,
        "role": "student",
        "exp": datetime.utcnow() + timedelta(days=7),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def _order_dict(order: Order) -> dict:
    return {**OrderOut.model_validate(order).model_dump(), "demo_purchase": True}


def _send_otp_sms(phone: str, otp: str) -> str | None:
    """Send `otp` by SMS. Returns the provider used, or None if no SMS
    provider is configured. Raises on provider failure (caller falls back
    to demo mode)."""
    if cfg.msg91_api_key():
        resp = httpx.get(
            "https://api.msg91.com/api/v5/otp",
            params={"authkey": cfg.msg91_api_key(), "mobile": f"91{phone}", "otp": otp},
            timeout=30,
        )
        resp.raise_for_status()
        return "msg91"
    if cfg.exotel_sid() and (cfg.exotel_api_key() or cfg.exotel_token()):
        # Exotel SMS API: POST /v1/Accounts/{sid}/Sms/send.json
        resp = httpx.post(
            f"https://api.exotel.com/v1/Accounts/{cfg.exotel_sid()}/Sms/send.json",
            auth=(cfg.exotel_api_key(), cfg.exotel_token()),
            data={"From": cfg.exotel_sid(), "To": f"91{phone}",
                  "Body": f"Your TeachNest OTP is {otp}. Do not share it."},
            timeout=30,
        )
        resp.raise_for_status()
        return "exotel"
    return None


# ---------- Auth (OTP; demo when no SMS provider is configured) ----------
@router.post("/auth/request-otp")
def request_otp(payload: RequestOtpIn, db: Session = Depends(get_db)):
    tenant = _tenant_by_org_code(db, payload.org_code)
    _validate_phone(payload.phone)
    provider = cfg.sms_provider()
    if provider is None:
        return {
            "demo": True,
            "demo_otp": DEMO_OTP,
            "message": f"Demo OTP — SMS not configured. Use OTP {DEMO_OTP} to sign in to {tenant.name}.",
        }
    otp = f"{secrets.randbelow(900000) + 100000:06d}"
    try:
        used = _send_otp_sms(payload.phone, otp)
    except httpx.HTTPError:
        return {
            "demo": True,
            "demo_otp": DEMO_OTP,
            "message": f"SMS via {provider} failed — demo OTP {DEMO_OTP} issued instead.",
        }
    db.add(OtpUsage(tenant_id=tenant.id, otp=otp, mobile=payload.phone))
    db.commit()
    return {"demo": False, "message": f"OTP sent via SMS ({used}) to +91 {payload.phone}."}


@router.post("/auth/verify")
def verify_otp(payload: VerifyOtpIn, db: Session = Depends(get_db)):
    tenant = _tenant_by_org_code(db, payload.org_code)
    _require_not_suspended(tenant)
    _validate_phone(payload.phone)
    if cfg.sms_provider() is not None:
        # Real-SMS mode: accept the latest stored OTP for this mobile.
        latest = (
            db.query(OtpUsage)
            .filter(OtpUsage.tenant_id == tenant.id, OtpUsage.mobile == payload.phone)
            .order_by(OtpUsage.id.desc())
            .first()
        )
        if latest is None or latest.otp != payload.otp:
            raise HTTPException(status_code=400, detail="Invalid OTP")
    elif payload.otp != DEMO_OTP:
        raise HTTPException(status_code=400, detail="Invalid OTP")
    student = (
        db.query(Student)
        .filter(Student.tenant_id == tenant.id, Student.phone == payload.phone)
        .first()
    )
    if student is None:
        if not payload.name:
            raise HTTPException(status_code=400, detail="name is required for first registration")
        student = Student(tenant_id=tenant.id, name=payload.name, phone=payload.phone)
        db.add(student)
        db.commit()
        db.refresh(student)
    return {
        "access_token": _student_token(student),
        "token_type": "bearer",
        "student": _student_profile(db, student),
    }


# ---------- Auth (password; no OTP needed) ----------
@router.post("/auth/register", status_code=201)
def register_password(payload: RegisterIn, db: Session = Depends(get_db)):
    """Create a student account with a password — no OTP. Returns the same
    token shape as OTP verify, so the app logs the student in directly."""
    tenant = _tenant_by_org_code(db, payload.org_code)
    _require_not_suspended(tenant)
    _validate_phone(payload.phone)
    name = (payload.name or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="name is required")
    if len(payload.password or "") < 6:
        raise HTTPException(status_code=400, detail="password must be at least 6 characters")
    existing = (
        db.query(Student)
        .filter(Student.tenant_id == tenant.id, Student.phone == payload.phone)
        .first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail="An account already exists for this mobile number — log in instead.",
        )
    student = Student(
        tenant_id=tenant.id,
        name=name,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    return {
        "access_token": _student_token(student),
        "token_type": "bearer",
        "student": _student_profile(db, student),
    }


@router.post("/auth/login")
def login_password(payload: PasswordLoginIn, db: Session = Depends(get_db)):
    """Log in a registered student with a password (no OTP)."""
    tenant = _tenant_by_org_code(db, payload.org_code)
    _require_not_suspended(tenant)
    _validate_phone(payload.phone)
    student = (
        db.query(Student)
        .filter(Student.tenant_id == tenant.id, Student.phone == payload.phone)
        .first()
    )
    if student is None:
        raise HTTPException(
            status_code=404,
            detail="No account found for this mobile number — create an account or log in with OTP.",
        )
    if not student.password_hash:
        raise HTTPException(
            status_code=401,
            detail="This account has no password yet — log in with OTP instead.",
        )
    if not verify_password(payload.password or "", student.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect password")
    return {
        "access_token": _student_token(student),
        "token_type": "bearer",
        "student": _student_profile(db, student),
    }


# ---------- Profile / home ----------
@router.get("/me")
def me(student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    return _student_profile(db, student)


@router.get("/home")
def home(student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    tid = student.tenant_id
    return {
        "banners": [
            BannerOut.model_validate(b).model_dump()
            for b in db.query(Banner).filter(Banner.tenant_id == tid).order_by(Banner.weight.desc(), Banner.id).limit(5).all()
        ],
        "featured_courses": [
            CourseOut.model_validate(c).model_dump()
            for c in db.query(Course).filter(Course.tenant_id == tid).order_by(Course.id).limit(5).all()
        ],
        "test_series": [
            TestSeriesOut.model_validate(t).model_dump()
            for t in db.query(TestSeries).filter(TestSeries.tenant_id == tid).order_by(TestSeries.id).limit(5).all()
        ],
        "current_affairs": [
            CurrentAffairOut.model_validate(c).model_dump()
            for c in db.query(CurrentAffair).filter(CurrentAffair.tenant_id == tid).order_by(CurrentAffair.id.desc()).limit(5).all()
        ],
        "jobs": [
            JobOut.model_validate(j).model_dump()
            for j in db.query(Job).filter(Job.tenant_id == tid).order_by(Job.id.desc()).limit(5).all()
        ],
        "toppers": [
            TopperOut.model_validate(t).model_dump()
            for t in db.query(Topper).filter(Topper.tenant_id == tid).order_by(Topper.rank, Topper.id).limit(5).all()
        ],
        "testimonials": [
            TestimonialOut.model_validate(t).model_dump()
            for t in db.query(Testimonial).filter(Testimonial.tenant_id == tid).order_by(Testimonial.id.desc()).limit(5).all()
        ],
    }


# ---------- Courses ----------
@router.get("/courses", response_model=PaginatedCourses)
def list_courses(
    search: str | None = None,
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    q = db.query(Course).filter(Course.tenant_id == student.tenant_id)
    if search:
        q = q.filter(Course.title.ilike(f"%{search}%"))
    return _list(q, page, per_page, Course.position)


@router.get("/courses/{course_id}", response_model=CourseOut)
def get_course(course_id: int, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    course = db.query(Course).filter(Course.id == course_id, Course.tenant_id == student.tenant_id).first()
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    return course


@router.get("/courses/{course_id}/content")
def get_course_content(course_id: int, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    """Nested read-only course content: subjects -> topics -> videos,
    plus course-level videos (no topic). Same access as course detail:
    tenant-scoped, no enrolment check."""
    course = db.query(Course).filter(Course.id == course_id, Course.tenant_id == student.tenant_id).first()
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    tid = student.tenant_id
    videos = (
        db.query(CourseVideo)
        .filter(CourseVideo.tenant_id == tid, CourseVideo.course_id == course.id)
        .order_by(CourseVideo.order, CourseVideo.id)
        .all()
    )

    def _video_dict(v: CourseVideo) -> dict:
        return {
            "id": v.id,
            "title": v.title,
            "video_url": v.video_url,
            "duration_seconds": v.duration_seconds,
            "order": v.order,
            "is_free_preview": v.is_free_preview,
        }

    videos_by_topic: dict[int, list] = {}
    for v in videos:
        if v.topic_id is not None:
            videos_by_topic.setdefault(v.topic_id, []).append(_video_dict(v))

    subjects = (
        db.query(Subject)
        .filter(Subject.tenant_id == tid, Subject.course_id == course.id)
        .order_by(Subject.order, Subject.id)
        .all()
    )
    subject_ids = [s.id for s in subjects]
    topics = (
        db.query(Topic)
        .filter(Topic.tenant_id == tid, Topic.subject_id.in_(subject_ids))
        .order_by(Topic.order, Topic.id)
        .all()
        if subject_ids
        else []
    )
    topics_by_subject: dict[int, list] = {}
    for t in topics:
        topics_by_subject.setdefault(t.subject_id, []).append(
            {
                "id": t.id,
                "name": t.name,
                "description": t.description,
                "order": t.order,
                "videos": videos_by_topic.get(t.id, []),
            }
        )

    return {
        "course": CourseOut.model_validate(course).model_dump(),
        "subjects": [
            {
                "id": s.id,
                "name": s.name,
                "description": s.description,
                "order": s.order,
                "topics": topics_by_subject.get(s.id, []),
            }
            for s in subjects
        ],
        "videos": [_video_dict(v) for v in videos if v.topic_id is None],
    }


@router.post("/courses/{course_id}/purchase")
def purchase_course(course_id: int, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    course = db.query(Course).filter(Course.id == course_id, Course.tenant_id == student.tenant_id).first()
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    existing = (
        db.query(Order)
        .filter(
            Order.tenant_id == student.tenant_id,
            Order.student_id == student.id,
            Order.status == "SUCCESS",
        )
        .all()
    )
    for order in existing:
        if course.title in (order.items or []):
            return _order_dict(order)
    order = Order(
        tenant_id=student.tenant_id,
        student_id=student.id,
        student_name=student.name,
        contact=student.phone,
        status="SUCCESS",
        transaction_id=f"DEMO-{uuid.uuid4().hex[:8].upper()}",
        amount=course.price,
        items=[course.title],
    )
    db.add(order)
    course_ids = list(student.course_ids or [])
    if course.id not in course_ids:
        course_ids.append(course.id)
        student.course_ids = course_ids
    db.commit()
    db.refresh(order)
    return _order_dict(order)


@router.get("/my-courses", response_model=PaginatedCourses)
def my_courses(student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    ids = student.course_ids or []
    q = db.query(Course).filter(Course.tenant_id == student.tenant_id, Course.id.in_(ids)) if ids else db.query(Course).filter(False)
    return _list(q, 1, 100, Course.id)


@router.get("/my-orders", response_model=PaginatedOrders)
def my_orders(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    q = db.query(Order).filter(Order.tenant_id == student.tenant_id, Order.student_id == student.id)
    return _list(q, page, per_page, Order.id.desc())


# ---------- Cashfree payments (Phase 4) ----------
@router.post("/payments/create-order", status_code=201)
def student_create_order(payload: StudentCreateOrderIn, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    # Per-tenant Cashfree keys (DB first, env fallback); honest 503 when
    # the tenant has neither.
    cf_app_id, cf_secret, cf_env = resolve_tenant_cashfree(db, student.tenant_id)
    if not (cf_app_id and cf_secret):
        raise HTTPException(status_code=503, detail="Cashfree not configured")
    item_type = payload.item_type.lower()
    if item_type == "course":
        item = db.query(Course).filter(Course.id == payload.item_id, Course.tenant_id == student.tenant_id).first()
        if item is None:
            raise HTTPException(status_code=404, detail="Course not found")
        price = item.price
    elif item_type == "bundle":
        item = db.query(Bundle).filter(Bundle.id == payload.item_id, Bundle.tenant_id == student.tenant_id).first()
        if item is None:
            raise HTTPException(status_code=404, detail="Bundle not found")
        price = item.price
    else:
        raise HTTPException(status_code=400, detail="item_type must be course|bundle")
    if price is None or price <= 0:
        raise HTTPException(status_code=400, detail="This item has no price set")
    order_id = new_order_id(student.tenant_id)
    txn = PaymentTransaction(
        tenant_id=student.tenant_id,
        order_id=order_id,
        item_type=item_type,
        item_id=payload.item_id,
        student_id=student.id,
        amount=int(round(price * 100)),
        currency="INR",
        status="PENDING",
    )
    db.add(txn)
    db.commit()
    db.refresh(txn)
    cf = create_cashfree_order(
        order_id,
        price,
        customer_id=f"student-{student.id}",
        customer_phone=student.phone,
        app_id=cf_app_id,
        secret=cf_secret,
        env=cf_env,
    )
    txn.cashfree_order_id = cf.get("cf_order_id") or cf.get("order_id") or ""
    txn.payment_session_id = cf.get("payment_session_id") or ""
    db.commit()
    db.refresh(txn)
    payment_link = cf.get("payment_link")
    if not payment_link and isinstance(cf.get("payments"), dict):
        payment_link = cf["payments"].get("url")
    return {
        "order_id": txn.order_id,
        "cashfree_order_id": txn.cashfree_order_id,
        "payment_session_id": txn.payment_session_id,
        "payment_link": payment_link,
        "amount": txn.amount,
        "amount_rupees": price,
        "status": txn.status,
    }


@router.post("/payments/verify")
def student_verify_payment(payload: StudentVerifyIn, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    cf_app_id, cf_secret, cf_env = resolve_tenant_cashfree(db, student.tenant_id)
    if not (cf_app_id and cf_secret):
        raise HTTPException(status_code=503, detail="Cashfree not configured")
    txn = (
        db.query(PaymentTransaction)
        .filter(
            PaymentTransaction.tenant_id == student.tenant_id,
            PaymentTransaction.order_id == payload.order_id,
            PaymentTransaction.student_id == student.id,
        )
        .first()
    )
    if txn is None:
        raise HTTPException(status_code=404, detail="Payment not found")
    if not txn.cashfree_order_id:
        return {"order_id": txn.order_id, "status": txn.status}
    payments = fetch_cashfree_payments(
        txn.cashfree_order_id, app_id=cf_app_id, secret=cf_secret, env=cf_env
    )
    paid = any(
        str(p.get("payment_status") or p.get("paymentStatus") or "").upper() == "SUCCESS"
        for p in payments
        if isinstance(p, dict)
    )
    if paid:
        mark_paid_and_grant(db, txn)
    return {"order_id": txn.order_id, "status": txn.status, "payments_checked": len(payments)}


@router.get("/payments/{order_id}")
def student_get_payment(order_id: str, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    txn = (
        db.query(PaymentTransaction)
        .filter(
            PaymentTransaction.tenant_id == student.tenant_id,
            PaymentTransaction.order_id == order_id,
            PaymentTransaction.student_id == student.id,
        )
        .first()
    )
    if txn is None:
        raise HTTPException(status_code=404, detail="Payment not found")
    return txn_out(txn)


@router.get("/live/config")
def student_live_config(student: Student = Depends(get_current_student)):
    """Student-scoped live-class config (Phase 4).

    The admin /api/live/config requires an admin token, so students get
    this endpoint instead. Same shape, no secrets, no fake join URL.
    """
    provider = cfg.live_provider()
    return {"provider": provider, "configured": provider is not None, "join_url_template": None}


# ---------- Content ----------
@router.get("/videos", response_model=PaginatedYoutubeVideos)
def list_videos(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return _list(db.query(YoutubeVideo).filter(YoutubeVideo.tenant_id == student.tenant_id), page, per_page, YoutubeVideo.id.desc())


@router.get("/notes", response_model=PaginatedNotes)
def list_notes(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return _list(db.query(Note).filter(Note.tenant_id == student.tenant_id), page, per_page, Note.id.desc())


@router.get("/previous-papers", response_model=PaginatedPreviousPapers)
def list_previous_papers(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return _list(db.query(PreviousPaper).filter(PreviousPaper.tenant_id == student.tenant_id), page, per_page, PreviousPaper.id.desc())


@router.get("/ebooks", response_model=PaginatedEbooks)
def list_ebooks(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return _list(db.query(Ebook).filter(Ebook.tenant_id == student.tenant_id), page, per_page, Ebook.id.desc())


@router.get("/syllabus", response_model=PaginatedNotes)
def list_syllabus(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    q = db.query(Note).filter(Note.tenant_id == student.tenant_id, Note.kind == "syllabus")
    return _list(q, page, per_page, Note.id.desc())


# ---------- Test series ----------
@router.get("/test-series", response_model=PaginatedTestSeriess)
def list_test_series(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return _list(db.query(TestSeries).filter(TestSeries.tenant_id == student.tenant_id), page, per_page, TestSeries.id.desc())


@router.get("/test-series/{series_id}")
def get_test_series_detail(series_id: int, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    series = db.query(TestSeries).filter(TestSeries.id == series_id, TestSeries.tenant_id == student.tenant_id).first()
    if series is None:
        raise HTTPException(status_code=404, detail="Test series not found")
    questions = (
        db.query(Question)
        .filter(Question.tenant_id == student.tenant_id, Question.test_series_id == series_id)
        .order_by(Question.id)
        .all()
    )
    # NEVER expose the correct answer: id, question, options, marks only.
    return {
        **TestSeriesOut.model_validate(series).model_dump(),
        "questions": [
            {
                "id": q.id,
                "question": q.question_text,
                "options": [q.option_a, q.option_b, q.option_c, q.option_d],
                "marks": q.marks,
            }
            for q in questions
        ],
    }


@router.post("/test-series/{series_id}/attempt")
def attempt_test_series(series_id: int, payload: AttemptIn, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    series = db.query(TestSeries).filter(TestSeries.id == series_id, TestSeries.tenant_id == student.tenant_id).first()
    if series is None:
        raise HTTPException(status_code=404, detail="Test series not found")
    questions = (
        db.query(Question)
        .filter(Question.tenant_id == student.tenant_id, Question.test_series_id == series_id)
        .order_by(Question.id)
        .all()
    )
    total_marks = sum(q.marks for q in questions)
    score = 0.0
    correct = 0
    for q in questions:
        raw = payload.answers.get(str(q.id), payload.answers.get(q.id))  # type: ignore[arg-type]
        if raw is None:
            continue
        try:
            idx = int(raw)
        except (TypeError, ValueError):
            continue
        if 0 <= idx < len(_OPTION_LETTERS) and _OPTION_LETTERS[idx] == q.correct_option:
            score += q.marks
            correct += 1
        elif 0 <= idx < len(_OPTION_LETTERS):
            score -= q.negative_marks or 0.0
    score = max(0.0, score)
    db.add(Score(
        tenant_id=student.tenant_id,
        student_id=student.id,
        test_series_id=series.id,
        chapter_test=series.title,
        score=score,
        total_marks=total_marks,
    ))
    db.commit()
    return {"score": score, "total_marks": total_marks, "correct": correct, "total_questions": len(questions)}


@router.get("/scores", response_model=PaginatedScores)
def list_scores(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    q = db.query(Score).filter(Score.tenant_id == student.tenant_id, Score.student_id == student.id)
    return _list(q, page, per_page, Score.id.desc())


# ---------- Assignments ----------
@router.get("/assignments")
def list_assignments(student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    """Assignments for this student, each with the student's own progress:
    video -> my_submission (latest), test -> my_result. A test assignment
    aimed at one student (student_id set) is only shown to that student."""
    tid = student.tenant_id
    videos = db.query(VideoAssignment).filter(VideoAssignment.tenant_id == tid).order_by(VideoAssignment.id.desc()).all()
    tests = (
        db.query(TestAssignment)
        .filter(
            TestAssignment.tenant_id == tid,
            (TestAssignment.student_id.is_(None)) | (TestAssignment.student_id == student.id),
        )
        .order_by(TestAssignment.id.desc())
        .all()
    )
    subs: dict[int, Submission] = {}
    for sub in (
        db.query(Submission)
        .filter(Submission.tenant_id == tid, Submission.student_id == student.id)
        .order_by(Submission.id)
        .all()
    ):
        subs[sub.assignment_id] = sub  # latest wins
    results = {
        r.test_assignment_id: r
        for r in db.query(StudentTestAssignment)
        .filter(StudentTestAssignment.tenant_id == tid, StudentTestAssignment.student_id == student.id)
        .all()
    }

    def _sub(v: VideoAssignment):
        sub = subs.get(v.id)
        if sub is None:
            return None
        return {"status": sub.status, "marks": sub.marks, "feedback": sub.feedback or "", "text": sub.text or "", "submitted_at": sub.created_at.isoformat()}

    def _res(t: TestAssignment):
        r = results.get(t.id)
        if r is None:
            return None
        return {"status": r.status, "score": r.score, "total_marks": r.total_marks}

    return {
        "video_assignments": [
            {**VideoAssignmentOut.model_validate(v).model_dump(), "my_submission": _sub(v)} for v in videos
        ],
        "test_assignments": [
            {**TestAssignmentOut.model_validate(t).model_dump(), "my_result": _res(t)} for t in tests
        ],
    }


@router.post("/assignments/video/{aid}/submit", response_model=SubmissionOut, status_code=201)
def submit_video_assignment(aid: int, payload: VideoSubmitIn, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    assignment = db.query(VideoAssignment).filter(VideoAssignment.id == aid, VideoAssignment.tenant_id == student.tenant_id).first()
    if assignment is None:
        raise HTTPException(status_code=404, detail="Video assignment not found")
    obj = Submission(
        tenant_id=student.tenant_id,
        assignment_id=aid,
        student_id=student.id,
        file_url=payload.file_name or "",
        text=payload.text or "",
        status="SUBMITTED",
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.post("/assignments/test/{aid}/submit", response_model=StudentTestAssignmentOut)
def submit_test_assignment(aid: int, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    assignment = db.query(TestAssignment).filter(TestAssignment.id == aid, TestAssignment.tenant_id == student.tenant_id).first()
    if assignment is None or (assignment.student_id is not None and assignment.student_id != student.id):
        raise HTTPException(status_code=404, detail="Test assignment not found")
    total_marks = 0.0
    score = 0.0
    if assignment.test_series_id:
        total_marks = sum(
            q.marks
            for q in db.query(Question).filter(
                Question.tenant_id == student.tenant_id,
                Question.test_series_id == assignment.test_series_id,
            ).all()
        )
        # The score is the student's latest graded attempt of that test
        # (POST /test-series/{id}/attempt), never a client-supplied number.
        latest = (
            db.query(Score)
            .filter(
                Score.tenant_id == student.tenant_id,
                Score.student_id == student.id,
                Score.test_series_id == assignment.test_series_id,
            )
            .order_by(Score.id.desc())
            .first()
        )
        if latest is not None:
            score = latest.score
    existing = (
        db.query(StudentTestAssignment)
        .filter(
            StudentTestAssignment.tenant_id == student.tenant_id,
            StudentTestAssignment.test_assignment_id == aid,
            StudentTestAssignment.student_id == student.id,
        )
        .first()
    )
    if existing is not None:
        existing.score = score
        existing.total_marks = total_marks
        existing.status = "COMPLETED"
        db.commit()
        db.refresh(existing)
        return existing
    obj = StudentTestAssignment(
        tenant_id=student.tenant_id,
        test_assignment_id=aid,
        student_id=student.id,
        score=score,
        total_marks=total_marks,
        status="COMPLETED",
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


# ---------- Misc lists ----------
@router.get("/seminars", response_model=PaginatedSeminars)
def list_seminars(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return _list(db.query(Seminar).filter(Seminar.tenant_id == student.tenant_id), page, per_page, Seminar.id.desc())


@router.get("/notifications", response_model=PaginatedNotifications)
def list_notifications(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return _list(db.query(Notification).filter(Notification.tenant_id == student.tenant_id), page, per_page, Notification.id.desc())


@router.get("/teachers", response_model=PaginatedTeachers)
def list_teachers(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return _list(db.query(Teacher).filter(Teacher.tenant_id == student.tenant_id), page, per_page, Teacher.id.desc())


@router.get("/bundles", response_model=PaginatedBundles)
def list_bundles(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    return _list(db.query(Bundle).filter(Bundle.tenant_id == student.tenant_id), page, per_page, Bundle.id.desc())


# ---------- Enquiries ----------
@router.post("/enquiries", response_model=EnquiryOut, status_code=201)
def create_enquiry(payload: EnquiryIn, student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    if payload.enquiry_type_id is not None:
        from ..models import EnquiryType

        et = db.query(EnquiryType).filter(EnquiryType.id == payload.enquiry_type_id, EnquiryType.tenant_id == student.tenant_id).first()
        if et is None:
            raise HTTPException(status_code=404, detail="Enquiry type not found")
    obj = Enquiry(
        tenant_id=student.tenant_id,
        name=payload.name or student.name,
        email=student.email,
        phone=student.phone,
        message=payload.message,
        enquiry_type_id=payload.enquiry_type_id,
        status="NEW",
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj
