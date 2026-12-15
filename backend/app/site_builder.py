"""Institute public website: defaults, validation and the public payload.

Every institute gets a site at /s/<slug> the moment it is created
(``ensure_site``). The institute Admin edits it in the dashboard: an ordered
list of typed sections plus a small theme. Section text is always rendered as
plain text by the frontend (never as HTML), and every URL is restricted to
http(s) or an /uploads/ path, so saved content cannot inject script.
"""
import re
import uuid
from datetime import datetime

from sqlalchemy.orm import Session

from .models import Course, InstituteSite, Settings, Teacher, Tenant, Testimonial, Topper

SECTION_TYPES = (
    "hero", "stats", "features", "about", "courses", "teachers", "steps",
    "video", "gallery", "toppers", "testimonials", "faq", "cta", "contact",
)
# Sections that hold lists, and the keys each list item may have.
# Item keys ending in "_url" are links (validated like any other URL).
ITEM_KEYS = {
    "stats": ("value", "label"),
    "features": ("title", "text", "icon"),
    "faq": ("q", "a"),
    "steps": ("title", "text"),
    "gallery": ("image_url", "caption"),
}
TEXT_KEYS = ("title", "subtitle", "text", "cta_label", "button_label", "badge", "secondary_label")
URL_KEYS = ("image_url", "video_url")
# Hero layouts: photo beside the text, photo behind the text, or text only.
HERO_LAYOUTS = ("split", "background", "centered")
MAX_GALLERY = 24
MAX_SECTIONS = 30
MAX_ITEMS = 20
MAX_SHORT = 200
MAX_LONG = 4000
COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$")
DEFAULT_COLOR = "#2f3f6e"


class SiteError(ValueError):
    """Invalid site content (message is safe to show)."""


# ---------------------------------------------------------------------------
# Defaults
# ---------------------------------------------------------------------------
def _sid() -> str:
    return uuid.uuid4().hex[:10]


def default_sections(name: str) -> list[dict]:
    return [
        {"id": _sid(), "type": "hero", "visible": True, "layout": "split",
         "badge": "Admissions open",
         "title": f"Learn with {name}",
         "subtitle": "Expert teachers, recorded and live classes, test series and doubt support — everything you need to crack your exams.",
         "cta_label": "Start learning", "secondary_label": "Explore courses", "image_url": ""},
        {"id": _sid(), "type": "stats", "visible": True, "title": "",
         "items": [{"value": "1,000+", "label": "Students taught"},
                   {"value": "50+", "label": "Video lectures"},
                   {"value": "95%", "label": "Student satisfaction"}]},
        {"id": _sid(), "type": "features", "visible": True, "title": "Why students choose us",
         "subtitle": "Everything you need to learn well, in one place.",
         "items": [{"title": "Expert teachers", "text": "Learn from experienced faculty who know the exam inside out.", "icon": "award"},
                   {"title": "Learn anywhere", "text": "Watch lectures on your phone or laptop, at your own pace.", "icon": "video"},
                   {"title": "Practice tests", "text": "Test series with instant scores so you always know where you stand.", "icon": "test"},
                   {"title": "Doubt support", "text": "Ask questions any time and get clear answers from our teachers.", "icon": "chat"}]},
        {"id": _sid(), "type": "courses", "visible": True, "title": "Our courses",
         "subtitle": "Pick a course and start today.", "limit": 6},
        {"id": _sid(), "type": "teachers", "visible": True, "title": "Meet our teachers",
         "subtitle": "Experienced faculty who care about your results."},
        {"id": _sid(), "type": "steps", "visible": True, "title": "How it works",
         "items": [{"title": "Create your account", "text": "Sign up free with your mobile number."},
                   {"title": "Choose a course", "text": "Pick the course that matches your class and exam."},
                   {"title": "Learn and practise", "text": "Watch lessons, take tests and ask doubts."},
                   {"title": "Score higher", "text": "Track your progress and improve every week."}]},
        {"id": _sid(), "type": "about", "visible": True, "title": f"About {name}",
         "text": f"{name} helps students prepare with structured courses, regular tests and personal attention.",
         "image_url": ""},
        {"id": _sid(), "type": "toppers", "visible": True, "title": "Our toppers"},
        {"id": _sid(), "type": "testimonials", "visible": True, "title": "What our students say"},
        {"id": _sid(), "type": "faq", "visible": True, "title": "Frequently asked questions",
         "items": [{"q": "How do I join a course?", "a": "Create a free student account, pick a course and enrol."},
                   {"q": "Can I study on my phone?", "a": "Yes. Log in from any phone or computer and continue where you left off."}]},
        {"id": _sid(), "type": "cta", "visible": True, "title": "Ready to start?",
         "text": "Create your free student account in under a minute.", "button_label": "Create account"},
        {"id": _sid(), "type": "contact", "visible": True, "title": "Contact us"},
    ]


def default_theme() -> dict:
    return {"primary_color": DEFAULT_COLOR, "logo_url": "", "announcement": ""}


def slugify(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")[:48].strip("-")
    return s if len(s) >= 3 else ""


def unique_slug(db: Session, base: str, exclude_site_id: int | None = None) -> str:
    candidate, n = base, 2
    while True:
        q = db.query(InstituteSite).filter(InstituteSite.slug == candidate)
        if exclude_site_id is not None:
            q = q.filter(InstituteSite.id != exclude_site_id)
        if q.first() is None:
            return candidate
        suffix = f"-{n}"
        candidate = f"{base[: 50 - len(suffix)]}{suffix}"
        n += 1


def ensure_site(db: Session, tenant: Tenant) -> InstituteSite:
    """Return the institute's site, creating the default one if missing."""
    site = db.query(InstituteSite).filter(InstituteSite.tenant_id == tenant.id).first()
    if site is not None:
        return site
    base = slugify(tenant.name) or tenant.org_code.lower()
    site = InstituteSite(
        tenant_id=tenant.id,
        slug=unique_slug(db, base),
        published=True,
        theme=default_theme(),
        sections=default_sections(tenant.name),
    )
    db.add(site)
    db.commit()
    db.refresh(site)
    return site


# ---------------------------------------------------------------------------
# Validation (admin edits)
# ---------------------------------------------------------------------------
def _clean_text(value, limit: int) -> str:
    if value is None:
        return ""
    if not isinstance(value, (str, int, float)):
        raise SiteError("Text fields must be text.")
    text = str(value).strip()
    if len(text) > limit:
        raise SiteError(f"Text is too long (max {limit} characters).")
    return text


def clean_url(value) -> str:
    url = _clean_text(value, 1024)
    if url and not (url.startswith(("https://", "http://")) or url.startswith("/uploads/")):
        raise SiteError("Image and logo links must start with https:// or be an uploaded file.")
    return url


def clean_sections(raw) -> list[dict]:
    if not isinstance(raw, list):
        raise SiteError("sections must be a list.")
    if len(raw) > MAX_SECTIONS:
        raise SiteError(f"A site can have at most {MAX_SECTIONS} sections.")
    out: list[dict] = []
    seen_ids: set[str] = set()
    for i, sec in enumerate(raw):
        if not isinstance(sec, dict):
            raise SiteError("Each section must be an object.")
        stype = sec.get("type")
        if stype not in SECTION_TYPES:
            raise SiteError(f"Unknown section type: {stype!r}.")
        if stype == "hero" and i != 0:
            raise SiteError("The hero banner must be the first section.")
        sid = str(sec.get("id") or _sid())[:20]
        if sid in seen_ids:
            sid = _sid()
        seen_ids.add(sid)
        clean: dict = {"id": sid, "type": stype, "visible": bool(sec.get("visible", True))}
        for key in TEXT_KEYS:
            if key in sec:
                clean[key] = _clean_text(sec[key], MAX_LONG if key == "text" else MAX_SHORT)
        for key in URL_KEYS:
            if key in sec:
                clean[key] = clean_url(sec[key])
        if stype == "hero":
            layout = sec.get("layout") or "split"
            if layout not in HERO_LAYOUTS:
                raise SiteError("Unknown hero layout.")
            clean["layout"] = layout
        if stype == "courses":
            try:
                clean["limit"] = max(1, min(12, int(sec.get("limit", 6))))
            except (TypeError, ValueError):
                raise SiteError("Courses limit must be a number.")
        if stype in ITEM_KEYS:
            items = sec.get("items") or []
            limit = MAX_GALLERY if stype == "gallery" else MAX_ITEMS
            if not isinstance(items, list) or len(items) > limit:
                raise SiteError(f"A section can have at most {limit} items.")
            clean["items"] = [
                {
                    k: clean_url((it or {}).get(k)) if k.endswith("_url")
                    else _clean_text((it or {}).get(k), MAX_LONG if k in ("text", "a") else MAX_SHORT)
                    for k in ITEM_KEYS[stype]
                }
                for it in items
                if isinstance(it, dict)
            ]
        out.append(clean)
    if not out or out[0]["type"] != "hero":
        raise SiteError("A site needs a hero banner as its first section.")
    return out


def clean_theme(raw) -> dict:
    if not isinstance(raw, dict):
        raise SiteError("theme must be an object.")
    color = str(raw.get("primary_color") or DEFAULT_COLOR)
    if not COLOR_RE.match(color):
        raise SiteError("Brand colour must look like #1a2b3c.")
    return {
        "primary_color": color.lower(),
        "logo_url": clean_url(raw.get("logo_url")),
        "announcement": _clean_text(raw.get("announcement"), MAX_SHORT),
    }


def clean_slug(db: Session, site: InstituteSite, raw) -> str:
    slug = str(raw or "").strip().lower()
    if not SLUG_RE.match(slug):
        raise SiteError("The address must be 3–50 characters: lowercase letters, numbers and hyphens, not starting or ending with a hyphen.")
    taken = db.query(InstituteSite).filter(InstituteSite.slug == slug, InstituteSite.id != site.id).first()
    if taken is not None:
        raise SiteError("That address is already taken by another institute.")
    return slug


def admin_payload(site: InstituteSite) -> dict:
    return {
        "slug": site.slug,
        "published": bool(site.published),
        "theme": {**default_theme(), **(site.theme or {})},
        "sections": site.sections or [],
        "updated_at": site.updated_at.isoformat() if site.updated_at else None,
    }


def touch(site: InstituteSite) -> None:
    site.updated_at = datetime.utcnow()


# ---------------------------------------------------------------------------
# Public payload (no auth): only what a visitor may see
# ---------------------------------------------------------------------------
def public_payload(db: Session, site: InstituteSite, tenant: Tenant, include_hidden: bool = False) -> dict:
    sections = [s for s in (site.sections or []) if include_hidden or s.get("visible", True)]
    types = {s.get("type") for s in sections}
    settings = db.query(Settings).filter(Settings.tenant_id == tenant.id).first()
    data: dict = {
        "institute": {"name": tenant.name, "org_code": tenant.org_code},
        "slug": site.slug,
        "theme": {**default_theme(), **(site.theme or {})},
        "sections": sections,
        "courses": [],
        "toppers": [],
        "testimonials": [],
        "teachers": [],
        "contact": {},
    }
    if "courses" in types:
        courses = (
            db.query(Course)
            .filter(Course.tenant_id == tenant.id, Course.show_in_app.is_(True))
            .order_by(Course.position, Course.id)
            .limit(12)
            .all()
        )
        data["courses"] = [
            {"id": c.id, "title": c.title, "description": c.description or "", "price": c.price,
             "mrp": c.mrp, "validity_days": c.validity_days, "thumbnail_url": c.thumbnail_url or ""}
            for c in courses
        ]
    if "toppers" in types:
        data["toppers"] = [
            {"name": t.student_name, "exam": t.exam, "rank": t.rank, "score": t.score, "photo_url": t.photo_url or ""}
            for t in db.query(Topper).filter(Topper.tenant_id == tenant.id).order_by(Topper.rank, Topper.id).limit(8).all()
        ]
    if "testimonials" in types:
        data["testimonials"] = [
            {"name": t.student_name, "text": t.text, "rating": t.rating, "photo_url": t.photo_url or ""}
            for t in db.query(Testimonial).filter(Testimonial.tenant_id == tenant.id).order_by(Testimonial.id.desc()).limit(9).all()
        ]
    if "teachers" in types:
        # Public profile only: never email or phone.
        data["teachers"] = [
            {"name": t.name, "subject": t.subject, "experience_years": t.experience_years,
             "tagline": t.tagline or "", "photo_url": t.photo_url or ""}
            for t in db.query(Teacher)
            .filter(Teacher.tenant_id == tenant.id, Teacher.is_active.is_(True))
            .order_by(Teacher.display_weight.desc(), Teacher.id)
            .limit(8)
            .all()
        ]
    if "contact" in types and settings is not None:
        data["contact"] = {
            "phone": settings.phone, "email": settings.email, "address": settings.headquarters,
            "whatsapp": settings.whatsapp, "instagram": settings.instagram, "youtube": settings.youtube,
        }
    return data
