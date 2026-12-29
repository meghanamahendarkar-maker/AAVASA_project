# AAVASA — Experience the art of living.

A luxury real-estate discovery and interactive 3D interior-visualization platform built with **React + TypeScript + Tailwind CSS + Framer Motion + Three.js / React Three Fiber** and a **thin, lightweight FastAPI REST backend** (zero heavy Python ML/ORM dependencies).

---

## Quick Start (Windows)

### 1. Setup
Double-click `scripts\setup.bat` or run:
```powershell
cd d:\project\AAVASA-NEW
.\scripts\setup.bat
```

### 2. Start Both Servers
Double-click `scripts\start.bat` or run:
```powershell
cd d:\project\AAVASA-NEW
.\scripts\start.bat
```
- **Frontend**: `http://localhost:5173`
- **FastAPI Backend**: `http://127.0.0.1:8001`
- **Interactive API Docs (Swagger)**: `http://127.0.0.1:8001/docs`

> **Note:** The React frontend also works smoothly in **Local Demo Mode** if FastAPI is not yet running, and automatically connects to FastAPI when `127.0.0.1:8001` is online.

---

## Safe Demo Accounts

All listings, addresses, prices, and accounts are fictional and clearly marked **DEMO**.

| Role | Email | Password | Portal Route |
| :--- | :--- | :--- | :--- |
| Customer | `customer@aavasa.demo` | `Demo@123` | `/customer` |
| Builder | `builder@aavasa.demo` | `Demo@123` | `/builder` |
| Admin | `admin@aavasa.demo` | `Demo@123` | `/admin` |

You can also use the **one-click demo role buttons** on `/auth` or the **Portals** dropdown in the top navigation bar.

---

## Folder Structure

```text
AAVASA-NEW/
├── frontend/               # React + Vite + TypeScript + Tailwind + Three.js + Leaflet
│   ├── src/
│   │   ├── components/     # BrandLogo, Navbar, Footer, PropertyCard, PortalShell
│   │   ├── context/        # AppContext (auth, saved, compare, enquiries, visits, 3D designs, audit)
│   │   ├── data/           # Demo listings & 3D furniture asset catalog / style presets
│   │   ├── lib/            # Thin API client & transparent INR rental breakdown helpers
│   │   └── pages/          # Welcome, Home, Properties, Details, Map, Virtual Tours,
│   │                       #   AI 3D Studio, Auth, Customer, Builder, Admin, About, Contact, Support
├── backend/
│   ├── main.py             # Lightweight FastAPI REST API (stdlib sqlite3 + HMAC auth)
│   └── requirements.txt    # fastapi, uvicorn, pydantic, python-multipart only
├── database/
│   └── schema.sql          # PostgreSQL-compatible relational schema
├── scripts/
│   ├── setup.bat           # Windows one-step dependency installer
│   └── start.bat           # Windows dual-server launcher
├── docs/
│   └── ARCHITECTURE.md     # Route map, API endpoints & integration status
└── .env.example
```

---

## Integration & Accuracy Status

| Capability | Status | Details |
| :--- | :--- | :--- |
| Multi-page luxury UI & Welcome screen | **Functional** | React Router, Tailwind CSS, Framer Motion |
| Property discovery, filters & INR cost math | **Functional** | Transparent `Unavailable` labels — never invents fees |
| Interactive dark map & price pins | **Functional** | Leaflet + OpenStreetMap (no API key required) |
| Split-screen Original vs Furnished tour | **Functional** | Draggable divider, room & lighting mood controls |
| AI 3D Dream Home Studio | **Functional (Interactive 3D)** | Live Three.js / React Three Fiber dollhouse, move/rotate/scale/materials |
| Auth, RBAC, CRUD, Uploads, Audit Log | **Functional** | Thin FastAPI + SQLite (PostgreSQL schema provided) |
| AI photo-to-3D reconstruction | **Mocked Preview** | External vision/photogrammetry provider key not configured |
| Email notifications (SMTP) | **Pending** | Configure `SMTP_*` in `.env` for live emails |

---

## Critical Accuracy Notice
A few ordinary photographs cannot guarantee a dimensionally accurate 3D architectural model. The studio explicitly labels geometry as **AI-ESTIMATED GEOMETRY** and notes that **virtual furniture is not included in actual rentals**.
