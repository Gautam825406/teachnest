"""Website v2: photo galleries, teachers, steps, video, hero layouts,
announcement bar, and photos on toppers/testimonials."""
import pytest
from sqlalchemy import create_engine, inspect, text

from app.migrations import ensure_columns


@pytest.fixture
def restore_demo_site(client, admin_headers):
    before = client.get("/api/site", headers=admin_headers).json()
    yield before
    client.put("/api/site", json={k: before[k] for k in ("slug", "published", "theme", "sections")}, headers=admin_headers)


def _save(client, admin_headers, base, sections=None, theme=None):
    body = {"slug": base["slug"], "published": True, "theme": theme or base["theme"], "sections": sections or base["sections"]}
    return client.put("/api/site", json=body, headers=admin_headers)


def test_new_sections_round_trip(client, admin_headers, restore_demo_site):
    base = restore_demo_site
    hero = {**base["sections"][0], "layout": "background", "badge": "Admissions 2027", "secondary_label": "See courses",
            "image_url": "https://images.example.com/campus.jpg"}
    sections = [
        hero,
        {"type": "teachers", "visible": True, "title": "Our faculty"},
        {"type": "steps", "visible": True, "title": "How it works", "items": [{"title": "Sign up", "text": "Free"}]},
        {"type": "video", "visible": True, "title": "Tour", "video_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"},
        {"type": "gallery", "visible": True, "title": "Campus", "items": [{"image_url": "/uploads/1/a.png", "caption": "Library"}]},
        {"type": "features", "visible": True, "title": "Why", "items": [{"title": "A", "text": "B", "icon": "trophy"}]},
    ]
    r = _save(client, admin_headers, base, sections, {**base["theme"], "announcement": "New batch starts 1 Jan"})
    assert r.status_code == 200, r.text

    pub = client.get("/api/public/sites/demo-academy").json()
    by = {s["type"]: s for s in pub["sections"]}
    assert by["hero"]["layout"] == "background" and by["hero"]["badge"] == "Admissions 2027"
    assert by["gallery"]["items"][0] == {"image_url": "/uploads/1/a.png", "caption": "Library"}
    assert by["video"]["video_url"].startswith("https://www.youtube.com/")
    assert by["features"]["items"][0]["icon"] == "trophy"
    assert pub["theme"]["announcement"] == "New batch starts 1 Jan"
    # Teachers are filled in automatically, public fields only.
    assert pub["teachers"], "seeded teacher should be listed"
    assert set(pub["teachers"][0]) == {"name", "subject", "experience_years", "tagline", "photo_url"}


def test_teachers_section_never_leaks_contact_details(client, admin_headers, restore_demo_site):
    base = restore_demo_site
    _save(client, admin_headers, base, [base["sections"][0], {"type": "teachers", "visible": True}])
    data = client.get("/api/teachers", headers=admin_headers).json()
    teachers = data["items"] if isinstance(data, dict) else data
    assert teachers
    body = client.get("/api/public/sites/demo-academy").text
    for t in teachers:
        if t.get("email"):
            assert t["email"] not in body
        if t.get("phone"):
            assert t["phone"] not in body


@pytest.mark.parametrize("bad", [
    {"type": "gallery", "items": [{"image_url": "javascript:alert(1)", "caption": "x"}]},
    {"type": "video", "video_url": "javascript:alert(1)"},
    {"type": "gallery", "items": [{"image_url": "/uploads/1/a.png"}] * 25},
])
def test_unsafe_or_oversized_content_rejected(client, admin_headers, restore_demo_site, bad):
    base = restore_demo_site
    r = _save(client, admin_headers, base, [base["sections"][0], {"visible": True, **bad}])
    assert r.status_code == 400, r.text


def test_unknown_hero_layout_rejected(client, admin_headers, restore_demo_site):
    base = restore_demo_site
    r = _save(client, admin_headers, base, [{**base["sections"][0], "layout": "sideways"}])
    assert r.status_code == 400


def test_topper_and_testimonial_photos(client, admin_headers):
    r = client.post("/api/toppers", json={"student_name": "Photo Topper", "exam": "Boards", "rank": 1, "photo_url": "/uploads/1/t.png"}, headers=admin_headers)
    assert r.status_code == 201, r.text
    tid = r.json()["id"]
    r = client.post("/api/testimonials", json={"student_name": "Photo Review", "text": "Great", "rating": 5, "photo_url": "https://img.example.com/p.jpg"}, headers=admin_headers)
    assert r.status_code == 201, r.text
    rid = r.json()["id"]
    try:
        pub = client.get("/api/public/sites/demo-academy").json()
        assert any(t["photo_url"] == "/uploads/1/t.png" for t in pub["toppers"])
        assert any(t["photo_url"] == "https://img.example.com/p.jpg" for t in pub["testimonials"])
        bad = client.put(f"/api/toppers/{tid}", json={"photo_url": "javascript:alert(1)"}, headers=admin_headers)
        assert bad.status_code == 422
    finally:
        client.delete(f"/api/toppers/{tid}", headers=admin_headers)
        client.delete(f"/api/testimonials/{rid}", headers=admin_headers)


def test_ensure_columns_upgrades_an_old_database(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as c:
        c.execute(text("CREATE TABLE toppers (id INTEGER PRIMARY KEY, student_name VARCHAR(255))"))
        c.execute(text("CREATE TABLE testimonials (id INTEGER PRIMARY KEY, student_name VARCHAR(255))"))
        c.execute(text("INSERT INTO toppers (student_name) VALUES ('Old Row')"))
    assert sorted(ensure_columns(engine)) == ["testimonials.photo_url", "toppers.photo_url"]
    assert ensure_columns(engine) == []  # idempotent
    cols = {c["name"] for c in inspect(engine).get_columns("toppers")}
    assert "photo_url" in cols
    with engine.connect() as c:
        assert c.execute(text("SELECT photo_url FROM toppers")).scalar() == ""
    engine.dispose()
