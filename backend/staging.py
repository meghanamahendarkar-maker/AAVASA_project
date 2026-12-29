"""
AAVASA — Production AI Virtual Interior Staging Service (Zero heavy local ML!)
Pure stdlib HTTPS calls to always-on, pay-as-you-go cloud AI providers with
strict role-based access control and SQLite persistence.

Provider priority (no Colab tab, no temporary tunnels needed):
  1. FAL_KEY             -> fal.ai FLUX.1 Kontext [pro] (fast, architectural edit)
  2. REPLICATE_API_TOKEN -> Replicate black-forest-labs/flux-kontext-pro
  3. GEMINI_API_KEY      -> Google Gemini Cloud (gemini-nano-banana-2.1, requires billing)
  4. COLAB_STAGING_URL   -> Optional legacy fallback only if explicitly set

Room type detection:
  - GEMINI_API_KEY       -> Google Gemini 3.5 Flash-Lite (works on Free Tier!)
"""

from __future__ import annotations

import base64
import io
import json
import mimetypes
import os
import re
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Callable, Optional

from fastapi import Depends, HTTPException, Query
from PIL import Image
from pydantic import BaseModel

STYLE_PROMPTS: dict[str, str] = {
    "Luxury": (
        "opulent contemporary luxury style with plush cream and champagne upholstered furniture, "
        "brushed brass accents, honed travertine marble coffee table, sculptural warm lamps, "
        "layered silk-wool area rug, tall indoor fiddle-leaf plant, refined subtle potted plant"
    ),
    "Minimalist": (
        "calm Japanese-inspired minimalist interior with low-profile warm ivory linen furniture, "
        "uncluttered surfaces, pale oak accents, soft neutral rug, "
        "single sculptural olive tree, serene monochrome ivory and taupe palette"
    ),
    "Scandinavian": (
        "airy Scandinavian interior with light birch wood furniture, cozy ivory boucle seating, "
        "muted sage and olive throw pillows, textured knit blanket, woven jute rug, "
        "black-framed botanical art, abundant indoor greenery, crisp bright daylight"
    ),
    "Contemporary": (
        "sleek contemporary designer interior with crisp tailored silhouettes, "
        "dark walnut and matte black bronze accents, subtle geometric textures, "
        "minimal tabletop decor"
    ),
    "Bohemian": (
        "warm curated bohemian luxury interior with rattan and carved teak accents, "
        "layered terracotta, olive, and ivory textiles, vintage kilim rug, indoor monstera and trailing plants, "
        "potted monstera plant"
    ),
    "Modern Classic": (
        "timeless modern classic interior with tailored tufted neutral upholstery, "
        "rich walnut side tables, small antique brass table lamps, "
        "bordered wool area rug, "
    ),
}

STYLE_SUMMARIES: dict[str, str] = {
    "Luxury": "Cream boucle, honed marble & brushed brass",
    "Minimalist": "Low-profile linen, pale oak & calm open space",
    "Scandinavian": "Light birch, cozy textures & crisp daylight",
    "Contemporary": "Tailored modular lines, walnut & bronze",
    "Bohemian": "Rattan, layered terracotta textiles & plants",
    "Modern Classic": "Tufted upholstery, pleated drapes & antique brass",
}

ROOM_FURNITURE_HINTS: dict[str, str] = {
    "Bedroom": (
        "dressed queen or king bed with upholstered "
        "matching nightstands with warm bedside lamps, soft area rug under bed, floor-length curtains "
        "framing existing windows without blocking them, framed artwork, potted plant"
    ),
    "Living Room": (
        "well-proportioned sofa or sectional, coffee table, accent armchair, large textured area rug, "
        "side table with lamp, small floor lamp, one potted floor plant, "
        "keeping balcony glass, doors, and walkways completely open"
    ),
    "Kitchen": (
        "sleek counter stools if there is an island or breakfast counter, ceramic fruit bowl, small herb pot, "
        "minimal coffee maker, wooden cutting board, keeping all existing cabinets, countertops, sink, and appliances untouched"
    ),
    "Bathroom": (
        "neatly rolled plush white spa towels, woven basket, amber glass soap dispenser, ceramic tray, "
        "fresh eucalyptus vase, soft neutral bath mat, keeping all existing fixtures, tiles, mirror, and shower glass untouched"
    ),
    "Dining Room": (
        "refined wooden or marble dining table with 4 to 6 upholstered chairs scaled to the room, "
        "minimal ceramic centerpiece, textured rug underneath, placed strictly on the open floor"
    ),
    "Balcony": (
        "compact woven outdoor lounge chairs, small round stone bistro table, ceramic planters with lush greenery, "
        "subtle warm lantern, preserving railing and outdoor view"
    ),
    "Study": (
        "sleek walnut desk, tailored ergonomic accent chair, warm brass desk lamp, neatly styled minimal shelf, "
        "subtle neutral rug, small indoor plant"
    ),
    "Car Parking": (
        "clean, well-lit modern residential parking bay keeping pillars, walls, ceiling pipes, floor markings, "
        "and driveway layout completely untouched"
    ),
}

ARCHITECTURAL_RULES = (
    "CRITICAL ARCHITECTURAL PRESERVATION RULES: Keep the EXACT original walls, wall color, ceiling, "
    "ceiling lights/fixtures, flooring, doors, handles, windows, window frames, outdoor view, electrical outlets, "
    "baseboards, room dimensions, and camera angle/perspective completely unchanged. Only add realistic, "
    "properly scaled furniture, rugs, lighting, curtains, art, and subtle decor with accurate contact shadows "
    "and natural window light bounce. Photorealistic Architectural Digest interior photography. "
    "No text, no watermarks, no split-screen borders, no cartoon or CGI look."
)

MAX_MANUAL_BYTES = 18 * 1024 * 1024


class AnalyzeIn(BaseModel):
    image_url: str


FURNISH_LEVELS: dict[str, dict[str, Any]] = {
    "subtle": {
        "label": "Subtle Refresh",
        "strength": 0.58,
        "hint": "Add light minimal accents, decor, and soft styling while keeping the room airy and open.",
    },
    "balanced": {
        "label": "Balanced Furnished",
        "strength": 0.72,
        "hint": "Place essential, properly scaled furniture (main seating or bed, table, rug, lamp, plant) with comfortable open walkways.",
    },
    "full": {
        "label": "Full Makeover",
        "strength": 0.78,
        "hint": "Fully furnish the entire empty room floor with a complete cohesive designer layout: primary furniture set, rug, lighting, coffee/side tables, floor lamp, and potted plant.",
    },
}


class FurnishIn(BaseModel):
    property_id: int
    original_url: str
    room_type: str = "Living Room"
    style: str = "Luxury"
    furnish_level: str = "full"
    custom_note: Optional[str] = ""
    auto_approve: bool = False


class ManualPairIn(BaseModel):
    property_id: int
    original_url: str
    room_type: str = "Living Room"
    style: str = "Scandinavian"
    furnished_data_url: str
    auto_approve: bool = False


class RoomLabelIn(BaseModel):
    image_url: str
    room_type: str


class ReviewStagingIn(BaseModel):
    id: str
    status: str


def _ext_from_mime(mime: str) -> str:
    m = (mime or "").lower()
    if "png" in m:
        return ".png"
    if "webp" in m:
        return ".webp"
    return ".jpg"


def _mime_from_path(path: Path) -> str:
    ext = path.suffix.lower()
    if ext == ".png":
        return "image/png"
    if ext == ".webp":
        return "image/webp"
    return "image/jpeg"


def _http_json(
    url: str,
    method: str = "GET",
    payload: Optional[dict[str, Any]] = None,
    headers: Optional[dict[str, str]] = None,
    timeout: int = 90,
) -> tuple[int, dict[str, Any], str]:
    hdrs = {"Accept": "application/json", "User-Agent": "AAVASA-API/2.1"}
    if headers:
        hdrs.update(headers)
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            try:
                return resp.status, json.loads(raw), raw
            except Exception:
                return resp.status, {}, raw
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            return exc.code, json.loads(raw), raw
        except Exception:
            return exc.code, {}, raw
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        msg = f"Upstream server unreachable: {exc}"
        return 503, {"detail": msg}, msg


def _download_bytes(url: str, timeout: int = 60) -> tuple[bytes, str]:
    req = urllib.request.Request(url, headers={"User-Agent": "AAVASA-API/2.1"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read(), resp.headers.get("Content-Type") or "image/jpeg"


def _extract_gemini_text(data: dict[str, Any]) -> str:
    for step in data.get("steps") or []:
        if step.get("type") != "model_output":
            continue
        for c in step.get("content") or []:
            if c.get("type") == "text" and isinstance(c.get("text"), str):
                return c["text"]
    for out in data.get("outputs") or []:
        if out.get("type") == "text" and isinstance(out.get("text"), str):
            return out["text"]
    if isinstance(data.get("output_text"), str):
        return data["output_text"]
    return ""


def _extract_gemini_image(data: dict[str, Any]) -> Optional[tuple[bytes, str]]:
    direct = data.get("output_image")
    if isinstance(direct, dict) and direct.get("data"):
        return base64.b64decode(direct["data"]), str(direct.get("mime_type") or "image/jpeg")
    for step in data.get("steps") or []:
        if step.get("type") != "model_output":
            continue
        for c in step.get("content") or []:
            if c.get("type") == "image" and isinstance(c.get("data"), str):
                return base64.b64decode(c["data"]), str(c.get("mime_type") or "image/jpeg")
    for out in data.get("outputs") or []:
        if out.get("type") == "image" and isinstance(out.get("data"), str):
            return base64.b64decode(out["data"]), str(out.get("mime_type") or "image/jpeg")
    return None


def _build_staging_prompt(
    room_type: str,
    style: str,
    furnish_level: str = "full",
    custom_note: str = "",
) -> str:
    room_desc = ROOM_FURNITURE_HINTS.get(room_type, ROOM_FURNITURE_HINTS["Living Room"])
    style_desc = STYLE_PROMPTS.get(style, STYLE_PROMPTS["Scandinavian"])
    level_cfg = FURNISH_LEVELS.get(furnish_level, FURNISH_LEVELS["full"])
    note_clean = (custom_note or "").strip()[:200]
    note_part = f" User preference: {note_clean}." if note_clean else ""
    return (
        f"Virtually stage this EXACT empty {room_type.lower()} photograph in {style} interior style ({style_desc}). "
        f"{level_cfg['hint']} Add thoughtfully placed furniture: {room_desc}.{note_part} {ARCHITECTURAL_RULES}"
    )


def _get_provider_config() -> dict[str, str]:
    return {
        "fal_key": os.environ.get("FAL_KEY", "").strip(),
        "replicate_token": os.environ.get("REPLICATE_API_TOKEN", "").strip(),
        "cf_account_id": os.environ.get("CF_ACCOUNT_ID", "").strip(),
        "cf_api_token": os.environ.get("CF_API_TOKEN", "").strip(),
        "gemini_key": os.environ.get("GEMINI_API_KEY", "").strip(),
        "colab_url": os.environ.get("COLAB_STAGING_URL", "").strip().rstrip("/"),
    }


def staging_health_summary() -> dict[str, Any]:
    cfg = _get_provider_config()
    has_cf = bool(cfg["cf_account_id"] and cfg["cf_api_token"])
    if cfg["fal_key"]:
        furnish_provider = "fal.ai FLUX.1 Kontext [pro] (24/7 Cloud)"
        furnish_mode = "fal"
    elif cfg["replicate_token"]:
        furnish_provider = "Replicate FLUX.1 Kontext [pro] (24/7 Cloud)"
        furnish_mode = "replicate"
    elif has_cf:
        furnish_provider = "Cloudflare FLUX.2 Klein 9B — Exact Room Staging (24/7 Free, No Card)"
        furnish_mode = "cloudflare"
    elif cfg["colab_url"]:
        furnish_provider = "AAVASA Colab T4 GPU (RealVisXL V5.0 + 1920px HD PNG)"
        furnish_mode = "colab"
    elif cfg["gemini_key"]:
        furnish_provider = "Add CF_ACCOUNT_ID + CF_API_TOKEN (free, no card) or FAL_KEY / billed Gemini"
        furnish_mode = "none"
    else:
        furnish_provider = "Manual Pair Photo (add CF_ACCOUNT_ID + CF_API_TOKEN for 24/7 free AI)"
        furnish_mode = "none"

    return {
        "configured": bool(cfg["fal_key"] or cfg["replicate_token"] or has_cf or cfg["colab_url"]),
        "furnish_mode": furnish_mode,
        "fal_configured": bool(cfg["fal_key"]),
        "replicate_configured": bool(cfg["replicate_token"]),
        "cloudflare_configured": has_cf,
        "gemini_configured": bool(cfg["gemini_key"]),
        "colab_configured": bool(cfg["colab_url"]),
        "active_furnish_provider": furnish_provider,
        "room_detect_provider": "Gemini 3.5 Flash-Lite (24/7 Cloud)" if cfg["gemini_key"] else "Manual selection",
        "engine": "FastAPI Cloud REST (Zero local GPU/ML)",
        "styles": list(STYLE_PROMPTS.keys()),
        "style_summaries": STYLE_SUMMARIES,
        "room_types": list(ROOM_FURNITURE_HINTS.keys()),
    }


def _load_image_bytes(image_url: str, upload_dir_getter: Callable[[], Path]) -> tuple[bytes, str]:
    if image_url.startswith("data:"):
        m = re.match(r"^data:([^;]+);base64,(.+)$", image_url, re.S)
        if not m:
            raise HTTPException(status_code=400, detail="Invalid image data URL.")
        return base64.b64decode(m.group(2)), m.group(1)

    if image_url.startswith("/uploads/"):
        rel = image_url[len("/uploads/"):].lstrip("/\\")
        upload_root = upload_dir_getter().resolve()
        candidate = (upload_root / rel).resolve()
        if not str(candidate).startswith(str(upload_root)):
            raise HTTPException(status_code=400, detail="Invalid upload path.")
        if not candidate.is_file():
            raise HTTPException(status_code=404, detail="Original room image file not found.")
        return candidate.read_bytes(), _mime_from_path(candidate)

    parsed = urllib.parse.urlparse(image_url)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(status_code=400, detail="Unsupported image URL.")
    return _download_bytes(image_url, timeout=30)


def _generate_via_fal(fal_key: str, img_bytes: bytes, mime: str, prompt: str) -> tuple[bytes, str, str]:
    b64 = base64.b64encode(img_bytes).decode("utf-8")
    data_uri = f"data:{mime};base64,{b64}"
    status, data, raw = _http_json(
        "https://fal.run/fal-ai/flux-pro/kontext",
        method="POST",
        headers={"Authorization": f"Key {fal_key}"},
        payload={
            "prompt": prompt,
            "image_url": data_uri,
            "guidance_scale": 3.5,
            "output_format": "png",
            "safety_tolerance": "2",
        },
        timeout=120,
    )
    if status >= 400:
        detail = data.get("detail") or data.get("error") or raw[:240]
        raise HTTPException(status_code=status if status in (401, 402, 403, 429) else 502, detail=f"fal.ai error: {detail}")
    images = data.get("images") or []
    if not images or not images[0].get("url"):
        raise HTTPException(status_code=502, detail="fal.ai returned no image URL.")
    out_bytes, out_mime = _download_bytes(images[0]["url"], timeout=60)
    return out_bytes, out_mime, "fal.ai FLUX.1 Kontext [pro]"


def _generate_via_replicate(rep_token: str, img_bytes: bytes, mime: str, prompt: str) -> tuple[bytes, str, str]:
    b64 = base64.b64encode(img_bytes).decode("utf-8")
    data_uri = f"data:{mime};base64,{b64}"
    status, data, raw = _http_json(
        "https://api.replicate.com/v1/models/black-forest-labs/flux-kontext-pro/predictions",
        method="POST",
        headers={
            "Authorization": f"Bearer {rep_token}",
            "Prefer": "wait=60",
        },
        payload={
            "input": {
                "prompt": prompt,
                "input_image": data_uri,
                "output_format": "png",
                "aspect_ratio": "match_input_image",
                "safety_tolerance": 2,
            }
        },
        timeout=90,
    )
    if status >= 400:
        detail = data.get("detail") or raw[:240]
        raise HTTPException(status_code=status if status in (401, 402, 403, 429) else 502, detail=f"Replicate error: {detail}")

    # Poll briefly if Replicate returned an async prediction
    poll_url = (data.get("urls") or {}).get("get")
    deadline = time.time() + 180
    while data.get("status") in ("starting", "processing") and poll_url and time.time() < deadline:
        time.sleep(2.5)
        p_status, data, _ = _http_json(
            poll_url,
            method="GET",
            headers={"Authorization": f"Bearer {rep_token}"},
            timeout=30,
        )
        if p_status >= 400:
            break

    if data.get("status") != "succeeded":
        err = data.get("error") or data.get("status") or "unknown"
        raise HTTPException(status_code=502, detail=f"Replicate generation did not complete: {err}")

    output = data.get("output")
    img_url = output[0] if isinstance(output, list) and output else output
    if not isinstance(img_url, str) or not img_url.startswith("http"):
        raise HTTPException(status_code=502, detail="Replicate returned no valid output image.")
    out_bytes, out_mime = _download_bytes(img_url, timeout=60)
    return out_bytes, out_mime, "Replicate FLUX.1 Kontext [pro]"


def _generate_via_gemini(api_key: str, img_bytes: bytes, mime: str, prompt: str) -> tuple[bytes, str, str]:
    b64 = base64.b64encode(img_bytes).decode("utf-8")
    status, data, raw = _http_json(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        method="POST",
        headers={
            "x-goog-api-key": api_key,
            "Api-Revision": "2026-05-20",
        },
        payload={
            "model": "gemini-nano-banana-2.1",
            "input": [
                {"type": "text", "text": prompt},
                {"type": "image", "mime_type": mime, "data": b64},
            ],
            "response_format": {"type": "image", "mime_type": "image/jpeg"},
        },
        timeout=120,
    )
    if status >= 400:
        if status == 429:
            raise HTTPException(
                status_code=429,
                detail=(
                    "Google AI Studio Free Tier blocks image generation (limit: 0). "
                    "For 24/7 zero-tunnel staging, set FAL_KEY (fal.ai), REPLICATE_API_TOKEN, "
                    "or enable billing on your Gemini key — or use Pair Photo."
                ),
            )
        raise HTTPException(status_code=502, detail=f"Gemini image API error ({status}): {raw[:240]}")
    out = _extract_gemini_image(data)
    if not out:
        raise HTTPException(status_code=502, detail="No furnished image returned by Gemini API.")
    return out[0], out[1], "Google Gemini Nano Banana 2.1"


def _describe_room_with_gemini(api_key: str, img_bytes: bytes, mime: str, room_type: str) -> str:
    """Use free-tier Gemini 3.5 Flash-Lite to capture the real empty room's colors, windows, floor, and lighting."""
    if not api_key:
        return ""
    b64 = base64.b64encode(img_bytes).decode("utf-8")
    prompt = (
        f"Briefly describe this empty {room_type} photograph in ONE concise comma-separated line (max 35 words) "
        "covering ONLY architecture & lighting so a designer can furnish it to match: "
        "wall color, floor material/color, window/door shape & position, outdoor view, ceiling light type, camera angle, lighting mood. "
        "Do NOT mention furniture. No markdown."
    )
    status, data, _ = _http_json(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        method="POST",
        headers={"x-goog-api-key": api_key, "Api-Revision": "2026-05-20"},
        payload={
            "model": "gemini-3.5-flash-lite",
            "input": [
                {"type": "text", "text": prompt},
                {"type": "image", "mime_type": mime, "data": b64},
            ],
        },
        timeout=25,
    )
    if status >= 400:
        return ""
    return _extract_gemini_text(data).strip().replace("\n", " ")[:240]


def _build_multipart_form(
    fields: dict[str, str],
    file_field: str,
    filename: str,
    file_bytes: bytes,
    content_type: str,
) -> tuple[bytes, str]:
    boundary = f"----AAVASABoundary{secrets.token_hex(8)}"
    chunks: list[bytes] = []
    for k, v in fields.items():
        chunks.append(
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="{k}"\r\n\r\n'
                f"{v}\r\n"
            ).encode("utf-8")
        )
    chunks.append(
        (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="{file_field}"; filename="{filename}"\r\n'
            f"Content-Type: {content_type}\r\n\r\n"
        ).encode("utf-8")
        + file_bytes
        + b"\r\n"
    )
    chunks.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def _prepare_cf_flux2_input(img_bytes: bytes) -> tuple[bytes, int, int]:
    """Resize input_image_0 to <= 512px (Cloudflare FLUX.2 requirement) and preserve exact aspect ratio."""
    im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    w, h = im.size
    in_scale = 512 / max(w, h)
    in_w = max(64, int(round(w * in_scale)))
    in_h = max(64, int(round(h * in_scale)))
    resized = im.resize((in_w, in_h), Image.LANCZOS)
    buf = io.BytesIO()
    resized.save(buf, format="PNG")
    out_scale = 1024 / max(w, h)
    out_w = max(512, int(round((w * out_scale) / 16) * 16))
    out_h = max(512, int(round((h * out_scale) / 16) * 16))
    return buf.getvalue(), out_w, out_h


def _generate_via_cloudflare_ai(
    account_id: str,
    api_token: str,
    img_bytes: bytes,
    room_type: str,
    style: str,
    furnish_level: str,
    custom_note: str,
) -> tuple[bytes, str, str]:
    """Permanent 24/7 FREE, no-card Cloudflare Workers AI FLUX.2 EXACT room-preserving image editing."""
    room_desc = ROOM_FURNITURE_HINTS.get(room_type, ROOM_FURNITURE_HINTS["Living Room"])
    style_desc = STYLE_PROMPTS.get(style, STYLE_PROMPTS["Luxury"])
    level_cfg = FURNISH_LEVELS.get(furnish_level, FURNISH_LEVELS["full"])
    note_clean = (custom_note or "").strip()[:180]
    guard = (
        "Do NOT add a sofa, bed, or living-room furniture."
        if room_type in ("Bathroom", "Kitchen", "Car Parking", "Balcony")
        else ""
    )
    prompt = (
        f"Edit image 0 by placing {style} {room_type.lower()} furniture directly onto the EXISTING empty floor surface ONLY: "
        f"{level_cfg['hint']} {room_desc}. Material palette: {style_desc}. "
        f"{('User request: ' + note_clean + '. ') if note_clean else ''}"
        "STRICT ARCHITECTURE LOCK: Do NOT alter, cover, replace, flip, mirror, or remove ANY walls, wall paint, "
        "floor tiles/wood, ceiling, ceiling slats, speakers, ceiling lights, fireplace, TV, columns, doors, windows, "
        "curved glass, or outdoor view. Do NOT add ANY curtains, drapes, blinds, paintings, framed wall art, hanging lamps, "
        f"or new walls. {guard} Keep the entire background 100% pixel-identical to image 0 with natural floor contact shadows. No text, no watermark."
    )[:1800]

    png_bytes, out_w, out_h = _prepare_cf_flux2_input(img_bytes)
    last_err = ""
    for model_id, label, extra in (
        ("@cf/black-forest-labs/flux-2-klein-9b", "Cloudflare FLUX.2 Klein 9B (Exact Room Edit)", {}),
        ("@cf/black-forest-labs/flux-2-dev", "Cloudflare FLUX.2 Dev (Exact Room Edit)", {"steps": "20"}),
    ):
        fields = {"prompt": prompt, "width": str(out_w), "height": str(out_h), **extra}
        body, ctype = _build_multipart_form(fields, "input_image_0", "room.png", png_bytes, "image/png")
        url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{model_id}"
        req = urllib.request.Request(
            url,
            data=body,
            headers={
                "Authorization": f"Bearer {api_token}",
                "Content-Type": ctype,
                "User-Agent": "AAVASA-API/2.2",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                raw = resp.read()
                ctype_r = resp.headers.get("Content-Type") or ""
                if "json" in ctype_r.lower():
                    js = json.loads(raw.decode("utf-8"))
                    img_b64 = (js.get("result") or {}).get("image")
                    if img_b64:
                        return base64.b64decode(img_b64), "image/jpeg", label
                elif raw and len(raw) > 5000 and "image" in ctype_r.lower():
                    return raw, ctype_r, label
        except urllib.error.HTTPError as exc:
            last_err = f"HTTP {exc.code}: {exc.read().decode('utf-8', errors='replace')[:200]}"
            if exc.code == 429:
                raise HTTPException(
                    status_code=429,
                    detail="Daily free Cloudflare AI quota (10,000 Neurons) used up for today. Resets automatically at 5:30 AM IST — zero charges.",
                )
            if exc.code in (401, 403):
                raise HTTPException(status_code=exc.code, detail=f"Cloudflare Workers AI error ({last_err})")
        except Exception as exc:
            last_err = str(exc)

    raise HTTPException(status_code=502, detail=f"Cloudflare FLUX.2 edit failed: {last_err}")


def _generate_via_colab(
    colab_url: str,
    img_bytes: bytes,
    mime: str,
    room_type: str,
    style: str,
    strength: float = 0.78,
) -> tuple[bytes, str, str]:
    tunnel_hdrs = {
        "bypass-tunnel-reminder": "true",
        "X-Pinggy-No-Screen": "true",
        "User-Agent": "AAVASA-API/2.1",
    }
    payload = {
        "image_base64": base64.b64encode(img_bytes).decode("utf-8"),
        "mime_type": mime,
        "room_type": room_type,
        "style": style,
        "steps": 30,
        "strength": max(0.45, min(0.78, float(strength))),
        "target_hd": 1920,
    }
    status, data, raw = _http_json(f"{colab_url}/furnish-start", method="POST", payload=payload, headers=tunnel_hdrs, timeout=45)
    if status == 404:
        s2, d2, r2 = _http_json(f"{colab_url}/furnish", method="POST", payload=payload, headers=tunnel_hdrs, timeout=95)
        if s2 >= 400 or not d2.get("image_base64"):
            raise HTTPException(status_code=502, detail=f"Colab staging unavailable ({s2}): {r2[:180]}")
        return base64.b64decode(d2["image_base64"]), str(d2.get("mime_type") or "image/jpeg"), "Legacy Colab T4 GPU"

    if status >= 400 or not data.get("job_id"):
        if status == 503:
            raise HTTPException(
                status_code=503,
                detail=(
                    "Colab GPU tunnel is currently offline (free tunnels disconnect after a while). "
                    "Re-run the Pinggy cell in Colab and update COLAB_STAGING_URL, or add FAL_KEY for 24/7 generation."
                ),
            )
        raise HTTPException(status_code=502, detail=f"Colab tunnel returned HTTP {status}: {raw[:160]}")

    job_id = data["job_id"]
    deadline = time.time() + 240
    failures = 0
    while time.time() < deadline:
        time.sleep(3)
        ps, pd, _ = _http_json(f"{colab_url}/job/{job_id}", method="GET", headers=tunnel_hdrs, timeout=25)
        if ps >= 400 or not pd:
            failures += 1
            if failures >= 4:
                raise HTTPException(status_code=502, detail=f"Colab tunnel dropped while rendering (HTTP {ps}).")
            continue
        failures = 0
        if pd.get("status") == "done" and (pd.get("result") or {}).get("image_base64"):
            res = pd["result"]
            return base64.b64decode(res["image_base64"]), str(res.get("mime_type") or "image/png"), "Legacy Colab T4 GPU"
        if pd.get("status") == "error":
            raise HTTPException(status_code=500, detail=str(pd.get("error") or "Colab render failed."))
    raise HTTPException(status_code=504, detail="Colab render timed out.")


def register_staging_routes(
    app: Any,
    *,
    get_db: Callable[[], Any],
    get_current_user: Callable[..., Any],
    require_role: Callable[..., Any],
    write_audit: Callable[..., Any],
    now_iso: Callable[[], str],
    upload_dir_getter: Callable[[], Path],
    legacy_json_getter: Callable[[], Path],
) -> None:
    """Attach secure, SQLite-backed AI Virtual Staging endpoints to FastAPI app."""

    def init_staging_table() -> None:
        with get_db() as db:
            db.execute(
                """
                CREATE TABLE IF NOT EXISTS room_stagings (
                    id TEXT PRIMARY KEY,
                    property_id INTEGER NOT NULL,
                    original_url TEXT NOT NULL,
                    room_type TEXT NOT NULL,
                    style TEXT NOT NULL,
                    furnished_url TEXT NOT NULL,
                    status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
                    source TEXT NOT NULL,
                    created_by INTEGER,
                    note TEXT,
                    created_at TEXT NOT NULL
                );
                """
            )
            db.execute("CREATE INDEX IF NOT EXISTS idx_stagings_property ON room_stagings(property_id);")
            db.execute("CREATE INDEX IF NOT EXISTS idx_stagings_status ON room_stagings(status);")
            db.execute(
                """
                CREATE TABLE IF NOT EXISTS room_photo_labels (
                    image_url TEXT PRIMARY KEY,
                    room_type TEXT NOT NULL,
                    set_by INTEGER,
                    updated_at TEXT NOT NULL
                );
                """
            )

            # One-time non-destructive migration from legacy JSON file in the active DB folder
            legacy_json_path = legacy_json_getter()
            count = db.execute("SELECT COUNT(*) FROM room_stagings").fetchone()[0]
            if count == 0 and legacy_json_path.is_file():
                try:
                    legacy_items = json.loads(legacy_json_path.read_text(encoding="utf-8"))
                    if isinstance(legacy_items, list):
                        for item in legacy_items:
                            if not item.get("id") or not item.get("furnished_url"):
                                continue
                            db.execute(
                                """
                                INSERT OR IGNORE INTO room_stagings
                                (id, property_id, original_url, room_type, style, furnished_url, status, source, note, created_at)
                                VALUES (?,?,?,?,?,?,?,?,?,?)
                                """,
                                (
                                    str(item["id"]),
                                    int(item["property_id"]),
                                    str(item["original_url"]),
                                    str(item.get("room_type") or "Living Room"),
                                    str(item.get("style") or "Scandinavian"),
                                    str(item["furnished_url"]),
                                    item["status"] if item.get("status") in ("pending", "approved", "rejected") else "pending",
                                    str(item.get("source") or "ai_gemini"),
                                    str(item.get("note") or ""),
                                    str(item.get("created_at") or now_iso()),
                                ),
                            )
                except Exception:
                    pass

    app.state.init_staging_table = init_staging_table
    init_staging_table()

    def _staged_dir() -> Path:
        d = upload_dir_getter() / "staged"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def _save_staged_file(img_bytes: bytes, mime: str) -> str:
        ext = _ext_from_mime(mime)
        fname = f"{secrets.token_hex(10)}{ext}"
        (_staged_dir() / fname).write_bytes(img_bytes)
        return f"/uploads/staged/{fname}"

    def _row_dict(row: Any) -> dict[str, Any]:
        return dict(row)

    @app.get("/api/staging/status")
    def staging_status(user: dict[str, Any] = Depends(get_current_user)):
        return staging_health_summary()

    @app.get("/api/staging/labels")
    def staging_get_labels(user: dict[str, Any] = Depends(get_current_user)):
        with get_db() as db:
            rows = db.execute("SELECT image_url, room_type FROM room_photo_labels").fetchall()
        return {str(r["image_url"]): str(r["room_type"]) for r in rows}

    @app.post("/api/staging/label")
    def staging_set_label(
        payload: RoomLabelIn,
        user: dict[str, Any] = Depends(require_role("builder", "admin")),
    ):
        if payload.room_type not in ROOM_FURNITURE_HINTS:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid room type. Choose one of: {', '.join(ROOM_FURNITURE_HINTS.keys())}",
            )
        img_url = (payload.image_url or "").strip()
        if not img_url:
            raise HTTPException(status_code=400, detail="image_url is required.")
        with get_db() as db:
            db.execute(
                """
                INSERT INTO room_photo_labels (image_url, room_type, set_by, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(image_url) DO UPDATE SET
                    room_type = excluded.room_type,
                    set_by = excluded.set_by,
                    updated_at = excluded.updated_at
                """,
                (img_url, payload.room_type, user["id"], now_iso()),
            )
        return {"image_url": img_url, "room_type": payload.room_type}

    @app.get("/api/staging/list")
    def staging_list(
        property_id: Optional[int] = Query(default=None),
        include_pending: bool = Query(default=False),
        user: dict[str, Any] = Depends(get_current_user),
    ):
        # Strict RBAC: customers can NEVER inspect pending/rejected staged photos
        allow_pending = include_pending and user["role"] in ("admin", "builder")
        clauses: list[str] = []
        params: list[Any] = []
        if property_id is not None:
            clauses.append("s.property_id = ?")
            params.append(property_id)

        if user["role"] == "customer" or not allow_pending:
            # Customers always see approved photos PLUS their own generated previews
            clauses.append("(s.status = 'approved' OR s.created_by = ?)")
            params.append(user["id"])
        elif user["role"] == "builder":
            clauses.append("(s.status = 'approved' OR p.builder_id = ? OR s.created_by = ?)")
            params.extend([user["id"], user["id"]])

        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with get_db() as db:
            rows = db.execute(
                f"""
                SELECT s.* FROM room_stagings s
                LEFT JOIN properties p ON p.id = s.property_id
                {where}
                ORDER BY s.created_at DESC
                """,
                params,
            ).fetchall()
        return [_row_dict(r) for r in rows]

    @app.post("/api/staging/analyze")
    def staging_analyze(payload: AnalyzeIn, user: dict[str, Any] = Depends(get_current_user)):
        gemini_key = _get_provider_config()["gemini_key"]
        if not gemini_key:
            raise HTTPException(
                status_code=503,
                detail="Room AI detection requires GEMINI_API_KEY in server .env (free from Google AI Studio).",
            )
        img_bytes, mime = _load_image_bytes(payload.image_url, upload_dir_getter)
        b64 = base64.b64encode(img_bytes).decode("utf-8")
        analyze_prompt = "\n".join([
            "You are an expert real-estate architect identifying EMPTY or furnished indoor room photographs.",
            "Inspect architectural and structural clues carefully. NEVER blindly guess Living Room for an empty room!",
            "Room rules:",
            "- Bedroom: compact or enclosed rectangular room, single or double standard window (not huge floor-to-ceiling sliding balcony doors), flush-mount dome light or ceiling fan, carpet/matte tile, wardrobe/closet doors or niche, single hinged bedroom door, bed/bedside wall outlets, or empty room framed like a bedroom.",
            "- Living Room: noticeably wide/open-plan room, large sliding glass balcony doors or expansive panoramic windows, visible kitchen island/pass-through or entry hallway, recessed ceiling downlights across a broad ceiling, or higher TV/media wall outlets.",
            "- Kitchen: cabinets, countertops, sink, backsplash, range hood, stove/hob.",
            "- Bathroom: vanity, sink, mirror, shower/tub, toilet, wet-zone tiles.",
            "- Dining Room: open space adjacent to kitchen with centered pendant/chandelier.",
            "- Balcony: outdoor railing, exterior flooring, open sky/view.",
            "- Study: very small nook/room with narrow window or built-in desk/shelf alcove.",
            "- Car Parking: indoor/covered garage bay, concrete/epoxy parking floor, structural pillars, driveway, shutters, or parking lines.",
            'Reply ONLY with raw JSON (no markdown): {"room_type":"Bedroom|Living Room|Kitchen|Bathroom|Dining Room|Balcony|Study|Car Parking","confidence":0-100,"reason":"one short architectural clue"}',
        ])
        status, data, raw = _http_json(
            "https://generativelanguage.googleapis.com/v1beta/interactions",
            method="POST",
            headers={"x-goog-api-key": gemini_key, "Api-Revision": "2026-05-20"},
            payload={
                "model": "gemini-3.5-flash-lite",
                "input": [
                    {"type": "text", "text": analyze_prompt},
                    {"type": "image", "mime_type": mime, "data": b64},
                ],
            },
            timeout=45,
        )
        if status >= 400:
            raise HTTPException(status_code=502, detail=f"Gemini room detection failed ({status}): {raw[:180]}")

        out_text = _extract_gemini_text(data).strip()
        cleaned = re.sub(r"^```json\s*|\s*```$", "", out_text, flags=re.I).strip()
        parsed_room = out_text
        confidence: Optional[int] = None
        reason = ""
        try:
            obj = json.loads(cleaned)
            parsed_room = str(obj.get("room_type") or "")
            if isinstance(obj.get("confidence"), (int, float)):
                confidence = int(obj["confidence"])
            reason = str(obj.get("reason") or "")
        except Exception:
            pass

        lower_cand = parsed_room.lower()
        match = next((r for r in ROOM_FURNITURE_HINTS if r.lower() in lower_cand), None)
        if not match and re.search(r"\b(master|guest|bed|suite|sleeping)\b", out_text, re.I):
            match = "Bedroom"
        if not match and re.search(r"\b(parking|garage|carport|bay|driveway)\b", out_text, re.I):
            match = "Car Parking"
        if not match:
            return {
                "room_type": None,
                "confidence": None,
                "reason": "Could not determine room type automatically — please select it manually.",
            }
        return {"room_type": match, "confidence": confidence, "reason": reason}

    @app.post("/api/staging/furnish")
    def staging_furnish(payload: FurnishIn, user: dict[str, Any] = Depends(get_current_user)):
        cfg = _get_provider_config()

        with get_db() as db:
            prop = db.execute("SELECT id, builder_id FROM properties WHERE id = ?", (payload.property_id,)).fetchone()
            if not prop:
                raise HTTPException(status_code=404, detail="Property not found.")
            lbl_row = db.execute(
                "SELECT room_type FROM room_photo_labels WHERE image_url = ?",
                (payload.original_url,),
            ).fetchone()

        builder_room = str(lbl_row["room_type"]) if lbl_row else None
        room_type = (
            payload.room_type
            if payload.room_type in ROOM_FURNITURE_HINTS and (not builder_room or payload.room_type != "Living Room" or builder_room == "Living Room")
            else (builder_room or "Living Room")
        )
        style = payload.style if payload.style in STYLE_PROMPTS else "Luxury"
        furnish_level = payload.furnish_level if payload.furnish_level in FURNISH_LEVELS else "full"
        level_cfg = FURNISH_LEVELS[furnish_level]
        custom_note = (payload.custom_note or "").strip()[:200]
        prompt = _build_staging_prompt(room_type, style, furnish_level, custom_note)
        img_bytes, mime = _load_image_bytes(payload.original_url, upload_dir_getter)

        # Automatic 24/7 production priority chain:
        # 1. fal.ai / Replicate (exact img2img, paid optional)
        # 2. Cloudflare Workers AI FLUX.1 Schnell (permanent 24/7 FREE, no card, 10k neurons/day!)
        # 3. Colab T4 HD (exact img2img, only when tunnel is online)
        # 4. Billed Gemini Nano Banana 2.1
        concept_note = ""
        if cfg["fal_key"]:
            out_bytes, out_mime, provider_label = _generate_via_fal(cfg["fal_key"], img_bytes, mime, prompt)
            source = "ai_fal"
        elif cfg["replicate_token"]:
            out_bytes, out_mime, provider_label = _generate_via_replicate(cfg["replicate_token"], img_bytes, mime, prompt)
            source = "ai_replicate"
        elif cfg["cf_account_id"] and cfg["cf_api_token"]:
            out_bytes, out_mime, provider_label = _generate_via_cloudflare_ai(
                cfg["cf_account_id"], cfg["cf_api_token"], img_bytes, room_type, style, furnish_level, custom_note
            )
            source = "ai_cloudflare"
            concept_note = " · Preserves original walls, paint, tiles, ceiling & fixtures"
        elif cfg["colab_url"]:
            out_bytes, out_mime, provider_label = _generate_via_colab(
                cfg["colab_url"], img_bytes, mime, room_type, style, strength=level_cfg["strength"]
            )
            source = "ai_colab"
        elif cfg["gemini_key"]:
            out_bytes, out_mime, provider_label = _generate_via_gemini(cfg["gemini_key"], img_bytes, mime, prompt)
            source = "ai_gemini"
        else:
            raise HTTPException(
                status_code=503,
                detail=(
                    "For permanent 24/7 FREE AI furnishing (no card, no Colab), add CF_ACCOUNT_ID and CF_API_TOKEN "
                    "in backend/.env — or add FAL_KEY for exact wall-preserving staging."
                ),
            )

        furnished_url = _save_staged_file(out_bytes, out_mime)
        rec_status = "approved" if (user["role"] == "admin" and payload.auto_approve) else "pending"
        rec_id = secrets.token_hex(8)
        created_at = now_iso()
        note_text = (
            f"{level_cfg['label']} via {provider_label}{concept_note}"
            + (f" · Wish: {custom_note}" if custom_note else "")
        )

        with get_db() as db:
            db.execute(
                """
                INSERT INTO room_stagings
                (id, property_id, original_url, room_type, style, furnished_url, status, source, created_by, note, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)
                """,
                (rec_id, payload.property_id, payload.original_url, room_type, style, furnished_url, rec_status, source, user["id"], note_text, created_at),
            )
        return {
            "id": rec_id,
            "property_id": payload.property_id,
            "original_url": payload.original_url,
            "room_type": room_type,
            "style": style,
            "furnished_url": furnished_url,
            "status": rec_status,
            "source": source,
            "created_by": user["id"],
            "note": note_text,
            "created_at": created_at,
        }

    @app.post("/api/staging/save-manual")
    def staging_save_manual(
        payload: ManualPairIn,
        user: dict[str, Any] = Depends(require_role("builder", "admin")),
    ):
        with get_db() as db:
            prop = db.execute("SELECT id, builder_id FROM properties WHERE id = ?", (payload.property_id,)).fetchone()
            if not prop:
                raise HTTPException(status_code=404, detail="Property not found.")
            if user["role"] == "builder" and prop["builder_id"] != user["id"]:
                raise HTTPException(status_code=403, detail="You can only attach photos to your own listings.")

        m = re.match(r"^data:(image/(?:jpeg|jpg|png|webp));base64,(.+)$", payload.furnished_data_url or "", re.S | re.I)
        if not m:
            raise HTTPException(status_code=400, detail="Expected a valid JPEG, PNG, or WebP image.")
        raw = base64.b64decode(m.group(2))
        if len(raw) > MAX_MANUAL_BYTES:
            raise HTTPException(status_code=413, detail="Image exceeds 18 MB limit.")

        furnished_url = _save_staged_file(raw, m.group(1))
        room_type = payload.room_type if payload.room_type in ROOM_FURNITURE_HINTS else "Living Room"
        style = payload.style if payload.style in STYLE_PROMPTS else "Scandinavian"
        rec_status = "approved" if (user["role"] == "admin" and payload.auto_approve) else "pending"
        rec_id = secrets.token_hex(8)
        created_at = now_iso()

        with get_db() as db:
            db.execute(
                """
                INSERT INTO room_stagings
                (id, property_id, original_url, room_type, style, furnished_url, status, source, created_by, note, created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)
                """,
                (rec_id, payload.property_id, payload.original_url, room_type, style, furnished_url, rec_status, "manual_upload", user["id"], "Builder/Admin paired photo", created_at),
            )
        return {
            "id": rec_id,
            "property_id": payload.property_id,
            "original_url": payload.original_url,
            "room_type": room_type,
            "style": style,
            "furnished_url": furnished_url,
            "status": rec_status,
            "source": "manual_upload",
            "note": "Builder/Admin paired photo",
            "created_at": created_at,
        }

    @app.post("/api/staging/review")
    def staging_review(
        payload: ReviewStagingIn,
        user: dict[str, Any] = Depends(require_role("admin")),
    ):
        if payload.status not in ("approved", "rejected"):
            raise HTTPException(status_code=400, detail="Status must be 'approved' or 'rejected'.")
        with get_db() as db:
            row = db.execute("SELECT * FROM room_stagings WHERE id = ?", (payload.id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Staging record not found.")
            db.execute("UPDATE room_stagings SET status = ? WHERE id = ?", (payload.status, payload.id))
            write_audit(
                db,
                user,
                f"AI Staging {payload.status.title()}",
                "room_staging",
                payload.id,
                f"Property #{row['property_id']} · {row['room_type']} ({row['style']})",
            )
            updated = db.execute("SELECT * FROM room_stagings WHERE id = ?", (payload.id,)).fetchone()
        return _row_dict(updated)

    @app.delete("/api/staging/item/{staging_id}")
    def staging_delete(
        staging_id: str,
        user: dict[str, Any] = Depends(get_current_user),
    ):
        with get_db() as db:
            row = db.execute(
                """
                SELECT s.*, p.builder_id FROM room_stagings s
                LEFT JOIN properties p ON p.id = s.property_id
                WHERE s.id = ?
                """,
                (staging_id,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Staging record not found.")
            if user["role"] == "customer":
                if row["created_by"] != user["id"] or row["status"] == "approved":
                    raise HTTPException(status_code=403, detail="You can only delete your own preview photos.")
            elif user["role"] == "builder" and row["builder_id"] != user["id"] and row["created_by"] != user["id"]:
                raise HTTPException(status_code=403, detail="You can only delete staging photos from your own listings.")
            db.execute("DELETE FROM room_stagings WHERE id = ?", (staging_id,))
            if user["role"] == "admin":
                write_audit(db, user, "Deleted AI Staging", "room_staging", staging_id, f"Property #{row['property_id']}")

        # Remove disk file cleanly if inside uploads/staged
        furl = str(row["furnished_url"] or "")
        if furl.startswith("/uploads/staged/"):
            fp = (_staged_dir() / Path(furl).name).resolve()
            if str(fp).startswith(str(_staged_dir().resolve())) and fp.is_file():
                try:
                    fp.unlink()
                except Exception:
                    pass
        return {"deleted": True, "id": staging_id}
