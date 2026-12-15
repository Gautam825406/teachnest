"""Student portal: assignment progress is per student, test assignments are
graded from the student's real attempt, and targeted assignments stay private."""

DEMO_ORG = "DEMO0001"


def _student(client, phone, name):
    r = client.post("/api/student/auth/verify", json={"org_code": DEMO_ORG, "phone": phone, "otp": "123456", "name": name})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["student"]


def _correct_answers(series_id):
    """Read the right options straight from the DB (the API never exposes them)."""
    from app.database import SessionLocal
    from app.models import Question

    letters = "ABCD"
    with SessionLocal() as db:
        return {str(q.id): letters.index(q.correct_option) for q in db.query(Question).filter(Question.test_series_id == series_id)}


def test_assignment_progress_and_real_score(client):
    headers, _ = _student(client, "9876500931", "Portal Student")
    data = client.get("/api/student/assignments", headers=headers).json()
    test_a = data["test_assignments"][0]
    video_a = data["video_assignments"][0]
    assert test_a["my_result"] is None
    assert video_a["my_submission"] is None

    # Take the test properly, all answers right.
    series_id = test_a["test_series_id"]
    attempt = client.post(f"/api/student/test-series/{series_id}/attempt", json={"answers": _correct_answers(series_id)}, headers=headers).json()
    assert attempt["score"] == attempt["total_marks"] > 0

    r = client.post(f"/api/student/assignments/test/{test_a['id']}/submit", headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["score"] == attempt["score"]

    r = client.post(f"/api/student/assignments/video/{video_a['id']}/submit", json={"text": "watched it"}, headers=headers)
    assert r.status_code == 201

    data = client.get("/api/student/assignments", headers=headers).json()
    mine_t = next(t for t in data["test_assignments"] if t["id"] == test_a["id"])
    mine_v = next(v for v in data["video_assignments"] if v["id"] == video_a["id"])
    assert mine_t["my_result"]["score"] == attempt["score"]
    assert mine_v["my_submission"]["status"] == "SUBMITTED"
    assert mine_v["my_submission"]["text"] == "watched it"

    # Another student sees no progress of the first one.
    other, _ = _student(client, "9876500932", "Other Student")
    data = client.get("/api/student/assignments", headers=other).json()
    assert all(t["my_result"] is None for t in data["test_assignments"])
    assert all(v["my_submission"] is None for v in data["video_assignments"])


def test_targeted_test_assignment_is_private(client, admin_headers):
    h1, s1 = _student(client, "9876500933", "Targeted One")
    h2, _ = _student(client, "9876500934", "Targeted Two")
    series = client.get("/api/test-series", headers=admin_headers).json()["items"][0]
    r = client.post("/api/test-assignments", json={"title": "Only for One", "test_series_id": series["id"], "student_id": s1["id"]}, headers=admin_headers)
    assert r.status_code in (200, 201), r.text
    aid = r.json()["id"]
    try:
        ids1 = [t["id"] for t in client.get("/api/student/assignments", headers=h1).json()["test_assignments"]]
        ids2 = [t["id"] for t in client.get("/api/student/assignments", headers=h2).json()["test_assignments"]]
        assert aid in ids1
        assert aid not in ids2
        assert client.post(f"/api/student/assignments/test/{aid}/submit", headers=h2).status_code == 404
        assert client.post(f"/api/student/assignments/test/{aid}/submit", headers=h1).status_code == 200
    finally:
        client.delete(f"/api/test-assignments/{aid}", headers=admin_headers)
