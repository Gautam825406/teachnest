"""Dashboard v2: daily revenue series + order status breakdown."""
from datetime import date, timedelta


def test_revenue_series_default_last_7_days(client, admin_headers):
    r = client.get("/api/dashboard/stats", headers=admin_headers)
    assert r.status_code == 200
    d = r.json()
    series = d["revenue_series"]
    assert len(series) == 7
    assert series[-1]["date"] == date.today().isoformat()
    assert series[0]["date"] == (date.today() - timedelta(days=6)).isoformat()
    assert all(set(p) == {"date", "amount", "orders"} for p in series)


def test_revenue_series_matches_total_for_same_range(client, admin_headers):
    start = (date.today() - timedelta(days=30)).isoformat()
    end = date.today().isoformat()
    d = client.get(f"/api/dashboard/stats?start_date={start}&end_date={end}", headers=admin_headers).json()
    assert len(d["revenue_series"]) == 31
    assert round(sum(p["amount"] for p in d["revenue_series"]), 2) == round(d["total_earnings"], 2)
    assert sum(p["orders"] for p in d["revenue_series"]) == d["order_status_counts"].get("SUCCESS", 0)


def test_order_status_counts(client, admin_headers):
    d = client.get("/api/dashboard/stats", headers=admin_headers).json()
    counts = d["order_status_counts"]
    assert counts.get("SUCCESS") == 4
    assert counts.get("PENDING") == 1
    assert sum(counts.values()) == d["total_orders"]


def test_revenue_series_reversed_and_capped_range(client, admin_headers):
    today = date.today()
    # Reversed range is swapped, not an error.
    rev = client.get(
        f"/api/dashboard/stats?start_date={today.isoformat()}&end_date={(today - timedelta(days=2)).isoformat()}",
        headers=admin_headers,
    ).json()
    assert len(rev["revenue_series"]) == 3
    # A multi-year range is capped to the most recent 366 days.
    wide = client.get(
        f"/api/dashboard/stats?start_date={(today - timedelta(days=2000)).isoformat()}&end_date={today.isoformat()}",
        headers=admin_headers,
    ).json()
    assert len(wide["revenue_series"]) == 366
    assert wide["revenue_series"][-1]["date"] == today.isoformat()


def test_series_is_tenant_isolated(client, second_headers):
    # Second Academy has no orders: none of Demo Academy's revenue may leak in.
    d = client.get("/api/dashboard/stats", headers=second_headers).json()
    assert d["total_orders"] == 0
    assert d["order_status_counts"] == {}
    assert all(p["amount"] == 0 and p["orders"] == 0 for p in d["revenue_series"])


def test_students_sort_newest(client, admin_headers):
    newest = client.get("/api/students?per_page=100&sort=newest", headers=admin_headers).json()["items"]
    dates = [s["signup_date"] for s in newest]
    assert dates == sorted(dates, reverse=True)
    # Default order is unchanged (ascending id).
    default = client.get("/api/students?per_page=100", headers=admin_headers).json()["items"]
    ids = [s["id"] for s in default]
    assert ids == sorted(ids)
    # Unknown sort values are rejected.
    assert client.get("/api/students?sort=bogus", headers=admin_headers).status_code == 422
