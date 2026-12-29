"""
AAVASA — Automated API Integration & Role-Isolation Tests
Uses an isolated temporary SQLite database so real local data is never touched.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend import main as api_main


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_aavasa.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(api_main, "DB_PATH", db_file)
    monkeypatch.setattr(api_main, "UPLOAD_DIR", upload_dir)
    api_main.init_db()
    with TestClient(api_main.app) as c:
        yield c


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health_ok(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["service"] == "AAVASA API"


def test_protected_endpoints_require_login(client: TestClient):
    assert client.get("/api/properties").status_code == 401
    assert client.get("/api/admin/overview").status_code == 401
    assert client.post("/api/enquiries", json={"name": "X", "email": "x@y.com", "message": "Hi"}).status_code == 401
    assert client.post("/api/uploads", files={"file": ("a.jpg", b"123", "image/jpeg")}).status_code == 401


def test_strict_role_isolation_and_approval_flow(client: TestClient):
    # 1. One-time Owner Admin setup
    adm_res = client.post("/api/auth/setup-admin", json={
        "full_name": "Site Admin",
        "email": "admin@test.local",
        "password": "StrongPassword1!",
    })
    assert adm_res.status_code == 200
    admin_tok = adm_res.json()["token"]

    # Second setup-admin attempt must be rejected
    assert client.post("/api/auth/setup-admin", json={
        "full_name": "Hacker",
        "email": "h@test.local",
        "password": "StrongPassword1!",
    }).status_code in (400, 403, 409)

    # 2. Register customer & builder
    cust_res = client.post("/api/auth/register", json={
        "full_name": "Test Customer",
        "email": "cust@test.local",
        "password": "Password123!",
        "role": "customer",
    })
    assert cust_res.status_code == 200
    cust_tok = cust_res.json()["token"]

    b1_res = client.post("/api/auth/register", json={
        "full_name": "Builder Hyd",
        "email": "b1@test.local",
        "password": "Password123!",
        "role": "builder",
        "company_name": "Hyd Homes",
    })
    assert b1_res.status_code == 200
    b1_id = b1_res.json()["user"]["id"]
    b1_tok = b1_res.json()["token"]

    # 3. Customer & Builder CANNOT access Admin endpoints
    assert client.get("/api/admin/overview", headers=auth_headers(cust_tok)).status_code == 403
    assert client.get("/api/admin/overview", headers=auth_headers(b1_tok)).status_code == 403

    # Customer CANNOT upload files
    assert client.post(
        "/api/uploads",
        headers=auth_headers(cust_tok),
        files={"file": ("room.jpg", b"fake", "image/jpeg")},
    ).status_code == 403

    # 4. Admin approves builder -> builder submits listing -> pending hidden from customer
    assert client.post(
        f"/api/admin/users/{b1_id}/verify?approved=true",
        headers=auth_headers(admin_tok),
    ).status_code == 200

    prop_res = client.post(
        "/api/properties",
        headers=auth_headers(b1_tok),
        json={
            "title": "Skyline Flat 402",
            "city": "Mumbai",
            "locality": "Bandra West",
            "address": "Bandra West, Mumbai",
            "latitude": 19.0596,
            "longitude": 72.8295,
            "listing_type": "rent",
            "monthly_rent": 85000,
            "carpet_area_sqft": 1450,
            "bedrooms": 3,
            "bathrooms": 3,
        },
    )
    assert prop_res.status_code == 200
    prop_id = prop_res.json()["id"]
    assert prop_res.json()["status"] == "under_review"

    # Customer cannot see unapproved listing yet
    assert client.get("/api/properties", headers=auth_headers(cust_tok)).json() == []
    assert client.get(f"/api/properties/{prop_id}", headers=auth_headers(cust_tok)).status_code == 403

    # Builder sees their own listing via mine=true
    mine = client.get("/api/properties?mine=true", headers=auth_headers(b1_tok)).json()
    assert len(mine) == 1 and mine[0]["id"] == prop_id

    # 5. Admin approves -> Customer can now discover it
    rev = client.post(
        f"/api/admin/properties/{prop_id}/review",
        headers=auth_headers(admin_tok),
        json={"status": "approved", "feedback": "Verified."},
    )
    assert rev.status_code == 200
    cust_props = client.get("/api/properties", headers=auth_headers(cust_tok)).json()
    assert len(cust_props) == 1 and cust_props[0]["city"] == "Mumbai"

    # 6. Staging RBAC: unauthenticated blocked, customer cannot pair/approve/delete or view pending
    assert client.get("/api/staging/status").status_code == 401
    assert client.get("/api/staging/list").status_code == 401
    assert client.post(
        "/api/staging/save-manual",
        headers=auth_headers(cust_tok),
        json={
            "property_id": prop_id,
            "original_url": "/uploads/empty.png",
            "room_type": "Bedroom",
            "style": "Luxury",
            "furnished_data_url": "data:image/png;base64,iVBORw0KGgo=",
        },
    ).status_code == 403

    pair = client.post(
        "/api/staging/save-manual",
        headers=auth_headers(b1_tok),
        json={
            "property_id": prop_id,
            "original_url": "/uploads/empty.png",
            "room_type": "Bedroom",
            "style": "Luxury",
            "furnished_data_url": "data:image/png;base64,iVBORw0KGgo=",
        },
    )
    assert pair.status_code == 200
    st_id = pair.json()["id"]
    assert pair.json()["status"] == "pending"

    # Customer cannot see pending staged photo even when requesting include_pending=true
    assert client.get(
        f"/api/staging/list?property_id={prop_id}&include_pending=true",
        headers=auth_headers(cust_tok),
    ).json() == []
    # Customer cannot approve or delete
    assert client.post(
        "/api/staging/review",
        headers=auth_headers(cust_tok),
        json={"id": st_id, "status": "approved"},
    ).status_code == 403
    assert client.delete(f"/api/staging/item/{st_id}", headers=auth_headers(cust_tok)).status_code == 403

    # Admin approves -> Customer now sees it
    rev_st = client.post(
        "/api/staging/review",
        headers=auth_headers(admin_tok),
        json={"id": st_id, "status": "approved"},
    )
    assert rev_st.status_code == 200 and rev_st.json()["status"] == "approved"
    cust_stagings = client.get(
        f"/api/staging/list?property_id={prop_id}",
        headers=auth_headers(cust_tok),
    ).json()
    assert len(cust_stagings) == 1 and cust_stagings[0]["id"] == st_id
