#!/usr/bin/env python3
"""CyanCue: generate a deterministic CycloneDX 1.5 SBOM (sbom.cdx.json) for the shipped extension files.

Uses the Python 3 standard library only and contains no PII. Pass --check to verify that the
committed SBOM is up to date (non-zero exit if it is stale).
"""

from __future__ import annotations

import hashlib
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SBOM_PATH = ROOT / "sbom.cdx.json"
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


def sha256(path: pathlib.Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build_sbom() -> dict:
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = str(manifest.get("version", "0.0.0"))
    name = str(manifest.get("name", "CyanCue"))

    files = []
    for rel in SHIPPED_FILES:
        path = ROOT / rel
        if not path.is_file():
            raise FileNotFoundError(f"Missing shipped file: {rel}")
        files.append(
            {
                "type": "file",
                "bom-ref": f"file:{rel}",
                "name": rel,
                "hashes": [{"alg": "SHA-256", "content": sha256(path)}],
            }
        )

    return {
        "bomFormat": "CycloneDX",
        "specVersion": "1.5",
        "serialNumber": "urn:uuid:" + _stable_uuid(name, version, files),
        "version": 1,
        "metadata": {
            "component": {
                "type": "application",
                "bom-ref": f"pkg:generic/cyancue@{version}",
                "name": name,
                "version": version,
                "description": manifest.get("description", ""),
                "licenses": [{"license": {"id": "Apache-2.0"}}],
                "supplier": {"name": "Crispvane Labs Contributors"},
                "externalReferences": [
                    {"type": "vcs", "url": "https://github.com/crispvane-labs/tab-recency-trail"}
                ],
            }
        },
        "components": files,
        "dependencies": [
            {"ref": f"pkg:generic/cyancue@{version}", "dependsOn": []}
        ],
    }


def _stable_uuid(name: str, version: str, files: list[dict]) -> str:
    digest = hashlib.sha256(
        (name + version + "".join(f["hashes"][0]["content"] for f in files)).encode("utf-8")
    ).hexdigest()
    return f"{digest[0:8]}-{digest[8:12]}-5{digest[13:16]}-a{digest[17:20]}-{digest[20:32]}"


def main() -> int:
    rendered = json.dumps(build_sbom(), indent=2) + "\n"
    if "--check" in sys.argv[1:]:
        current = SBOM_PATH.read_text(encoding="utf-8") if SBOM_PATH.is_file() else ""
        if current != rendered:
            print("sbom.cdx.json is stale. Run: python3 scripts/generate_sbom.py", file=sys.stderr)
            return 1
        print("sbom.cdx.json is up to date.")
        return 0
    SBOM_PATH.write_text(rendered, encoding="utf-8")
    print(f"Wrote {SBOM_PATH.name} ({len(SHIPPED_FILES)} shipped files).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
