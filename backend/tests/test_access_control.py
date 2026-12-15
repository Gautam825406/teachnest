"""Institute roles: Admin has full control of its own institute; every other
role gets exactly the permissions of its Role row. The platform Super Admin
is a separate tier (tests/test_platform.py)."""
import uuid

from app.access import ACCESS_RULES, rule_for
from app.database import SessionLocal
from app.main import app
from app.models import User
from app.permissions import TEACHER_PERMISSIONS
from app.seed import migrate_roles


def _login(client, username, password):
    r = client.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return r.json(), {"Authorization": f"Bearer {r.json()['access_token']}"}


def _make_staff(client, admin_headers, permissions):
    """Create a role with these permissions and a user holding it; return that user's headers."""
    tag = uuid.uuid4().hex[:6]
    role_name = f"Role {tag}"
    r = client.post("/api/roles", json={"name": role_name, "permissions": permissions}, headers=admin_headers)
    assert r.status_code == 201, r.text
    username = f"staff{tag}"
    r = client.post("/api/users", json={"username": username, "email": f"{username}@example.test", "password": "Staff@123", "role": role_name}, headers=admin_headers)
    assert r.status_code == 201, r.text
    assert r.json()["role"] == role_name
    return _login(client, username, "Staff@123")[1]


# ---------- Safety net ----------
def test_every_institute_route_has_an_access_rule():
    """A new endpoint without a rule silently becomes Admin-only; make the
    author choose its permission deliberately instead."""
    missing = []
    for route in app.routes:
        path = getattr(route, "path", "")
        if not path.startswith("/api/") or path.startswith(("/api/platform", "/api/student/")) or path == "/api/student":
            continue
        if rule_for(path) is None:
            missing.append(path)
    assert not missing, f"Routes without an ACCESS_RULES entry: {sorted(set(missing))}"


def test_rule_prefixes_point_at_real_routes():
    paths = [getattr(r, "path", "") for r in app.routes]
    for prefix, _view, _manage in ACCESS_RULES:
        assert any(p == prefix or p.startswith(prefix + "/") for p in paths), f"stale rule: {prefix}"


# ---------- Admin ----------
def test_admin_login_reports_full_access(client):
    body, _ = _login(client, "admin", "Admin@123")
    assert body["user"]["role"] == "Admin"
    assert body["user"]["is_admin"] is True
    assert len(body["user"]["permissions"]) == 37


def test_admin_has_full_control_of_own_institute(client, admin_headers):
    r = client.post("/api/courses", json={"title": "Admin access course", "price": 10, "mrp": 20}, headers=admin_headers)
    assert r.status_code == 201, r.text
    assert client.delete(f"/api/courses/{r.json()['id']}", headers=admin_headers).status_code == 204
    assert client.get("/api/orders", headers=admin_headers).status_code == 200
    assert client.get("/api/roles", headers=admin_headers).status_code == 200
    d = client.get("/api/dashboard/stats", headers=admin_headers).json()
    assert d["financials_visible"] is True
    assert d["total_earnings"] > 0


# ---------- Teacher (seeded role) ----------
def test_teacher_login_reports_role_permissions(client):
    body, _ = _login(client, "teacher1", "Teacher@123")
    assert body["user"]["role"] == "Teacher"
    assert body["user"]["is_admin"] is False
    assert body["user"]["permissions"] == sorted(TEACHER_PERMISSIONS)


def test_teacher_can_view_but_not_manage_courses_and_students(client):
    _, t = _login(client, "teacher1", "Teacher@123")
    assert client.get("/api/courses", headers=t).status_code == 200
    r = client.post("/api/courses", json={"title": "Teacher course", "price": 1, "mrp": 1}, headers=t)
    assert r.status_code == 403
    assert "Manage Course" in r.json()["detail"]
    assert client.put("/api/courses/1", json={"title": "hijack"}, headers=t).status_code == 403
    assert client.delete("/api/courses/1", headers=t).status_code == 403
    assert client.get("/api/students", headers=t).status_code == 200
    # Toppers fall under the student permissions; the panel has no student-edit endpoints.
    assert client.get("/api/toppers", headers=t).status_code == 200
    assert client.post("/api/toppers", json={"student_name": "x"}, headers=t).status_code == 403


def test_teacher_can_manage_test_series(client):
    _, t = _login(client, "teacher1", "Teacher@123")
    r = client.post("/api/test-series", json={"title": "Teacher series", "category": "Maths", "price": 0, "validity_days": 30}, headers=t)
    assert r.status_code == 201, r.text
    # Clean up (other tests count the seeded series) - also proves delete is allowed.
    assert client.delete(f"/api/test-series/{r.json()['id']}", headers=t).status_code in (200, 204)


def test_teacher_blocked_from_sales_admin_and_settings(client):
    _, t = _login(client, "teacher1", "Teacher@123")
    for method, url in [
        ("get", "/api/orders"),
        ("post", "/api/orders/1/refund"),
        ("get", "/api/coupons"),
        ("get", "/api/roles"),
        ("get", "/api/users"),
        ("put", "/api/settings"),
        ("get", "/api/integrations/api-keys"),
        ("get", "/api/integrations/cashfree"),
    ]:
        r = getattr(client, method)(url, headers=t, **({"json": {}} if method in ("post", "put") else {}))
        assert r.status_code == 403, f"{method.upper()} {url} -> {r.status_code}"
    # Open to every signed-in user
    assert client.get("/api/settings", headers=t).status_code == 200
    assert client.get("/api/integrations/status", headers=t).status_code == 200


def test_dashboard_hides_financials_from_staff_without_purchases(client):
    _, t = _login(client, "teacher1", "Teacher@123")
    d = client.get("/api/dashboard/stats", headers=t).json()
    assert d["financials_visible"] is False
    assert d["total_earnings"] == 0 and d["todays_earnings"] == 0 and d["total_orders"] == 0
    assert d["order_status_counts"] == {}
    assert all(p["amount"] == 0 for p in d["revenue_series"])
    assert d["total_students"] == 8  # non-financial counts still shown


# ---------- Custom roles ----------
def test_custom_role_gets_exactly_its_permissions(client, admin_headers):
    h = _make_staff(client, admin_headers, ["Purchases"])
    assert client.get("/api/orders", headers=h).status_code == 200
    assert client.get("/api/courses", headers=h).status_code == 403
    assert client.get("/api/dashboard/stats", headers=h).json()["financials_visible"] is True
    # Purchases alone does not allow refunds (separate permission)
    assert client.post("/api/orders/999999/refund", json={}, headers=h).status_code == 403


def test_permission_changes_apply_immediately(client, admin_headers):
    tag = uuid.uuid4().hex[:6]
    r = client.post("/api/roles", json={"name": f"Live {tag}", "permissions": []}, headers=admin_headers)
    role_id = r.json()["id"]
    client.post("/api/users", json={"username": f"live{tag}", "email": f"live{tag}@example.test", "password": "Staff@123", "role": f"Live {tag}"}, headers=admin_headers)
    _, h = _login(client, f"live{tag}", "Staff@123")
    assert client.get("/api/leads", headers=h).status_code == 403
    client.put(f"/api/roles/{role_id}", json={"permissions": ["Leads"]}, headers=admin_headers)
    assert client.get("/api/leads", headers=h).status_code == 200


def test_staff_cannot_escalate_to_admin(client, admin_headers):
    h = _make_staff(client, admin_headers, ["View Users", "Manage Users"])
    tag = uuid.uuid4().hex[:6]
    r = client.post("/api/users", json={"username": f"esc{tag}", "email": f"esc{tag}@example.test", "password": "Staff@123", "role": "Admin"}, headers=h)
    assert r.status_code == 403
    # ...nor give their own role more permissions
    assert client.post("/api/roles", json={"name": f"Boss {tag}", "permissions": []}, headers=h).status_code == 403
    # ...but can add a Teacher
    r = client.post("/api/users", json={"username": f"tch{tag}", "email": f"tch{tag}@example.test", "password": "Staff@123", "role": "teacher"}, headers=h)
    assert r.status_code == 201, r.text
    assert r.json()["role"] == "Teacher"  # normalised to the real role name


def test_unknown_role_rejected(client, admin_headers):
    tag = uuid.uuid4().hex[:6]
    r = client.post("/api/users", json={"username": f"unk{tag}", "email": f"unk{tag}@example.test", "password": "Staff@123", "role": "super_admin"}, headers=admin_headers)
    assert r.status_code == 400


def test_admin_can_create_another_admin(client, admin_headers):
    tag = uuid.uuid4().hex[:6]
    r = client.post("/api/users", json={"username": f"adm{tag}", "email": f"adm{tag}@example.test", "password": "Admin@123", "role": "admin"}, headers=admin_headers)
    assert r.status_code == 201, r.text
    assert r.json()["role"] == "Admin"
    body, _ = _login(client, f"adm{tag}", "Admin@123")
    assert body["user"]["is_admin"] is True


# ---------- Legacy data ----------
def test_legacy_super_admin_rows_are_renamed(client):
    db = SessionLocal()
    try:
        admin = db.query(User).filter(User.username == "secondadmin").one()
        admin.role = "Super Admin"
        db.commit()
        migrate_roles(db)
        db.refresh(admin)
        assert admin.role == "Admin"
    finally:
        db.close()
