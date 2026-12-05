#!/usr/bin/env python3
"""Dual-target Chrome Web Store builder for CyanCue.

Keeps the Git-tracked source tree 100% Zero-PII while building an untracked store
staging directory (dist/store/) and Chrome Web Store upload archive (dist/cyancue-<ver>.zip)
with store-only publisher attribution injected from CLI flags or gitignored
store-attribution.local.json.
"""

from __future__ import annotations

import argparse
import html
import json
import pathlib
import shutil
import tempfile
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / "dist"
ATTR_FILE = ROOT / "store-attribution.local.json"
DETERMINISTIC_ZIP_TIME = (2026, 12, 5, 0, 0, 0)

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


def resolve_attribution(name: str | None, email: str | None) -> tuple[str | None, str | None]:
    if name and email:
        return name.strip(), email.strip()
    if ATTR_FILE.is_file():
        data = json.loads(ATTR_FILE.read_text(encoding="utf-8"))
        file_name = str(data.get("publisherName", "")).strip()
        file_email = str(data.get("publisherEmail", "")).strip()
        if file_name and file_email:
            return file_name, file_email
    return None, None


def inject_attribution(stage: pathlib.Path, name: str, email: str) -> None:
    safe_name = html.escape(name)
    safe_email = html.escape(email)
    header_js = f"// Developer: {name} <{email}>\n"
    header_css = f"/* Developer: {name} <{email}> */\n"

    for js_file in ("background.js", "popup.js"):
        p = stage / js_file
        p.write_text(header_js + p.read_text(encoding="utf-8"), encoding="utf-8")

    css_path = stage / "popup.css"
    css_path.write_text(header_css + css_path.read_text(encoding="utf-8"), encoding="utf-8")

    lic_path = stage / "LICENSE"
    lic_text = lic_path.read_text(encoding="utf-8")
    lic_path.write_text(
        lic_text.replace("Copyright 2026 Crispvane Labs Contributors", f"Copyright 2026 {name}"),
        encoding="utf-8",
    )

    footer_html = (
        f'<footer class="dev-footer">'
        f"<span>Developer: {safe_name}</span>"
        f'<a href="mailto:{safe_email}">{safe_email}</a>'
        f"</footer>"
    )
    popup_path = stage / "popup.html"
    popup_text = popup_path.read_text(encoding="utf-8")
    if "<!-- STORE_FOOTER -->" in popup_text:
        popup_text = popup_text.replace("<!-- STORE_FOOTER -->", footer_html)
    else:
        popup_text = popup_text.replace("</main>", f"  {footer_html}\n  </main>")
    popup_path.write_text(popup_text, encoding="utf-8")


def build_zip(stage: pathlib.Path, out_zip: pathlib.Path) -> None:
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel in SHIPPED_FILES:
            src = stage / rel
            info = zipfile.ZipInfo(rel, date_time=DETERMINISTIC_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, src.read_bytes())


def main() -> int:
    parser = argparse.ArgumentParser(description="Build untracked Chrome Web Store package for CyanCue.")
    parser.add_argument("--publisher-name", help="Store publisher name (overrides store-attribution.local.json)")
    parser.add_argument("--publisher-email", help="Store publisher email (overrides store-attribution.local.json)")
    args = parser.parse_args()

    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = str(manifest.get("version", "0.0.0"))

    DIST_DIR.mkdir(parents=True, exist_ok=True)
    legacy_stage = DIST_DIR / "store"
    if legacy_stage.exists():
        shutil.rmtree(legacy_stage)

    with tempfile.TemporaryDirectory() as tmp_dir:
        stage = pathlib.Path(tmp_dir)
        for rel in SHIPPED_FILES:
            src = ROOT / rel
            dst = stage / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)

        name, email = resolve_attribution(args.publisher_name, args.publisher_email)
        if name and email:
            inject_attribution(stage, name, email)
            mode = "store-attributed"
        else:
            mode = "zero-pii-only"

        out_zip = DIST_DIR / f"cyancue-{version}.zip"
        build_zip(stage, out_zip)
        print(f"Built {out_zip.relative_to(ROOT)} ({mode}, {out_zip.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
