"""Institute public website: auto-created, editable by the institute Admin,
served publicly at /api/public/sites/{slug}."""
import uuid

import pytest

from app.database import SessionLocal
from app.models import InstituteSite, Tenant


def _login(client, username, password):
    r = client.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def restore_demo_site(client, admin_headers):
    """Put the Demo Academy site back exactly as it was after each test."""
    before = client.get("/api/site", headers=admin_headers).json()
    yield before
    client.put("/api/site", json={k: before[k] for k in ("slug", "published", "theme", "sections")}, headers=admin_headers)


def test_seeded_institutes_have_a_public_site(client):
    r = client.get("/api/public/sites/demo-academy")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["institute"] == {"name": "Demo Academy", "org_code": "DEMO0001"}
    types = [s["type"] for s in d["sections"]]
    assert types[0] == "hero" and "courses" in types and "contact" in types
    assert len(d["courses"]) == 5
    assert set(d["courses"][0]) >= {"id", "title", "price", "mrp"}
    assert d["contact"]["phone"]
    assert client.get("/api/public/sites/second-academy").status_code == 200


def test_public_site_exposes_no_private_data(client):
    text = client.get("/api/public/sites/demo-academy").text
    # Toppers/testimonials are shown on purpose; a student who is neither
    # (Vikram Yadav, 9876500005) and any account/payment data must not leak.
    for secret in ("password", "transaction", "Vikram Yadav", "9876500005", "masked_phone", "gstin", "admin@demoacademy"):
        assert secret not in text, secret


def test_unknown_slug_404(client):
    assert client.get("/api/public/sites/no-such-institute").status_code == 404


def test_signup_auto_creates_site_with_unique_slug(client):
    tag = uuid.uuid4().hex[:6]
    slugs = []
    for i in range(2):
        r = client.post("/api/auth/signup", json={
            "tenant_name": f"Bright Future {tag}", "username": f"bf{tag}{i}",
            "email": f"bf{tag}{i}@example.test", "password": "Bright@123",
        })
        assert r.status_code == 201, r.text
        headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
        site = client.get("/api/site", headers=headers).json()
        slugs.append(site["slug"])
        public = client.get(f"/api/public/sites/{site['slug']}").json()
        assert public["institute"]["name"] == f"Bright Future {tag}"
        assert public["sections"][0]["title"] == f"Learn with Bright Future {tag}"
    assert slugs[0] == f"bright-future-{tag}"
    assert slugs[1] == f"bright-future-{tag}-2"


def test_admin_edits_show_on_public_site(client, admin_headers, restore_demo_site):
    site = restore_demo_site
    sections = site["sections"]
    sections[0] = {**sections[0], "title": "Crack JEE with Demo Academy"}
    faq = next(s for s in sections if s["type"] == "faq")
    faq["visible"] = False
    sections.append({"type": "stats", "visible": True, "items": [{"value": "10", "label": "Years"}]})
    r = client.put("/api/site", json={"sections": sections, "theme": {"primary_color": "#0E7490", "logo_url": ""}}, headers=admin_headers)
    assert r.status_code == 200, r.text
    assert r.json()["theme"]["primary_color"] == "#0e7490"
    # Hidden sections stay in the editor preview...
    assert any(s["type"] == "faq" for s in r.json()["preview"]["sections"])
    pub = client.get("/api/public/sites/demo-academy").json()
    assert pub["sections"][0]["title"] == "Crack JEE with Demo Academy"
    assert pub["theme"]["primary_color"] == "#0e7490"
    # ...but not on the public site.
    assert all(s["type"] != "faq" for s in pub["sections"])
    assert pub["sections"][-1]["items"] == [{"value": "10", "label": "Years"}]
    assert pub["sections"][-1]["id"]  # server assigns ids to new sections


@pytest.mark.parametrize("bad, message", [
    ({"sections": [{"type": "hero", "image_url": "javascript:alert(1)"}]}, "https://"),
    ({"sections": [{"type": "marquee"}]}, "Unknown section type"),
    ({"sections": [{"type": "about"}, {"type": "hero"}]}, "first section"),
    ({"sections": []}, "hero banner"),
    ({"sections": [{"type": "hero", "title": "x" * 300}]}, "too long"),
    ({"theme": {"primary_color": "red"}}, "colour"),
    ({"theme": {"primary_color": "#123456", "logo_url": "data:text/html,hi"}}, "https://"),
    ({"slug": "Bad Slug!"}, "address"),
    ({"slug": "second-academy"}, "already taken"),
])
def test_invalid_edits_rejected(client, admin_headers, restore_demo_site, bad, message):
    r = client.put("/api/site", json=bad, headers=admin_headers)
    assert r.status_code == 400, r.text
    assert message in r.json()["detail"]


def test_change_slug(client, admin_headers, restore_demo_site):
    r = client.put("/api/site", json={"slug": "demo-academy-jee"}, headers=admin_headers)
    assert r.status_code == 200, r.text
    assert client.get("/api/public/sites/demo-academy-jee").status_code == 200
    assert client.get("/api/public/sites/demo-academy").status_code == 404


def test_unpublished_or_suspended_site_is_hidden(client, admin_headers, restore_demo_site):
    client.put("/api/site", json={"published": False}, headers=admin_headers)
    assert client.get("/api/public/sites/demo-academy").status_code == 404
    client.put("/api/site", json={"published": True}, headers=admin_headers)
    assert client.get("/api/public/sites/demo-academy").status_code == 200
    db = SessionLocal()
    try:
        tenant = db.query(Tenant).filter(Tenant.org_code == "DEMO0001").one()
        tenant.suspended = True
        db.commit()
        assert client.get("/api/public/sites/demo-academy").status_code == 404
        tenant.suspended = False
        db.commit()
    finally:
        db.close()


def test_only_admin_can_edit_site(client):
    teacher = _login(client, "teacher1", "Teacher@123")
    assert client.get("/api/site", headers=teacher).status_code == 403
    assert client.put("/api/site", json={"published": False}, headers=teacher).status_code == 403


def test_sites_are_per_institute(client, admin_headers, second_headers, restore_demo_site):
    second = client.get("/api/site", headers=second_headers).json()
    assert second["slug"] == "second-academy"
    # Editing Second Academy's site never touches Demo Academy's.
    sections = second["sections"]
    sections[0]["title"] = "Second Academy rocks"
    client.put("/api/site", json={"sections": sections}, headers=second_headers)
    assert client.get("/api/public/sites/demo-academy").json()["sections"][0]["title"] != "Second Academy rocks"
    db = SessionLocal()
    try:
        assert db.query(InstituteSite).count() >= 2
    finally:
        db.close()
