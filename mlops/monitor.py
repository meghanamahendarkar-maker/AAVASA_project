"""
AAVASA — Lightweight FDE Monitoring Script (Pure Python Stdlib)
Tracks room-type distribution, interior style popularity, Admin approve/reject
rates, and optional live API health — zero heavy dependencies on your laptop.
"""

from __future__ import annotations

import json
import os
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
STAGING_STORE = BASE_DIR / "database" / "room_stagings.json"
REPORT_DIR = BASE_DIR / "reports"
REPORT_PATH = REPORT_DIR / "staging_report.json"


def check_api_health(api_base: str) -> dict:
    if not api_base:
        return {"checked": False}
    url = f"{api_base.rstrip('/')}/api/health"
    try:
        with urllib.request.urlopen(url, timeout=15) as resp:
            return {"checked": True, "status_code": resp.status, "body": json.loads(resp.read().decode("utf-8"))}
    except Exception as exc:
        return {"checked": True, "error": str(exc)}


def main() -> None:
    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    items: list[dict] = []
    if STAGING_STORE.exists():
        try:
            items = json.loads(STAGING_STORE.read_text(encoding="utf-8"))
        except Exception:
            items = []

    room_counts = Counter(i.get("room_type", "Unknown") for i in items)
    style_counts = Counter(i.get("style", "Unknown") for i in items)
    status_counts = Counter(i.get("status", "pending") for i in items)
    source_counts = Counter(i.get("source", "unknown") for i in items)

    total = len(items)
    reviewed = status_counts["approved"] + status_counts["rejected"]
    approval_rate = round((status_counts["approved"] / reviewed) * 100, 1) if reviewed else None

    api_health = check_api_health(os.environ.get("AAVASA_API_URL", ""))

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "project": "AAVASA",
        "total_staged_photos": total,
        "room_type_distribution": dict(room_counts),
        "style_popularity": dict(style_counts),
        "review_status": dict(status_counts),
        "source_breakdown": dict(source_counts),
        "admin_approval_rate_pct": approval_rate,
        "api_health": api_health,
    }

    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
