# AAVASA Architecture & Route Map

## Tech Split (Lightweight Backend)
- **Frontend (`frontend/`)**: React 18, Vite 5, TypeScript, Tailwind CSS, Framer Motion, React Router, Three.js / React Three Fiber, Drei, Leaflet, Lucide Icons.
- **Backend (`backend/main.py`)**: Thin FastAPI REST server using only `fastapi`, `uvicorn`, `pydantic`, `python-multipart`, and Python standard library (`sqlite3`, `hmac`, `hashlib`, `json`, `secrets`). No heavy Python ML, OpenCV, or compiled ORM dependencies.
- **Database**: Local SQLite (`database/aavasa.db`, auto-initialized with safe DEMO seed) + PostgreSQL-ready DDL in `database/schema.sql`.

## Frontend Routes
| Route | Page | Purpose |
| :--- | :--- | :--- |
| `/` | `WelcomePage` | Full-screen cinematic entry (separate from main nav) |
| `/home` | `HomePage` | Hero, floating search pill, Featured & Recent Residences, 3D Studio intro |
| `/properties` | `PropertiesPage` | Filter sidebar, Grid/List toggle, Sort, Save/Compare tray, Pagination |
| `/properties/:id` | `PropertyDetailsPage` | Bento gallery, Floor Plan/Video/360° tabs, Specs, transparent INR Financial card |
| `/map` | `ExploreMapPage` | Split list + real dark Leaflet map with champagne-gold price pins |
| `/virtual-tours` | `VirtualToursPage` | Draggable split Original vs Virtually Furnished slider + lighting moods |
| `/studio` | `Studio3DPage` | 6-step workflow + live Three.js cutaway dollhouse furniture studio |
| `/auth` | `AuthPage` | Sign In / Register + 1-click DEMO role login |
| `/customer` | `CustomerPortalPage` | Saved homes, Compare table, Visits, Enquiries, Saved 3D Designs |
| `/builder` | `BuilderPortalPage` | Portfolio KPIs, Listing table, Submit Property form, Upload dropzone |
| `/admin` | `AdminPortalPage` | Review queue (`Approve`/`Request Changes`/`Reject`), Activity chart, Audit log |
| `/about` | `AboutPage` | Vision & product principles |
| `/contact` | `ContactPage` | Advisory details + working enquiry form |
| `/support` | `SupportPage` | FAQs, Privacy Policy, Terms & Conditions, Listing Guidelines |

## REST API Endpoints (`http://localhost:8000/api`)
- `GET /health` — Server & integration status
- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- `GET /properties`, `GET /properties/{id}`, `POST /properties` (builder/admin)
- `POST /admin/properties/{id}/review` (admin)
- `GET /saved`, `POST /saved/{id}`
- `GET /enquiries`, `POST /enquiries`
- `GET /visits`, `POST /visits`
- `GET /designs`, `POST /designs`
- `POST /uploads` — Safe extension & size-checked media upload (`.jpg/.png/.webp/.pdf/.mp4/.glb/.gltf`)
- `GET /admin/overview` (admin KPIs, health %, audit logs, users)
