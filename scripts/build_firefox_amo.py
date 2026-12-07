#!/usr/bin/env python3
"""Deterministic Firefox AMO (.zip) packager and static compliance check for CyanCue."""

from __future__ import annotations

import json
import pathlib
import re
import struct
import sys
import zipfile

REPO = pathlib.Path(__file__).resolve().parent.parent
ROOT = REPO / "firefox"
RELEASES_DIR = REPO / "dist"
DETERMINISTIC_ZIP_TIME = (2026, 12, 8, 0, 0, 0)
FORBIDDEN_PNG_CHUNKS = {b"tEXt", b"iTXt", b"zTXt", b"eXIf", b"tIME"}
MAX_JS_BYTES = 5 * 1024 * 1024  # AMO 5 MB per JS file limit

SHIPPED_FILES = (
    "manifest.json",
    "background.js",
    "popup.html",
    "popup.css",
    "popup.js",
    "LICENSE",
    "icons/icon16.png",
    "icons/icon32.png",
    "icons/icon48.png",
    "icons/icon128.png",
)

DANGEROUS_PATTERNS = (
    ("innerHTML sink", re.compile(r"\.innerHTML\b")),
    ("outerHTML sink", re.compile(r"\.outerHTML\b")),
    ("insertAdjacentHTML sink", re.compile(r"insertAdjacentHTML\s*\(")),
    ("document.write sink", re.compile(r"document\.write\s*\(")),
    ("eval call", re.compile(r"\beval\s*\(")),
    ("Function constructor", re.compile(r"new\s+Function\s*\(")),
    ("remote script", re.compile(r"<script\b[^>]*\bsrc\s*=\s*['\"]https?:", re.I)),
)


def resolve_shipped_path(rel: str) -> pathlib.Path:
    if rel == "LICENSE":
        return REPO / "LICENSE"
    return ROOT / rel


def validate() -> str:
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("manifest_version") != 3:
        raise ValueError("manifest_version must be 3")
    gecko = manifest.get("browser_specific_settings", {}).get("gecko", {})
    if not gecko.get("id"):
        raise ValueError("browser_specific_settings.gecko.id is required for AMO")
    if gecko.get("data_collection_permissions", {}).get("required") != ["none"]:
        raise ValueError("data_collection_permissions.required must be ['none']")
    if manifest.get("incognito") != "spanning":
        raise ValueError("Firefox manifest must use incognito='spanning'")

    for rel in SHIPPED_FILES:
        p = resolve_shipped_path(rel)
        if not p.is_file():
            raise FileNotFoundError(f"Missing shipped file: {rel}")
        if rel.endswith(".js") and p.stat().st_size >= MAX_JS_BYTES:
            raise ValueError(f"{rel} exceeds AMO 5 MB JS limit")
        if rel.endswith((".js", ".html")):
            txt = p.read_text(encoding="utf-8")
            for label, pat in DANGEROUS_PATTERNS:
                if pat.search(txt):
                    raise ValueError(f"Disallowed {label} in {rel}")
        if rel.endswith(".png"):
            data = p.read_bytes()
            pos = 8
            while pos + 8 <= len(data):
                length = struct.unpack(">I", data[pos : pos + 4])[0]
                ctype = data[pos + 4 : pos + 8]
                if ctype in FORBIDDEN_PNG_CHUNKS:
                    raise ValueError(f"Forbidden PNG chunk {ctype!r} in {rel}")
                pos += 12 + length
                if ctype == b"IEND":
                    break

    return str(manifest["version"])


def main() -> int:
    version = validate()
    RELEASES_DIR.mkdir(parents=True, exist_ok=True)
    out_zip = RELEASES_DIR / f"cyancue-firefox-{version}.zip"
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel in SHIPPED_FILES:
            info = zipfile.ZipInfo(rel, date_time=DETERMINISTIC_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, resolve_shipped_path(rel).read_bytes())
    print(f"Built {out_zip} ({out_zip.stat().st_size} bytes, {len(SHIPPED_FILES)} files) — AMO static checks PASSED.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
