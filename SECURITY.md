# Security Policy — CyanCue

## Supported Versions

Security fixes are provided for the latest version of CyanCue published on the Chrome Web Store and tagged in this repository.

## Reporting a Vulnerability (Coordinated Disclosure)

Please **do not** report security vulnerabilities in public GitHub issues, pull requests, or store reviews.

1. Use **GitHub Private Vulnerability Reporting**: `Security` → `Advisories` → `Report a vulnerability` in https://github.com/crispvane-labs/tab-recency-trail.
2. Include the affected CyanCue version, Chrome version and operating system, minimal reproduction steps, and the potential impact.
3. Do not include personal information or real browsing data in your report.

## Response Timelines (EU Cyber Resilience Act Art. 14 Aligned)

- **Acknowledgement:** within 24 hours for actively exploited or critical vulnerabilities, and within 72 hours for other reports.
- **Remediation:** confirmed vulnerabilities are fixed on a priority release track, re-audited for zero regressions and zero PII, and published as an updated Chrome Web Store package with refreshed SBOM metadata (`sbom.cdx.json`).
- **Disclosure:** a GitHub Security Advisory is published once a fix is available to users.

## Scope

In scope: the extension source in this repository (`manifest.json`, `background.js`, `popup.*`, `icons/`) and its build and CI scripts. Out of scope: Chrome itself, websites whose favicons CyanCue displays, and third-party forks.
