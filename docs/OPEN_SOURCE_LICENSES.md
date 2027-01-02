# Open-Source Licenses & Attribution — SolarGuard-Web v0.8

SolarGuard-Web uses a minimal, dependency-free frontend (HTML/CSS/vanilla JS/SVG) served by Flask + Jinja2 so that the console works completely offline under a strict Content Security Policy (`script-src 'self'`).

## Installed Runtime Dependencies (`requirements.txt`)
- **Flask** (`3.1.3`) — BSD-3-Clause
- **Jinja2** (`3.1.6`) — BSD-3-Clause
- **Werkzeug** (`3.1.9`) — BSD-3-Clause
- **httpx** (`0.29.0`) — BSD-3-Clause
- **certifi** (`2026.11.20`) — MPL-2.0

## Evaluated Frontend Chart Libraries (Not Vendored)
- **Chart.js** (`4.6.3`/`4.6.4`, MIT) — Evaluated; not vendored to avoid external CDN/supply-chain weight. Custom SVG charts in `app/static/js/charts.js` render line, donut, grouped bar, horizontal bar, scatter plot, and confusion matrix views cleanly offline.
- **uPlot** (`1.6.32`, MIT) — Evaluated and deferred unless >100k-point high-frequency zoom plots are needed.

Backend optional AI/ML/physics/MQTT evaluations are documented in `SolarGuard-Backend/docs/OPEN_SOURCE_EVALUATION.md`.
