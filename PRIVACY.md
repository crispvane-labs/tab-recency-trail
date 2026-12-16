# Privacy Policy — CyanCue

**Effective Date:** 2026-12-05
**Publisher:** Crispvane Labs Contributors

## 1. Zero-PII Local-First Architecture

CyanCue runs entirely inside your browser. It does not collect, store, sell, or send any personal information, browsing history, URLs, tab titles, page content, analytics, advertising identifiers, or telemetry to the publisher or to anyone else. CyanCue has no external servers.

## 2. Data Stored Locally on Your Device

- **Activation preferences (`chrome.storage.local`):** two on/off settings only (`enabledNormal` and `enabledIncognito`), so your choices persist after a browser restart.
- **Temporary tab order (`chrome.storage.session`):** up to 5 numeric browser tab IDs per window, held in browser session memory only. This data is isolated between regular and Incognito windows (`"incognito": "split"`) and is cleared when you close the browser or pause CyanCue.

You can delete all of this data at any time by uninstalling CyanCue.

## 3. Favicon Processing

To draw the cyan indicator, the extension's background worker fetches the previous tab's site icon with `credentials: "omit"` and `referrerPolicy: "no-referrer"` (no cookies or referrer headers are sent). It accepts only image responses under 256 KB, blocks private-network and mixed-content addresses, and draws the indicator locally on an HTML5 canvas.

## 4. Automated Decision-Making & AI Transparency

- **Australian Privacy Act 1988 (APP 1.7–1.9):** CyanCue does **not** use personal information in any computer program to make, or substantially assist in making, decisions that could significantly affect an individual's rights or interests. The only automated logic decides which tab ID was viewed before the current tab, using numeric tab IDs held locally.
- **EU AI Act Article 50:** CyanCue contains no AI system and generates no synthetic content.

## 5. Chrome Web Store Limited Use

CyanCue complies with the Chrome Web Store User Data Policy, including the Limited Use requirements. Permissions (`tabs`, `scripting`, `storage`, and `http`/`https` host access) are used only to deliver CyanCue's single purpose, never for tracking, profiling, or advertising.

## 6. Your Rights & Statutory Consumer Guarantees

- **GDPR / UK GDPR / CCPA-CPRA / Australian Privacy Principles:** CyanCue keeps no personal data on any external server, so there is no remote profile to access, correct, sell, or erase.
- **Australian Consumer Law:** Nothing in this policy excludes, restricts, or modifies any consumer guarantee or statutory right that cannot lawfully be excluded under applicable law.

## 7. Contact & Updates

For privacy questions, open an issue in this repository (do not post personal information), or use the support channel on the official Chrome Web Store listing. Security issues should be reported privately as described in [SECURITY.md](SECURITY.md). Material changes will be published here with an updated Effective Date.

## Official Website & Legal Documentation

- **Official Website:** [https://www.crispvanelabs.com/](https://www.crispvanelabs.com/)
- **Privacy Policy:** [https://www.crispvanelabs.com/cyancue-privacy](https://www.crispvanelabs.com/cyancue-privacy)
