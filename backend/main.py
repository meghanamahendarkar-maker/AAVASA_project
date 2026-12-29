"""
AAVASA — Real-World Lightweight FastAPI Backend
Zero fake/demo seeded rows. All accounts, listings, enquiries, visits, media uploads,
saved properties, 3D designs, and audit logs persist in SQLite (PostgreSQL schema ready in database/schema.sql).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time
import urllib.parse
import urllib.request
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "database" / "aavasa.db"
UPLOAD_DIR = BASE_DIR / "uploads"
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _load_dotenv_file(path: Path) -> None:
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_dotenv_file(BASE_DIR / ".env")
_load_dotenv_file(Path(__file__).resolve().parent / ".env")
# Allow existing server-only AI keys already saved in frontend/.env to work in FastAPI
_frontend_env = BASE_DIR / "frontend" / ".env"
if _frontend_env.is_file():
    for _raw in _frontend_env.read_text(encoding="utf-8").splitlines():
        _line = _raw.strip()
        if not _line or _line.startswith("#") or "=" not in _line:
            continue
        _k, _v = _line.split("=", 1)
        _key = _k.strip()
        if _key in ("GEMINI_API_KEY", "FAL_KEY", "REPLICATE_API_TOKEN"):
            os.environ.setdefault(_key, _v.strip().strip('"').strip("'"))

try:
    from .staging import register_staging_routes, staging_health_summary
except ImportError:
    from staging import register_staging_routes, staging_health_summary

SECRET_KEY = os.environ.get("AAVASA_SECRET_KEY", "aavasa-local-dev-secret-set-env-in-production")
GOOGLE_CLIENT_ID = os.environ.get("AAVASA_GOOGLE_CLIENT_ID", "").strip()
CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "AAVASA_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if o.strip()
]
MAX_UPLOAD_BYTES = int(os.environ.get("AAVASA_MAX_UPLOAD_MB", "50")) * 1024 * 1024
ALLOWED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".webp", ".pdf", ".mp4", ".webm", ".glb", ".gltf", ".hdr"
}

app = FastAPI(
    title="AAVASA API",
    description="Real-world REST API for AAVASA — Experience the art of living.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


# ---------------------------------------------------------------------------
# Database & Security Helpers (stdlib sqlite3 + PBKDF2-HMAC-SHA256)
# ---------------------------------------------------------------------------
@contextmanager
def get_db():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, expected = stored.split("$", 1)
    except ValueError:
        return False
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return hmac.compare_digest(dk.hex(), expected)


def create_token(user_id: int, role: str, email: str) -> str:
    payload = {"sub": user_id, "role": role, "email": email, "exp": int(time.time()) + 86400 * 7}
    raw = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")
    sig = hmac.new(SECRET_KEY.encode(), raw.encode(), hashlib.sha256).hexdigest()
    return f"{raw}.{sig}"


def decode_token(token: str) -> dict[str, Any]:
    try:
        raw, sig = token.split(".", 1)
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid token format")
    expected = hmac.new(SECRET_KEY.encode(), raw.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        raise HTTPException(status_code=401, detail="Invalid token signature")
    pad = "=" * (-len(raw) % 4)
    payload = json.loads(base64.urlsafe_b64decode(raw + pad).decode())
    if payload.get("exp", 0) < int(time.time()):
        raise HTTPException(status_code=401, detail="Token expired")
    return payload


def get_current_user(authorization: Optional[str] = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    token = authorization.split(" ", 1)[1].strip()
    data = decode_token(token)
    with get_db() as db:
        row = db.execute(
            "SELECT id, email, full_name, role, company_name, phone, is_verified, is_demo FROM users WHERE id = ?",
            (data["sub"],),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=401, detail="User not found")
    user = dict(row)
    user["is_verified"] = bool(user["is_verified"])
    user["is_demo"] = bool(user["is_demo"])
    return user


_CITY_ALIASES = {
    "hyd": "Hyderabad, Telangana, India",
    "blr": "Bengaluru, Karnataka, India",
    "bangalore": "Bengaluru, Karnataka, India",
    "mum": "Mumbai, Maharashtra, India",
    "del": "New Delhi, India",
    "chn": "Chennai, Tamil Nadu, India",
}


def auto_geocode(address: str, locality: str, city: str) -> tuple[Optional[float], Optional[float]]:
    raw = (address or "").strip() or f"{locality}, {city}"
    parts = [_CITY_ALIASES.get(p.strip().lower(), p.strip()) for p in raw.split(",") if p.strip()]
    query = ", ".join(parts)
    if query and "india" not in query.lower():
        query = f"{query}, India"
    if not query:
        return None, None
    try:
        qs = urllib.parse.urlencode({"format": "json", "limit": 1, "q": query})
        req = urllib.request.Request(
            f"https://nominatim.openstreetmap.org/search?{qs}",
            headers={"User-Agent": "AAVASA-RealEstate/2.0"},
        )
        with urllib.request.urlopen(req, timeout=4) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if data:
            return round(float(data[0]["lat"]), 6), round(float(data[0]["lon"]), 6)
    except Exception:
        pass
    return None, None


def require_role(*roles: str):
    def _checker(user: dict[str, Any] = Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user
    return _checker


def write_audit(db: sqlite3.Connection, actor: dict[str, Any], action: str, target_type: str, target_id: str, details: str = ""):
    db.execute(
        "INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target_type, target_id, details, created_at) VALUES (?,?,?,?,?,?,?,?)",
        (actor["id"], actor["full_name"], actor["role"], action, target_type, target_id, details, now_iso()),
    )


def row_to_property(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["amenities"] = json.loads(d.pop("amenities_json") or "[]")
    d["images"] = json.loads(d.pop("images_json") or "[]")
    d["has_3d_experience"] = bool(d.get("has_3d_experience"))
    d["is_verified"] = bool(d.get("is_verified"))
    d["is_demo"] = bool(d.get("is_demo"))
    d["is_featured"] = bool(d.get("is_featured"))
    return d


# ---------------------------------------------------------------------------
# Clean Production Schema Initialization (ZERO fake seed rows!)
# ---------------------------------------------------------------------------
def init_db():
    with get_db() as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                full_name TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('customer', 'builder', 'admin')),
                company_name TEXT,
                phone TEXT,
                is_verified INTEGER DEFAULT 0,
                is_demo INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS properties (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                listing_code TEXT UNIQUE NOT NULL,
                builder_id INTEGER NOT NULL,
                builder_company TEXT,
                builder_name TEXT,
                builder_phone TEXT,
                builder_email TEXT,
                title TEXT NOT NULL,
                tagline TEXT,
                listing_type TEXT NOT NULL CHECK (listing_type IN ('rent', 'sale')),
                property_type TEXT NOT NULL,
                city TEXT NOT NULL,
                locality TEXT NOT NULL,
                address TEXT NOT NULL,
                latitude REAL,
                longitude REAL,
                monthly_rent INTEGER,
                sale_price INTEGER,
                security_deposit INTEGER,
                maintenance_monthly INTEGER,
                brokerage_fee INTEGER,
                utilities_monthly INTEGER,
                furnishing_charges INTEGER,
                lease_duration TEXT,
                carpet_area_sqft INTEGER NOT NULL,
                built_up_area_sqft INTEGER,
                bedrooms INTEGER NOT NULL,
                bathrooms INTEGER NOT NULL,
                floor_number INTEGER,
                total_floors INTEGER,
                parking_slots INTEGER DEFAULT 0,
                furnishing_status TEXT NOT NULL,
                availability_date TEXT,
                description TEXT,
                amenities_json TEXT DEFAULT '[]',
                images_json TEXT DEFAULT '[]',
                floor_plan_url TEXT,
                video_url TEXT,
                virtual_tour_url TEXT,
                has_3d_experience INTEGER DEFAULT 0,
                data_source TEXT DEFAULT 'builder_provided',
                is_verified INTEGER DEFAULT 0,
                is_demo INTEGER DEFAULT 0,
                is_featured INTEGER DEFAULT 0,
                status TEXT DEFAULT 'under_review',
                review_feedback TEXT,
                nearby_metro_km REAL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS saved_properties (
                user_id INTEGER NOT NULL,
                property_id INTEGER NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (user_id, property_id)
            );
            CREATE TABLE IF NOT EXISTS enquiries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                property_id INTEGER,
                user_id INTEGER,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT,
                message TEXT NOT NULL,
                status TEXT DEFAULT 'open',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS visit_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                property_id INTEGER NOT NULL,
                user_id INTEGER,
                preferred_date TEXT NOT NULL,
                preferred_slot TEXT NOT NULL,
                notes TEXT,
                status TEXT DEFAULT 'pending',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS designs_3d (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                property_id INTEGER,
                title TEXT NOT NULL,
                style_preset TEXT NOT NULL,
                scene_json TEXT NOT NULL,
                is_demo INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS media_uploads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uploader_id INTEGER,
                property_id INTEGER,
                original_name TEXT NOT NULL,
                stored_name TEXT NOT NULL,
                media_type TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                actor_id INTEGER,
                actor_name TEXT NOT NULL,
                actor_role TEXT NOT NULL,
                action TEXT NOT NULL,
                target_type TEXT,
                target_id TEXT,
                details TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
            CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
            CREATE INDEX IF NOT EXISTS idx_properties_status ON properties(status);
            CREATE INDEX IF NOT EXISTS idx_properties_city ON properties(city);
            CREATE INDEX IF NOT EXISTS idx_properties_builder ON properties(builder_id);
            CREATE INDEX IF NOT EXISTS idx_enquiries_property ON enquiries(property_id);
            CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(id DESC);
            """
        )

        # Optional env-configured real owner Admin bootstrap (never hardcoded passwords!)
        env_email = os.environ.get("AAVASA_ADMIN_EMAIL")
        env_pass = os.environ.get("AAVASA_ADMIN_PASSWORD")
        if env_email and env_pass:
            exists = db.execute("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", (env_email,)).fetchone()
            if not exists:
                db.execute(
                    "INSERT INTO users (email, password_hash, full_name, role, company_name, is_verified, is_demo) VALUES (?,?,?,?,?,1,0)",
                    (env_email.lower(), hash_password(env_pass), os.environ.get("AAVASA_ADMIN_NAME", "Site Administrator"), "admin", "AAVASA"),
                )

    if hasattr(app, "state") and hasattr(app.state, "init_staging_table"):
        app.state.init_staging_table()


init_db()


# ---------------------------------------------------------------------------
# Pydantic Models
# ---------------------------------------------------------------------------
class RegisterIn(BaseModel):
    email: str = Field(..., min_length=4, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)
    role: str = Field(default="customer")
    company_name: Optional[str] = None
    phone: Optional[str] = None


class AdminSetupIn(BaseModel):
    email: str = Field(..., min_length=4, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)


class LoginIn(BaseModel):
    email: str
    password: str


class GoogleAuthIn(BaseModel):
    credential: str
    role: str = Field(default="customer")
    company_name: Optional[str] = None


class PropertyIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=180)
    tagline: Optional[str] = None
    listing_type: str = Field(default="rent")
    property_type: str = Field(default="Sky Apartment")
    city: str
    locality: str
    address: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    monthly_rent: Optional[int] = None
    sale_price: Optional[int] = None
    security_deposit: Optional[int] = None
    maintenance_monthly: Optional[int] = None
    brokerage_fee: Optional[int] = None
    utilities_monthly: Optional[int] = None
    furnishing_charges: Optional[int] = 0
    lease_duration: Optional[str] = None
    carpet_area_sqft: int = Field(..., ge=100)
    built_up_area_sqft: Optional[int] = None
    bedrooms: int = Field(..., ge=0, le=20)
    bathrooms: int = Field(..., ge=1, le=20)
    floor_number: Optional[int] = None
    total_floors: Optional[int] = None
    parking_slots: int = 0
    furnishing_status: str = "Unfurnished"
    availability_date: Optional[str] = None
    description: str = ""
    amenities: list[str] = Field(default_factory=list)
    images: list[str] = Field(default_factory=list)
    floor_plan_url: Optional[str] = None
    video_url: Optional[str] = None
    virtual_tour_url: Optional[str] = None
    has_3d_experience: bool = False
    nearby_metro_km: Optional[float] = None
    builder_company: Optional[str] = None
    builder_name: Optional[str] = None
    builder_phone: Optional[str] = None
    builder_email: Optional[str] = None
    status: str = "under_review"


class ReviewIn(BaseModel):
    status: str
    feedback: Optional[str] = ""


class EnquiryIn(BaseModel):
    property_id: Optional[int] = None
    name: str
    email: str
    phone: Optional[str] = ""
    message: str


class VisitIn(BaseModel):
    property_id: int
    preferred_date: str
    preferred_slot: str
    notes: Optional[str] = ""


class Design3DIn(BaseModel):
    property_id: Optional[int] = None
    title: str
    style_preset: str
    scene_json: dict[str, Any]


# ---------------------------------------------------------------------------
# Health & Auth Status
# ---------------------------------------------------------------------------
@app.get("/api/health")
def health():
    with get_db() as db:
        has_admin = db.execute("SELECT COUNT(*) FROM users WHERE role = 'admin'").fetchone()[0] > 0
        total_users = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        total_props = db.execute("SELECT COUNT(*) FROM properties").fetchone()[0]
    staging_info = staging_health_summary()
    return {
        "status": "ok",
        "service": "AAVASA API",
        "version": "2.1.0",
        "has_admin": has_admin,
        "counts": {"users": total_users, "properties": total_props},
        "integrations": {
            "database": "sqlite (real persistent storage) / PostgreSQL schema ready",
            "auth": "HMAC-SHA256 bearer tokens (PBKDF2 password hashing)",
            "file_uploads": "real disk storage (/uploads & /uploads/staged)",
            "maps": "Google Maps + Leaflet OpenStreetMap/Satellite",
            "ai_room_detection": staging_info["room_detect_provider"],
            "ai_virtual_staging": staging_info["active_furnish_provider"],
            "email_notifications": "pending (configure SMTP_* in .env)",
        },
    }


@app.get("/api/auth/status")
def auth_status():
    with get_db() as db:
        has_admin = db.execute("SELECT COUNT(*) FROM users WHERE role = 'admin'").fetchone()[0] > 0
    return {"has_admin": has_admin, "google_enabled": bool(GOOGLE_CLIENT_ID), "google_client_id": GOOGLE_CLIENT_ID or None}


@app.post("/api/auth/google")
def google_auth(payload: GoogleAuthIn):
    """Real Google OAuth ID-token sign-in (NO OTP required). Verifies signature & audience via Google tokeninfo."""
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=503,
            detail="Google Sign-In is not configured yet. Set AAVASA_GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID in .env.",
        )
    qs = urllib.parse.urlencode({"id_token": payload.credential})
    try:
        with urllib.request.urlopen(f"https://oauth2.googleapis.com/tokeninfo?{qs}", timeout=10) as resp:
            info = json.loads(resp.read().decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=401, detail="Could not verify Google ID token.")

    if info.get("aud") != GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=401, detail="Google token audience mismatch.")
    if str(info.get("email_verified")).lower() != "true":
        raise HTTPException(status_code=401, detail="Google email is not verified.")

    email = info["email"].lower()
    full_name = info.get("name") or email.split("@")[0]

    with get_db() as db:
        row = db.execute("SELECT * FROM users WHERE LOWER(email) = LOWER(?)", (email,)).fetchone()
        if row:
            user = {k: row[k] for k in ("id", "email", "full_name", "role", "company_name", "phone", "is_verified", "is_demo")}
            user["is_verified"] = bool(user["is_verified"])
            user["is_demo"] = bool(user["is_demo"])
        else:
            role = payload.role if payload.role in ("customer", "builder") else "customer"
            is_verified = 1 if role == "customer" else 0
            cur = db.execute(
                "INSERT INTO users (email, password_hash, full_name, role, company_name, phone, is_verified, is_demo) VALUES (?,?,?,?,?,NULL,?,0)",
                (email, hash_password(secrets.token_urlsafe(32)), full_name, role, payload.company_name, is_verified),
            )
            uid = cur.lastrowid
            actor = {"id": uid, "full_name": full_name, "role": role}
            write_audit(db, actor, "Google Sign-In Registered", "user", email, f"Role: {role} (no OTP)")
            user = {
                "id": uid, "email": email, "full_name": full_name,
                "role": role, "company_name": payload.company_name, "phone": None,
                "is_verified": bool(is_verified), "is_demo": False,
            }
    return {"token": create_token(user["id"], user["role"], user["email"]), "user": user}


@app.post("/api/auth/setup-admin")
def setup_first_admin(payload: AdminSetupIn):
    """One-time secure owner admin setup. Permanently locked once any admin exists."""
    with get_db() as db:
        existing_admin = db.execute("SELECT COUNT(*) FROM users WHERE role = 'admin'").fetchone()[0]
        if existing_admin > 0:
            raise HTTPException(status_code=403, detail="Admin account already exists. Use Sign In.")
        cur = db.execute(
            "INSERT INTO users (email, password_hash, full_name, role, company_name, is_verified, is_demo) VALUES (?,?,?,'admin','AAVASA',1,0)",
            (payload.email.lower(), hash_password(payload.password), payload.full_name),
        )
        uid = cur.lastrowid
        actor = {"id": uid, "full_name": payload.full_name, "role": "admin"}
        write_audit(db, actor, "Initialized Owner Admin", "user", payload.email.lower(), "First-time setup completed.")
        token = create_token(uid, "admin", payload.email.lower())
        return {
            "token": token,
            "user": {
                "id": uid, "email": payload.email.lower(), "full_name": payload.full_name,
                "role": "admin", "company_name": "AAVASA", "phone": None, "is_verified": True, "is_demo": False,
            },
        }


@app.post("/api/auth/register")
def register(payload: RegisterIn):
    role = payload.role if payload.role in ("customer", "builder") else "customer"
    is_verified = 1 if role == "customer" else 0
    with get_db() as db:
        exists = db.execute("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", (payload.email,)).fetchone()
        if exists:
            raise HTTPException(status_code=400, detail="An account with this email already exists.")
        cur = db.execute(
            "INSERT INTO users (email, password_hash, full_name, role, company_name, phone, is_verified, is_demo) VALUES (?,?,?,?,?,?,?,0)",
            (payload.email.lower(), hash_password(payload.password), payload.full_name, role, payload.company_name, payload.phone, is_verified),
        )
        uid = cur.lastrowid
        actor = {"id": uid, "full_name": payload.full_name, "role": role}
        if role == "builder":
            write_audit(db, actor, "Builder Registered", "user", payload.company_name or payload.email.lower(), "Awaiting Admin verification.")
        token = create_token(uid, role, payload.email.lower())
        return {
            "token": token,
            "user": {
                "id": uid, "email": payload.email.lower(), "full_name": payload.full_name,
                "role": role, "company_name": payload.company_name, "phone": payload.phone,
                "is_verified": bool(is_verified), "is_demo": False,
            },
        }


@app.post("/api/auth/login")
def login(payload: LoginIn):
    with get_db() as db:
        row = db.execute("SELECT * FROM users WHERE LOWER(email) = LOWER(?)", (payload.email,)).fetchone()
    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    user = {k: row[k] for k in ("id", "email", "full_name", "role", "company_name", "phone", "is_verified", "is_demo")}
    user["is_verified"] = bool(user["is_verified"])
    user["is_demo"] = bool(user["is_demo"])
    return {"token": create_token(user["id"], user["role"], user["email"]), "user": user}


@app.get("/api/auth/me")
def me(user: dict[str, Any] = Depends(get_current_user)):
    return user


# ---------------------------------------------------------------------------
# Properties (Real CRUD + Strictly Scoped Ownership)
# ---------------------------------------------------------------------------
@app.get("/api/properties")
def list_properties(
    q: Optional[str] = Query(default=None),
    listing_type: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default="approved"),
    mine: bool = Query(default=False),
    user: dict[str, Any] = Depends(get_current_user),
):
    clauses = []
    params: list[Any] = []
    if mine:
        if user["role"] != "admin":
            clauses.append("builder_id = ?")
            params.append(user["id"])
    elif user["role"] == "admin":
        if status and status != "all":
            clauses.append("status = ?")
            params.append(status)
    else:
        clauses.append("status = ?")
        params.append("approved")
    if listing_type in ("rent", "sale"):
        clauses.append("listing_type = ?")
        params.append(listing_type)
    if q:
        like = f"%{q.lower()}%"
        clauses.append("(LOWER(title) LIKE ? OR LOWER(city) LIKE ? OR LOWER(locality) LIKE ? OR LOWER(listing_code) LIKE ?)")
        params.extend([like, like, like, like])
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_db() as db:
        rows = db.execute(f"SELECT * FROM properties {where} ORDER BY id DESC", params).fetchall()
    return [row_to_property(r) for r in rows]


@app.get("/api/properties/{prop_id}")
def get_property(prop_id: int, user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as db:
        row = db.execute("SELECT * FROM properties WHERE id = ?", (prop_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Property not found")
    if user["role"] != "admin" and row["status"] != "approved" and row["builder_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="This listing is not published yet")
    return row_to_property(row)


@app.post("/api/properties")
def create_property(payload: PropertyIn, user: dict[str, Any] = Depends(require_role("builder", "admin"))):
    if user["role"] == "builder" and not user["is_verified"]:
        raise HTTPException(status_code=403, detail="Builder account must be approved by Admin before submitting listings.")
    code = f"AAV-{secrets.randbelow(89999) + 10000}"
    lat, lng = payload.latitude, payload.longitude
    if lat is None or lng is None:
        lat, lng = auto_geocode(payload.address, payload.locality, payload.city)
    status = "approved" if user["role"] == "admin" and payload.status == "approved" else ("draft" if payload.status == "draft" else "under_review")
    with get_db() as db:
        cur = db.execute(
            """
            INSERT INTO properties (
                listing_code, builder_id, builder_company, builder_name, builder_phone, builder_email,
                title, tagline, listing_type, property_type,
                city, locality, address, latitude, longitude,
                monthly_rent, sale_price, security_deposit, maintenance_monthly,
                brokerage_fee, utilities_monthly, furnishing_charges, lease_duration,
                carpet_area_sqft, built_up_area_sqft, bedrooms, bathrooms,
                floor_number, total_floors, parking_slots, furnishing_status,
                availability_date, description, amenities_json, images_json,
                floor_plan_url, video_url, virtual_tour_url, has_3d_experience,
                nearby_metro_km, data_source, is_verified, is_demo, is_featured, status
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'builder_provided', 0, 0, 0, ?)
            """,
            (
                code, user["id"], payload.builder_company or user.get("company_name"),
                payload.builder_name or user["full_name"], payload.builder_phone or user.get("phone"),
                payload.builder_email or user["email"],
                payload.title, payload.tagline, payload.listing_type, payload.property_type,
                payload.city, payload.locality, payload.address, lat, lng,
                payload.monthly_rent, payload.sale_price, payload.security_deposit, payload.maintenance_monthly,
                payload.brokerage_fee, payload.utilities_monthly, payload.furnishing_charges, payload.lease_duration,
                payload.carpet_area_sqft, payload.built_up_area_sqft, payload.bedrooms, payload.bathrooms,
                payload.floor_number, payload.total_floors, payload.parking_slots, payload.furnishing_status,
                payload.availability_date, payload.description, json.dumps(payload.amenities), json.dumps(payload.images),
                payload.floor_plan_url, payload.video_url, payload.virtual_tour_url, int(payload.has_3d_experience),
                payload.nearby_metro_km, status,
            ),
        )
        write_audit(db, user, "Submitted Listing", "property", code, f"Status: {status}")
        row = db.execute("SELECT * FROM properties WHERE id = ?", (cur.lastrowid,)).fetchone()
    return row_to_property(row)


@app.put("/api/properties/{prop_id}")
def update_property(prop_id: int, payload: PropertyIn, user: dict[str, Any] = Depends(require_role("builder", "admin"))):
    with get_db() as db:
        existing = db.execute("SELECT * FROM properties WHERE id = ?", (prop_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Property not found")
        if user["role"] == "builder" and existing["builder_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="You can only edit your own listings")
        new_status = "under_review" if user["role"] == "builder" else (payload.status or existing["status"])
        lat, lng = payload.latitude, payload.longitude
        if lat is None or lng is None:
            lat, lng = auto_geocode(payload.address, payload.locality, payload.city)
        db.execute(
            """
            UPDATE properties SET
                title=?, tagline=?, listing_type=?, property_type=?, city=?, locality=?, address=?,
                latitude=?, longitude=?, monthly_rent=?, sale_price=?, security_deposit=?, maintenance_monthly=?,
                brokerage_fee=?, utilities_monthly=?, carpet_area_sqft=?, bedrooms=?, bathrooms=?,
                furnishing_status=?, description=?, amenities_json=?, images_json=?,
                video_url=?, floor_plan_url=?, has_3d_experience=?,
                status=?, review_feedback=NULL, updated_at=?
            WHERE id=?
            """,
            (
                payload.title, payload.tagline, payload.listing_type, payload.property_type,
                payload.city, payload.locality, payload.address, lat, lng,
                payload.monthly_rent, payload.sale_price, payload.security_deposit, payload.maintenance_monthly,
                payload.brokerage_fee, payload.utilities_monthly, payload.carpet_area_sqft,
                payload.bedrooms, payload.bathrooms, payload.furnishing_status, payload.description,
                json.dumps(payload.amenities), json.dumps(payload.images),
                payload.video_url, payload.floor_plan_url, int(payload.has_3d_experience),
                new_status, now_iso(), prop_id,
            ),
        )
        write_audit(db, user, "Updated / Resubmitted Listing", "property", existing["listing_code"], f"Status: {new_status}")
        updated = db.execute("SELECT * FROM properties WHERE id = ?", (prop_id,)).fetchone()
    return row_to_property(updated)


@app.delete("/api/properties/{prop_id}")
def delete_property(prop_id: int, user: dict[str, Any] = Depends(require_role("builder", "admin"))):
    with get_db() as db:
        existing = db.execute("SELECT listing_code, builder_id FROM properties WHERE id = ?", (prop_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Property not found")
        if user["role"] == "builder" and existing["builder_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="You can only delete your own listings")
        db.execute("DELETE FROM properties WHERE id = ?", (prop_id,))
        write_audit(db, user, "Deleted Listing", "property", existing["listing_code"], "")
    return {"deleted": True, "id": prop_id}


@app.post("/api/admin/properties/{prop_id}/review")
def review_property(prop_id: int, payload: ReviewIn, user: dict[str, Any] = Depends(require_role("admin"))):
    if payload.status not in ("approved", "action_required", "rejected"):
        raise HTTPException(status_code=400, detail="Invalid review status")
    with get_db() as db:
        row = db.execute("SELECT listing_code FROM properties WHERE id = ?", (prop_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Property not found")
        verified = 1 if payload.status == "approved" else 0
        db.execute(
            "UPDATE properties SET status = ?, review_feedback = ?, is_verified = ?, updated_at = ? WHERE id = ?",
            (payload.status, payload.feedback, verified, now_iso(), prop_id),
        )
        write_audit(db, user, f"Review: {payload.status}", "property", row["listing_code"], payload.feedback or "")
        updated = db.execute("SELECT * FROM properties WHERE id = ?", (prop_id,)).fetchone()
    return row_to_property(updated)


# ---------------------------------------------------------------------------
# Strictly Isolated Saved Properties, Enquiries, Visits & 3D Designs
# ---------------------------------------------------------------------------
@app.get("/api/saved")
def get_saved(user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as db:
        rows = db.execute(
            "SELECT p.* FROM properties p INNER JOIN saved_properties s ON s.property_id = p.id WHERE s.user_id = ? ORDER BY s.created_at DESC",
            (user["id"],),
        ).fetchall()
    return [row_to_property(r) for r in rows]


@app.post("/api/saved/{prop_id}")
def toggle_saved(prop_id: int, user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as db:
        exists = db.execute("SELECT 1 FROM saved_properties WHERE user_id = ? AND property_id = ?", (user["id"], prop_id)).fetchone()
        if exists:
            db.execute("DELETE FROM saved_properties WHERE user_id = ? AND property_id = ?", (user["id"], prop_id))
            return {"saved": False}
        db.execute("INSERT INTO saved_properties (user_id, property_id) VALUES (?, ?)", (user["id"], prop_id))
        return {"saved": True}


@app.post("/api/enquiries")
def create_enquiry(payload: EnquiryIn, user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as db:
        cur = db.execute(
            "INSERT INTO enquiries (property_id, name, email, phone, message, status, created_at) VALUES (?,?,?,?,?,'open',?)",
            (payload.property_id, payload.name or user["full_name"], user["email"], payload.phone, payload.message, now_iso()),
        )
    return {"id": cur.lastrowid, "status": "open"}


@app.get("/api/enquiries")
def list_enquiries(user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as db:
        if user["role"] == "admin":
            rows = db.execute(
                "SELECT e.*, p.title AS property_title, p.listing_code, p.builder_id FROM enquiries e LEFT JOIN properties p ON p.id = e.property_id ORDER BY e.id DESC"
            ).fetchall()
        elif user["role"] == "builder":
            rows = db.execute(
                "SELECT e.*, p.title AS property_title, p.listing_code, p.builder_id FROM enquiries e INNER JOIN properties p ON p.id = e.property_id WHERE p.builder_id = ? ORDER BY e.id DESC",
                (user["id"],),
            ).fetchall()
        else:
            rows = db.execute(
                "SELECT e.*, p.title AS property_title, p.listing_code, p.builder_id FROM enquiries e LEFT JOIN properties p ON p.id = e.property_id WHERE LOWER(e.email) = LOWER(?) ORDER BY e.id DESC",
                (user["email"],),
            ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/visits")
def create_visit(payload: VisitIn, user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as db:
        cur = db.execute(
            "INSERT INTO visit_requests (property_id, user_id, preferred_date, preferred_slot, notes, status, created_at) VALUES (?,?,?,?,?,'pending',?)",
            (payload.property_id, user["id"], payload.preferred_date, payload.preferred_slot, payload.notes, now_iso()),
        )
    return {"id": cur.lastrowid, "status": "pending"}


@app.get("/api/visits")
def list_visits(user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as db:
        if user["role"] == "admin":
            rows = db.execute(
                "SELECT v.*, p.title AS property_title, p.locality, p.builder_id, u.full_name AS customer_name FROM visit_requests v JOIN properties p ON p.id = v.property_id LEFT JOIN users u ON u.id = v.user_id ORDER BY v.id DESC"
            ).fetchall()
        elif user["role"] == "builder":
            rows = db.execute(
                "SELECT v.*, p.title AS property_title, p.locality, p.builder_id, u.full_name AS customer_name FROM visit_requests v JOIN properties p ON p.id = v.property_id LEFT JOIN users u ON u.id = v.user_id WHERE p.builder_id = ? ORDER BY v.id DESC",
                (user["id"],),
            ).fetchall()
        else:
            rows = db.execute(
                "SELECT v.*, p.title AS property_title, p.locality FROM visit_requests v JOIN properties p ON p.id = v.property_id WHERE v.user_id = ? ORDER BY v.id DESC",
                (user["id"],),
            ).fetchall()
    return [dict(r) for r in rows]


@app.get("/api/designs")
def list_designs(user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as db:
        rows = db.execute("SELECT * FROM designs_3d WHERE user_id = ? ORDER BY updated_at DESC", (user["id"],)).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["scene_json"] = json.loads(d["scene_json"])
        out.append(d)
    return out


@app.post("/api/designs")
def save_design(payload: Design3DIn, user: dict[str, Any] = Depends(get_current_user)):
    with get_db() as db:
        cur = db.execute(
            "INSERT INTO designs_3d (user_id, property_id, title, style_preset, scene_json, is_demo, created_at, updated_at) VALUES (?,?,?,?,?,0,?,?)",
            (user["id"], payload.property_id, payload.title, payload.style_preset, json.dumps(payload.scene_json), now_iso(), now_iso()),
        )
    return {"id": cur.lastrowid, "title": payload.title, "style_preset": payload.style_preset}


# ---------------------------------------------------------------------------
# Real Disk File Uploads (photos, videos, floor plans, .glb/.gltf)
# ---------------------------------------------------------------------------
@app.post("/api/uploads")
async def upload_media(
    file: UploadFile = File(...),
    media_type: str = Form(default="photo"),
    property_id: Optional[int] = Form(default=None),
    user: dict[str, Any] = Depends(require_role("builder", "admin")),
):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}")
    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds maximum upload limit.")
    stored = f"{secrets.token_hex(12)}{ext}"
    (UPLOAD_DIR / stored).write_bytes(data)
    with get_db() as db:
        db.execute(
            "INSERT INTO media_uploads (uploader_id, property_id, original_name, stored_name, media_type, size_bytes, created_at) VALUES (?,?,?,?,?,?,?)",
            (user["id"], property_id, file.filename or stored, stored, media_type, len(data), now_iso()),
        )
    return {"url": f"/uploads/{stored}", "original_name": file.filename, "media_type": media_type, "size_bytes": len(data)}


# ---------------------------------------------------------------------------
# Admin Users, Pagination, CSV Export & Audit Log
# ---------------------------------------------------------------------------
@app.get("/api/admin/users")
def list_users_paginated(
    role: Optional[str] = Query(default=None),
    verified: Optional[bool] = Query(default=None),
    q: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=200),
    user: dict[str, Any] = Depends(require_role("admin")),
):
    clauses = []
    params: list[Any] = []
    if role in ("customer", "builder", "admin"):
        clauses.append("role = ?")
        params.append(role)
    if verified is not None:
        clauses.append("is_verified = ?")
        params.append(int(verified))
    if q:
        like = f"%{q.lower()}%"
        clauses.append("(LOWER(full_name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(COALESCE(company_name,'')) LIKE ? OR LOWER(COALESCE(phone,'')) LIKE ?)")
        params.extend([like, like, like, like])
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    offset = (page - 1) * limit
    with get_db() as db:
        total = db.execute(f"SELECT COUNT(*) FROM users {where}", params).fetchone()[0]
        rows = db.execute(
            f"SELECT id, email, full_name, role, company_name, phone, is_verified, is_demo, created_at FROM users {where} ORDER BY id DESC LIMIT ? OFFSET ?",
            [*params, limit, offset],
        ).fetchall()
    return {
        "total": total, "page": page, "limit": limit,
        "pages": max(1, (total + limit - 1) // limit),
        "items": [{**dict(r), "is_verified": bool(r["is_verified"]), "is_demo": bool(r["is_demo"])} for r in rows],
    }


@app.get("/api/admin/export/users.csv")
def export_users_csv(user: dict[str, Any] = Depends(require_role("admin"))):
    with get_db() as db:
        rows = db.execute(
            "SELECT id, full_name, email, role, COALESCE(company_name,''), COALESCE(phone,''), is_verified, created_at FROM users ORDER BY id ASC"
        ).fetchall()
    lines = ["id,full_name,email,role,company_name,phone,is_verified,created_at"]
    for r in rows:
        lines.append(",".join(f'"{str(v).replace(chr(34), chr(34)*2)}"' for v in r))
    return Response(
        content="\n".join(lines),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=aavasa-users.csv"},
    )


@app.post("/api/admin/users/{user_id}/verify")
def verify_user(user_id: int, approved: bool = Query(default=True), user: dict[str, Any] = Depends(require_role("admin"))):
    with get_db() as db:
        row = db.execute("SELECT full_name, company_name FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="User not found")
        db.execute("UPDATE users SET is_verified = ? WHERE id = ?", (int(approved), user_id))
        write_audit(db, user, "Approved Builder" if approved else "Revoked Builder", "user", row["company_name"] or row["full_name"], "")
    return {"id": user_id, "is_verified": approved}


@app.get("/api/admin/overview")
def admin_overview(user: dict[str, Any] = Depends(require_role("admin"))):
    with get_db() as db:
        total = db.execute("SELECT COUNT(*) FROM properties").fetchone()[0]
        pending = db.execute("SELECT COUNT(*) FROM properties WHERE status IN ('under_review','action_required')").fetchone()[0]
        builders = db.execute("SELECT COUNT(*) FROM users WHERE role = 'builder'").fetchone()[0]
        customers = db.execute("SELECT COUNT(*) FROM users WHERE role = 'customer'").fetchone()[0]
        enquiries = db.execute("SELECT COUNT(*) FROM enquiries").fetchone()[0]
        verified = db.execute("SELECT COUNT(*) FROM properties WHERE is_verified = 1").fetchone()[0]
        floor_plans = db.execute("SELECT COUNT(*) FROM properties WHERE floor_plan_url IS NOT NULL").fetchone()[0]
        has_3d = db.execute("SELECT COUNT(*) FROM properties WHERE has_3d_experience = 1").fetchone()[0]
        audit = [dict(r) for r in db.execute("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 20").fetchall()]
        users = [
            {**dict(r), "is_verified": bool(r["is_verified"]), "is_demo": bool(r["is_demo"])}
            for r in db.execute("SELECT id, email, full_name, role, company_name, phone, is_verified, is_demo, created_at FROM users ORDER BY id DESC").fetchall()
        ]
    return {
        "kpis": {
            "total_listings": total,
            "awaiting_review": pending,
            "verified_builders": builders,
            "total_customers": customers,
            "monthly_enquiries": enquiries,
        },
        "health": {
            "verified_pct": round((verified / max(total, 1)) * 100) if total else 0,
            "floor_plan_pct": round((floor_plans / max(total, 1)) * 100) if total else 0,
            "studio_3d_pct": round((has_3d / max(total, 1)) * 100) if total else 0,
        },
        "audit_logs": audit,
        "users": users,
    }


register_staging_routes(
    app,
    get_db=get_db,
    get_current_user=get_current_user,
    require_role=require_role,
    write_audit=write_audit,
    now_iso=now_iso,
    upload_dir_getter=lambda: UPLOAD_DIR,
    legacy_json_getter=lambda: DB_PATH.parent / "room_stagings.json",
)
