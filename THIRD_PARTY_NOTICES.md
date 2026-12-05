# Third-Party Notices — CyanCue

CyanCue ships with **zero third-party runtime dependencies**. The extension uses only standard browser APIs (`chrome.tabs`, `chrome.scripting`, `chrome.storage`, `chrome.commands`, `fetch`, and HTML5 canvas). No third-party libraries, fonts, images, or remote code are bundled in the extension package.

## Build & CI Tooling (not shipped in the extension package)

| Component | Use | License |
| :--- | :--- | :--- |
| `actions/checkout` (pinned commit SHA) | GitHub Actions checkout in CI | MIT |
| `actions/attest-build-provenance` (pinned commit SHA) | SLSA build provenance attestation in CI | MIT |
| `actions/upload-artifact` (pinned commit SHA) | Upload release zip, checksum, and SBOM as CI artifacts | MIT |
| Python 3 standard library | `scripts/audit_extension.py`, `scripts/generate_sbom.py` | PSF-2.0 |
| Node.js (`node --check`) | JavaScript syntax check in CI | MIT |

## Maintaining This File

When adding any third-party package, SDK, font, or asset:

1. Pin the exact version (lockfile or commit SHA).
2. Confirm its license is compatible with Apache-2.0.
3. Regenerate `sbom.cdx.json` with `python3 scripts/generate_sbom.py` and add the component's notice above before release.
