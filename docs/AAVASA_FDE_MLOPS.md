# AAVASA — Separate FDE + MLOps Workflow (Zero Paid Plans Required)

This setup adapts the **TicketRouter FDE + MLOps** discipline specifically for **AAVASA**, completely separated from TicketRouter or any other project:

- **Dedicated folder & Git repo:** `d:\project\AAVASA-NEW\` (independent `.git` repo — push to its own GitHub repo `aavasa`)
- **Dedicated Colab notebook:** [`mlops/aavasa_colab_staging.ipynb`](../mlops/aavasa_colab_staging.ipynb)
- **Dedicated Google Drive folder:** `/content/drive/MyDrive/aavasa-staging-mlops/`
- **Dedicated Docker image:** `ghcr.io/<your-github-username>/aavasa-api:latest`
- **Dedicated CI/CD & daily monitoring:** `.github/workflows/ci.yml` & `.github/workflows/monitor.yml`

## How Everything Works Together (Light Laptop + Free Tier)

1. **GitHub (Free):** Create a brand-new **separate** empty repo named `aavasa` on https://github.com/new (do **not** reuse `ticketrouter`).
   - Run from `d:\project\AAVASA-NEW`:
     ```powershell
     git remote add origin https://github.com/<your-username>/aavasa.git
     git push -u origin main
     ```
   - GitHub Actions automatically runs:
     - `backend-ci`: `compileall` + `pytest -v` ([`tests/test_api.py`](../tests/test_api.py) — role isolation, admin approvals, auth locks).
     - `frontend-ci`: `npm run typecheck` + `npm run build`.
     - `docker-publish`: pushes your separate `aavasa-api` Docker image to **GHCR** automatically (no Docker Desktop or paid Docker Hub needed!).

2. **Google Colab Free T4 GPU (AI Virtual Interior Staging):**
   - Upload [`mlops/aavasa_colab_staging.ipynb`](../mlops/aavasa_colab_staging.ipynb) to https://colab.research.google.com
   - Set `Runtime → Change runtime type → T4 GPU` and run cells 1–6.
   - Copy the printed line into `d:\project\AAVASA-NEW\frontend\.env`:
     ```env
     COLAB_STAGING_URL=https://<your-colab-tunnel>.trycloudflare.com
     ```
   - Restart Vite (`npm run dev`). Clicking **`Generate [Style]`** in AAVASA now runs **SD 1.5 + ControlNet Canny** on **Colab's T4 GPU** (preserving walls, doors, windows & perspective) and saves furnished images separately under `/uploads/staged/`!

3. **Room Type Detection (Free Live):**
   - `GEMINI_API_KEY` in `frontend\.env` powers **`Detect Room`** via `gemini-3.5-flash-lite` on Google's Free Tier (already tested live!).

4. **Permanent Hosting (Optional, Free Render Tier):**
   - Connect your separate `aavasa` GitHub repo on https://dashboard.render.com/blueprints using [`render.yaml`](../render.yaml).
   - **Important persistence warning (same as TicketRouter Page 9):** Render's free filesystem is ephemeral, so SQLite resets on redeploy. Use a free/managed **PostgreSQL** DB (`database/schema.sql`) before storing real production customer data.

5. **Daily Monitoring:**
   - `.github/workflows/monitor.yml` runs [`mlops/monitor.py`](../mlops/monitor.py) daily at `02:30 UTC (08:00 IST)` and uploads `reports/staging_report.json` as an artifact.
   - Optionally set GitHub repo variable `AAVASA_API_URL` to your Render API URL to ping `/api/health`.

## Security Rule
- **Never** commit `.env`, API keys, tokens, or passwords. `.gitignore` already excludes all `.env` files, `database/aavasa.db`, `database/room_stagings.json`, and `uploads/`.
- **Never** share GitHub, Docker, or Google passwords in chat — sign in directly in your browser.
