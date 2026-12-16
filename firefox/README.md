# CyanCue for Firefox

**CyanCue** is a lightweight Manifest V3 Firefox extension that highlights your previously accessed tab directly on the tab bar with a dynamic cyan ring and corner dot on its favicon, and lets you jump straight back to it with `Alt+Q` (`Option+Q` on macOS).

## Key Firefox MV3 Features

- **Visual Previous-Tab Indicator:** Marks only the single most recently used (MRU-1) background tab per window with a `#0ea5e9` cyan ring and white-bordered corner dot, then restores the site's original favicon automatically.
- **One-Key Toggle (`Alt+Q` / `Option+Q`):** Immediately switches focus back to your previously accessed tab inside the current window.
- **Independent Normal & Private Browsing Controls:** Toggle **Firefox Browser** and **Private Browsing** independently from the popup (`"incognito": "spanning"` with per-window isolation).
- **One-Click Site Access Prompt:** Because Firefox Manifest V3 treats host permissions as optional by default, the popup provides a one-click **Grant Site Access** button when permissions are not yet enabled.
- **Zero Data Collected:** Declares `"data_collection_permissions": { "required": ["none"] }` in `manifest.json`. No analytics, tracking scripts, ads, or external servers.

## Local Testing in Firefox

1. Open `about:debugging#/runtime/this-firefox` in Mozilla Firefox (`140.0+`).
2. Click **Load Temporary Add-on...** and select `manifest.json` in this folder.
3. Click the **CyanCue** toolbar icon and click **Grant Site Access** if prompted.

## Legal & Trademark Notice

To the maximum extent permitted by applicable law, **CyanCue** is provided on an "AS IS" basis without warranties of any kind. Nothing in this notice excludes, restricts, or modifies any consumer guarantee or statutory right that cannot lawfully be excluded under applicable law, including the Australian Consumer Law.

Mozilla and Firefox are trademarks of the Mozilla Foundation. **CyanCue** is an independent extension and is not affiliated with, sponsored by, or endorsed by Mozilla.

## License

Licensed under the [Apache License, Version 2.0](LICENSE) — Copyright 2026 Crispvane Labs Contributors.

## Official Website & Legal Documentation

- **Official Website:** [https://www.crispvanelabs.com/](https://www.crispvanelabs.com/)
- **Privacy Policy:** [https://www.crispvanelabs.com/cyancue-privacy](https://www.crispvanelabs.com/cyancue-privacy)
