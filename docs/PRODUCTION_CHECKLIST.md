# AAVASA — Production Launch Checklist

AAVASA is architected so **unlimited real Customers, Builders, Listings, Enquiries, Visits, Media Uploads, and 3D Models** scale cleanly from local development into production:

## 1. Environment & Secrets
- Set a strong random 64-character **`AAVASA_SECRET_KEY`** in production environment variables.
- Restrict **`AAVASA_CORS_ORIGINS`** to your exact production HTTPS domain (e.g., `https://aavasa.com`).
- Remove or rotate default demo account passwords before opening public traffic.

## 2. Database Upgrade (SQLite → Managed PostgreSQL)
- Run [schema.sql](file:///d:/project/AAVASA-NEW/database/schema.sql) against managed PostgreSQL (Supabase, Neon, AWS RDS, or Cloud SQL).
- Indexes are already included on `users(role)`, `users(email)`, `properties(status)`, `properties(city)`, `enquiries(property_id)`, and `audit_logs(created_at)`.
- Point `AAVASA_DATABASE_URL` to your PostgreSQL instance.

## 3. Media & 3D Asset Storage (Local Disk → Cloud Object Storage)
- Replace local `/uploads` writes with **Cloudflare R2** or **AWS S3** signed upload/download URLs for high-volume photos, walkthrough videos, floor plan PDFs, and `.glb/.gltf` 3D scans.

## 4. Transactional Email & Notifications
- Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` (e.g., Resend, SendGrid, AWS SES) for:
  - Builder verification approvals
  - Property review decisions (`approved` / `action_required`)
  - Customer visit confirmations & password recovery

## 5. Real-Scale 3D Property Scans
- Run `TiElixir/blender-anything` or Polycam / LiDAR externally (documented in [BLENDER_ANYTHING_PIPELINE.md](file:///d:/project/AAVASA-NEW/docs/BLENDER_ANYTHING_PIPELINE.md)), export optimized `.glb`, and attach directly to each listing.

## 6. Deployment & Custom Domain
- **Frontend**: `npm run build` → deploy `frontend/dist/` to **Cloudflare Pages** or **Vercel**.
- **Backend**: Deploy `backend/main.py` with `uvicorn` behind HTTPS (Railway, Render, Fly.io, or Cloud Run).
- Replace the temporary Cloudflare Quick Tunnel with a permanent domain + TLS certificate.
