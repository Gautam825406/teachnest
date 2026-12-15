"""Institute-side access control.

Two separate tiers exist in TeachNest:

* **Platform Super Admin**: one env-configured account (see platform_auth.py)
  that onboards institutes, manages plans/subscriptions and every institute's
  payment gateway. Uses its own token; never touches this module.
* **Institute users** (``User`` rows, always scoped to one tenant):
    - role ``"Admin"`` is the institute owner: full control of *its own*
      institute (tenant isolation is enforced by every query filtering on
      ``user.tenant_id``).
    - any other role (e.g. ``"Teacher"``) gets exactly the permissions listed
      on the matching ``Role`` row of its institute (the Roles screen).

``enforce_permissions`` is attached to every institute router in main.py. It
reads the *route template* being called (e.g. ``/api/courses/{course_id}``),
finds the most specific rule below and checks the permission for the HTTP
method: GET needs the rule's "view" permission, anything else its "manage"
permission. A route with no rule is Admin-only, so a newly added endpoint is
locked down until someone gives it a rule (tests/test_access_control.py
fails for any route without one).
"""
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError
from sqlalchemy.orm import Session

from .database import get_db
from .models import Role, User
from .permissions import PERMISSIONS
from .security import decode_token

INSTITUTE_ADMIN_ROLE = "Admin"
# Before this change the institute owner's role was (confusingly) also called
# "Super Admin". Existing rows are renamed on startup (seed.migrate_roles).
LEGACY_INSTITUTE_ADMIN_ROLE = "Super Admin"

OPEN = "__open__"      # any signed-in institute user
ADMIN = "__admin__"    # institute Admin only

# (route-template prefix, view permission, manage permission)
# The longest matching prefix wins; prefixes match whole path segments.
ACCESS_RULES: list[tuple[str, str, str]] = [
    # Open to every signed-in institute user
    ("/api/health", OPEN, OPEN),
    ("/api/auth", OPEN, OPEN),
    ("/api/dashboard", OPEN, OPEN),          # financial figures are masked inside the endpoint
    ("/api/uploads", OPEN, OPEN),            # file upload used by every content form
    ("/api/live", OPEN, OPEN),
    ("/api/integrations/status", OPEN, OPEN),
    ("/api/teacher/doubts", OPEN, OPEN),     # endpoint checks Teacher/Admin itself
    ("/api/payments/cashfree", OPEN, OPEN),  # Cashfree webhook + return URL (no institute token)
    ("/api/settings", OPEN, ADMIN),
    ("/api/public", OPEN, OPEN),             # public institute websites (no login)
    ("/api/site", ADMIN, ADMIN),             # website builder: institute Admin only
    # Courses & content
    ("/api/courses", "View Course", "Manage Course"),
    ("/api/courses/{course_id}/videos", "View Videos", "Manage Videos"),
    ("/api/course-videos", "View Videos", "Manage Videos"),
    ("/api/course-categories", "View Course", "Manage Course"),
    ("/api/course-subcategories", "View Course", "Manage Course"),
    ("/api/course-packages", "View Course", "Manage Course"),
    ("/api/course-logs", "View Course", "Manage Course"),
    ("/api/subjects", "View Course", "Manage Course"),
    ("/api/topics", "View Course", "Manage Course"),
    ("/api/teachers", "View Teachers", "Manage Teachers"),
    ("/api/seminars", "View Seminars", "Manage Seminars"),
    ("/api/bundles", "View Item Bundles", "Manage Item Bundles"),
    ("/api/youtube-playlists", "View Playlist", "Manage Playlist"),
    # Testing & resources
    ("/api/test-series", "View Test Series", "Manage Test Series"),
    ("/api/test-assignments", "View Test Series", "Manage Test Series"),
    ("/api/ai", "View Test Series", "Manage Test Series"),
    ("/api/video-assignments", "View Videos", "Manage Videos"),
    ("/api/notes", "View PDFs/Notes", "Manage PDFs/Notes"),
    ("/api/previous-papers", "View Previous Paper", "Manage Previous Paper"),
    ("/api/exam-types", "View Previous Paper", "Manage Previous Paper"),
    ("/api/score-sheet", "Score Sheet", "Score Sheet"),
    ("/api/scores", "Score Sheet", "Score Sheet"),
    ("/api/ebooks", "View Ebook", "Manage Ebook"),
    ("/api/ebook-types", "View Ebook", "Manage Ebook"),
    ("/api/ebook-banners", "View Ebook", "Manage Ebook"),
    ("/api/authors", "View Ebook", "Manage Ebook"),
    # Students & engagement
    ("/api/students", "View Students", "Manage Students"),
    ("/api/toppers", "View Students", "Manage Students"),
    ("/api/testimonials", "View Students", "Manage Students"),
    ("/api/leads", "Leads", "Leads"),
    ("/api/banners", "Banners", "Banners"),
    ("/api/notifications", "Notification", "Notification"),
    ("/api/integrations/push/send", "Notification", "Notification"),
    ("/api/integrations/whatsapp/send", "Notification", "Notification"),
    ("/api/current-affairs", "Current Affairs & Latest Jobs", "Current Affairs & Latest Jobs"),
    ("/api/jobs", "Current Affairs & Latest Jobs", "Current Affairs & Latest Jobs"),
    ("/api/enquiries", "Help Request", "Help Request"),
    ("/api/enquiry-types", "Help Request", "Help Request"),
    # Sales
    ("/api/orders", "Purchases", "Purchases"),
    ("/api/orders/{order_id}/transfer", "Transfer Order", "Transfer Order"),
    ("/api/orders/{order_id}/refund", "Refund Order", "Refund Order"),
    ("/api/payments", "Purchases", "Purchases"),
    ("/api/coupons", "View Coupons", "Manage Coupons"),
    ("/api/otp-usage", "Manage OTP", "Manage OTP"),
    # Administration
    ("/api/users", "View Users", "Manage Users"),
    ("/api/roles", "View Users", ADMIN),
    ("/api/integrations", "Integrations", "Integrations"),
    ("/api/integrations/api-keys", ADMIN, ADMIN),
    # Payment-gateway keys belong to the platform Super Admin; institutes may
    # only read the status, and the write endpoints refuse every institute user.
    ("/api/integrations/cashfree", ADMIN, ADMIN),
]

_bearer = HTTPBearer(auto_error=False)


def is_institute_admin(user: User) -> bool:
    return (user.role or "") == INSTITUTE_ADMIN_ROLE


def _norm(name: str) -> str:
    return " ".join((name or "").replace("_", " ").split()).lower()


def effective_permissions(db: Session, user: User) -> set[str]:
    """The permission names this institute user holds. Admin holds all."""
    if is_institute_admin(user):
        return set(PERMISSIONS)
    wanted = _norm(user.role)
    for role in db.query(Role).filter(Role.tenant_id == user.tenant_id).all():
        if _norm(role.name) == wanted:
            return {p for p in (role.permissions or []) if p in PERMISSIONS}
    return set()  # unknown role: no permissions


def rule_for(template: str) -> tuple[str, str] | None:
    best: tuple[int, tuple[str, str]] | None = None
    for prefix, view, manage in ACCESS_RULES:
        if template == prefix or template.startswith(prefix + "/"):
            if best is None or len(prefix) > best[0]:
                best = (len(prefix), (view, manage))
    return best[1] if best else None


def required_for(template: str, method: str) -> str:
    rule = rule_for(template)
    if rule is None:
        return ADMIN
    return rule[0] if method.upper() in ("GET", "HEAD", "OPTIONS") else rule[1]


def allowed(user: User, perms: set[str], required: str) -> bool:
    if required == OPEN:
        return True
    if is_institute_admin(user):
        return True
    if required == ADMIN:
        return False
    return required in perms


def enforce_permissions(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> None:
    """Router-level guard. Only acts on institute-user tokens; requests with
    no token (login, signup, Cashfree callbacks) or another kind of token
    fall through to the endpoint's own authentication."""
    if credentials is None:
        return
    try:
        payload = decode_token(credentials.credentials)
        user_id = int(payload.get("sub"))
        tenant_id = int(payload.get("tenant_id"))
    except (JWTError, TypeError, ValueError, AttributeError):
        return  # not an institute token: endpoint auth decides (401)
    user = db.query(User).filter(User.id == user_id, User.tenant_id == tenant_id).first()
    if user is None:
        return
    route = request.scope.get("route")
    template = getattr(route, "path", request.url.path)
    required = required_for(template, request.method)
    if required == OPEN or is_institute_admin(user):
        return
    if not allowed(user, effective_permissions(db, user), required):
        need = "the institute Admin" if required == ADMIN else f"the '{required}' permission"
        raise HTTPException(status_code=403, detail=f"Not allowed: this needs {need}. Ask your institute Admin for access.")
