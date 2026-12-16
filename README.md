# CyanCue

**CyanCue** is a lightweight Manifest V3 browser extension that highlights your previously accessed tab in the tab bar with a dynamic cyan ring and corner dot on its favicon, and lets you jump straight back to it with `Alt+Q` (`Option+Q` on macOS).

## Features

- **Visual Previous-Tab Indicator:** Marks only the single most recently used (MRU-1) background tab per window with a high-contrast `#0ea5e9` cyan ring and white-bordered corner dot, then restores the original favicon automatically when you switch back or open another tab.
- **One-Key Toggle (`Alt+Q` / `Option+Q`):** Immediately switches focus to your previously accessed tab within the current window.
- **Independent Normal & Incognito Controls:** Toggle **Chrome Browser** and **Incognito Mode** independently from the popup (`Active`, `Paused`, or `Blocked by Chrome` when Chrome's *Allow in Incognito* toggle has not been enabled yet).

## Privacy & Security Architecture

- **Zero Telemetry & Zero External Servers:** No analytics, tracking scripts, ads, or remote code are included or loaded.
- **Local-Only Storage:**
  - `chrome.storage.local` stores only two boolean preferences (`enabledNormal` and `enabledIncognito`).
  - `chrome.storage.session` stores ephemeral per-window numeric `tabId` history in browser RAM only (cleared automatically on browser exit or when deactivated).
- **Split Incognito Isolation:** Runs with `"incognito": "split"`, isolating Incognito service workers and session tab order from regular browser windows.
- **Hardened Favicon Rendering:** Fetches favicons in the service worker using `credentials: "omit"`, `referrerPolicy: "no-referrer"`, a 3-second timeout, SSRF/private-network and mixed-content blocking, strict image MIME validation, and a 256 KB byte limit before rendering locally on an HTML5 `<canvas>`.

## Local Installation (Unpacked)

1. Open `chrome://extensions/` in Google Chrome.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this directory.

## Legal & Trademark Notice

To the maximum extent permitted by applicable law, **CyanCue** is provided on an "AS IS" basis without warranties of any kind. Nothing in this notice excludes, restricts, or modifies any consumer guarantee or statutory right that cannot lawfully be excluded under applicable law, including the Australian Consumer Law.

Google Chrome is a trademark of Google LLC. **CyanCue** is an independent extension and is not affiliated with or endorsed by Google.

## Project Policies

- [PRIVACY.md](PRIVACY.md) — Zero-PII privacy policy, including Australian APP 1.7–1.9 automated decision-making disclosure.
- [SECURITY.md](SECURITY.md) — Private vulnerability reporting and EU CRA-aligned response timelines.
- [TRADEMARK_NOTICE.md](TRADEMARK_NOTICE.md) — The CyanCue name, icons, and store assets are not licensed for redistribution of forks.
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [sbom.cdx.json](sbom.cdx.json) — Zero runtime dependencies; CycloneDX 1.5 SBOM of shipped files (regenerate with `python3 scripts/generate_sbom.py`).

## License

Licensed under the [Apache License, Version 2.0](LICENSE) — Copyright 2026 Crispvane Labs Contributors. The license covers source code only; see [TRADEMARK_NOTICE.md](TRADEMARK_NOTICE.md) for brand assets.

## Official Website & Legal Documentation

- **Official Website:** [https://www.crispvanelabs.com/](https://www.crispvanelabs.com/)
- **Privacy Policy:** [https://www.crispvanelabs.com/cyancue-privacy](https://www.crispvanelabs.com/cyancue-privacy)
