"""Persistent file storage helper with Supabase Storage and local disk fallback."""

import logging
import os
from pathlib import Path
from typing import Optional

import httpx

from app.core.config import settings

logger = logging.getLogger("acadflow.storage")


def _supabase_enabled() -> bool:
    if os.environ.get("PYTEST_CURRENT_TEST") or os.environ.get("TESTING"):
        return False
    return bool((settings.SUPABASE_URL or "").strip() and (settings.SUPABASE_SERVICE_KEY or "").strip())


def _object_endpoint(object_path: str) -> str:
    base = settings.SUPABASE_URL.rstrip("/")
    bucket = (settings.SUPABASE_STORAGE_BUCKET or "acadflow-uploads").strip()
    clean_path = object_path.lstrip("/")
    return f"{base}/storage/v1/object/{bucket}/{clean_path}"


def _auth_headers(content_type: Optional[str] = None) -> dict[str, str]:
    key = settings.SUPABASE_SERVICE_KEY.strip()
    headers: dict[str, str] = {"apikey": key}
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {key}"
    if content_type:
        headers["Content-Type"] = content_type
    return headers


def save_uploaded_file(
    object_path: str,
    data: bytes,
    local_path: Path,
    content_type: str = "application/octet-stream",
) -> None:
    """Write file to local disk and mirror to Supabase Storage when configured."""
    local_path.parent.mkdir(parents=True, exist_ok=True)
    local_path.write_bytes(data)

    if not _supabase_enabled():
        return

    headers = _auth_headers(content_type)
    headers["x-upsert"] = "true"
    try:
        resp = httpx.post(_object_endpoint(object_path), content=data, headers=headers, timeout=15.0)
        if resp.status_code >= 400:
            logger.warning("Supabase Storage upload failed (%s): %s", resp.status_code, resp.text[:200])
    except Exception as exc:
        logger.warning("Supabase Storage upload error for %s: %s", object_path, exc)


def load_uploaded_file(object_path: str, local_path: Path) -> Optional[bytes]:
    """Read file from local disk, falling back to Supabase Storage when configured."""
    if local_path.is_file():
        return local_path.read_bytes()

    if not _supabase_enabled():
        return None

    try:
        resp = httpx.get(_object_endpoint(object_path), headers=_auth_headers(), timeout=15.0)
        if resp.status_code == 200:
            local_path.parent.mkdir(parents=True, exist_ok=True)
            local_path.write_bytes(resp.content)
            return resp.content
    except Exception as exc:
        logger.warning("Supabase Storage download error for %s: %s", object_path, exc)
    return None
