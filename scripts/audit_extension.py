#!/usr/bin/env python3
"""CyanCue — Manifest V3, PNG icon dimension/metadata, and DOM-sink compliance audit."""

from __future__ import annotations

import json
import pathlib
import re
import struct
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PNG_SIG = b"\x89PNG\r\n\x1a\n"
FORBIDDEN_PNG_CHUNKS = {b"tEXt", b"iTXt", b"zTXt", b"eXIf", b"tIME"}
REQUIRED_ICON_SIZES = (16, 32, 48, 128)
MAX_DESCRIPTION_LEN = 132

DANGEROUS_PATTERNS = (
    ("Unsafe innerHTML sink", re.compile(r"\." + "inner" + r"HTML\b")),
    ("Unsafe outerHTML sink", re.compile(r"\." + "outer" + r"HTML\b")),
    ("Unsafe insertAdjacentHTML sink", re.compile("insert" + "AdjacentHTML" + r"\s*\(")),
    ("Unsafe document.write sink", re.compile(r"document\." + "write" + r"\s*\(")),
    ("Disallowed eval call", re.compile(r"\beval" + r"\s*\(")),
    ("Disallowed Function constructor", re.compile("new " + "Function" + r"\s*\(")),
    (
        "Disallowed remote script tag",
        re.compile(r"<" + r"script\b[^>]*\bsrc\s*=\s*['\"]https?:", re.IGNORECASE),
    ),
)


def audit_manifest(errors: list[str]) -> None:
    manifest_path = ROOT / "manifest.json"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        errors.append(f"manifest.json parse error: {exc}")
        return

    if manifest.get("manifest_version") != 3:
        errors.append("manifest_version must be 3")
    if "author" in manifest:
        errors.append("manifest.json must omit deprecated 'author' key")
    if manifest.get("incognito") != "split":
        errors.append("manifest.json must declare incognito='split'")

    desc = manifest.get("description", "")
    if not isinstance(desc, str) or not (1 <= len(desc) <= MAX_DESCRIPTION_LEN):
        errors.append(f"manifest.json description length ({len(desc)}) must be 1..{MAX_DESCRIPTION_LEN}")

    bg = manifest.get("background", {})
    if not isinstance(bg, dict) or bg.get("service_worker") != "background.js":
        errors.append("manifest.json background.service_worker must be 'background.js'")

    action = manifest.get("action", {})
    if not isinstance(action, dict) or action.get("default_popup") != "popup.html":
        errors.append("manifest.json action.default_popup must be 'popup.html'")


def audit_png_icons(errors: list[str]) -> None:
    for size in REQUIRED_ICON_SIZES:
        icon_path = ROOT / "icons" / f"icon{size}.png"
        if not icon_path.is_file():
            errors.append(f"Missing icon file: icons/icon{size}.png")
            continue
        data = icon_path.read_bytes()
        if not data.startswith(PNG_SIG):
            errors.append(f"icons/icon{size}.png has invalid PNG signature")
            continue
        pos = 8
        saw_ihdr = False
        while pos + 8 <= len(data):
            length = struct.unpack(">I", data[pos : pos + 4])[0]
            ctype = data[pos + 4 : pos + 8]
            payload_start = pos + 8
            payload_end = payload_start + length
            if payload_end + 4 > len(data):
                errors.append(f"icons/icon{size}.png truncated chunk {ctype!r}")
                break
            if ctype == b"IHDR" and length >= 8:
                w, h = struct.unpack(">II", data[payload_start : payload_start + 8])
                saw_ihdr = True
                if w != size or h != size:
                    errors.append(f"icons/icon{size}.png dimensions {w}x{h} != {size}x{size}")
            if ctype in FORBIDDEN_PNG_CHUNKS:
                errors.append(
                    f"icons/icon{size}.png contains forbidden metadata chunk {ctype.decode('ascii', 'replace')}"
                )
            pos = payload_end + 4
            if ctype == b"IEND":
                break
        if not saw_ihdr:
            errors.append(f"icons/icon{size}.png missing IHDR chunk")


def audit_sources(errors: list[str]) -> None:
    for rel in ("background.js", "popup.js", "popup.html"):
        file_path = ROOT / rel
        if not file_path.is_file():
            errors.append(f"Missing required extension source file: {rel}")
            continue
        text = file_path.read_text(encoding="utf-8")
        for label, pattern in DANGEROUS_PATTERNS:
            if pattern.search(text):
                errors.append(f"{label} matched in {rel}")


def main() -> int:
    errors: list[str] = []
    audit_manifest(errors)
    audit_png_icons(errors)
    audit_sources(errors)

    if errors:
        print("CyanCue audit FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print("CyanCue audit PASSED: MV3 manifest, 4 PNG icons (dimensions & metadata), and JS/HTML sink checks clean.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
