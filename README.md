# SolarGuard Web (Python Flask + Jinja2)

Minimal glassmorphism operations console for **SolarGuard AI**, built as a thin, secure same-origin **Python Flask + Jinja2 + custom CSS + modular vanilla JS** layer over the authoritative [SolarGuard-Backend](https://github.com/Hari5681/SolarGuard-Backend) REST API.

- **Local Desktop workspace:** `C:\Users\hari krishna\OneDrive\Desktop\SolarGuard-Web`
- **Historical prototype preserved:** `prototype/` (untouched)
- **No React / Next.js / Streamlit / fabricated telemetry** — every value displayed comes strictly from SolarGuard-Backend.

## Features
- **Direct Access & Security:** Opens directly to the Pixel/Android-inspired **Blue / White / Graphite / Teal** dashboard on localhost (`SOLARGUARD_WEB_DISABLE_LOGIN=1`, token supplied via `SOLARGUARD_BACKEND_TOKEN` env var — never committed). Set `SOLARGUARD_WEB_DISABLE_LOGIN=0` to re-enable named-account login (`/login`) with server-side opaque session storage, CSRF protection, RBAC, strict CSP & security headers.
- **7 Primary Navigation Items:** `Overview`, `Solar Panels`, `AI Vision & Faults` (inspection, evidence, confusion matrix, faults, maintenance, CPU CV/MobileNetV3-Small pipeline status), `Robot & Warehouse` (rail-less 2D site topology, warehouse LED/buzzer/OLED preview, missions, history, `403` command block), `Analytics` (energy summary, panel contribution donut, irradiance-vs-power scatter plot, before/after cleaning grouped bars, policy comparison bars, predictive OLS trends, collapsible engineering research guide, CSV/PDF exports), `Simulation Lab` (interactive physics sliders, power & battery timelines, deterministic scenarios & 4-policy benchmarks), `Settings` (data source, themes, connectivity, optional MQTT status, configurable thresholds, users, devices, retention, backup & security audit). Legacy routes redirect cleanly.
- **Open-Source Licenses:** See [docs/OPEN_SOURCE_LICENSES.md](docs/OPEN_SOURCE_LICENSES.md). Dependency-free offline SVG charts (`app/static/js/charts.js`) preserve strict CSP (`script-src 'self'`).
- **Performance & Real-time:** Zero external font fetches, zero floating blur orbs, diff-only overview DOM updates, authenticated SSE (`/web-api/events/stream`) with polling fallback, Light/Dark/System themes, reduced motion toggle, and static-shell-only PWA (`sw.js`).
- **Safety:** `POST /web-api/command` forwards to backend and surfaces `403 HARDWARE_ACTUATION_DISABLED`.

## Setup & Local Startup (Windows PowerShell)
1. Start `SolarGuard-Backend` on `http://127.0.0.1:8765`.
2. Run `SETUP_WINDOWS.bat` (creates `.venv` and installs `requirements.txt`).
3. Run `START_WINDOWS.bat` and open **http://127.0.0.1:5000**.

## Tests
```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```
- `tests/test_web_app.py` — Flask auth, CSRF, RBAC, headers, PWA static-only check.
- `tests/test_integration_live.py` — End-to-end against an isolated live `SolarGuard-Backend` subprocess (simulation, origin separation, maintenance tickets, CSV/PDF, `403 HARDWARE_ACTUATION_DISABLED`, viewer role restrictions, logout).

## Known Limitations
- Backend ships with `NO_TRAINED_VISION_MODEL_INSTALLED` (AI inspection faithfully abstains).
- Evidence image uploads return `503 IMAGE_DECODER_UNAVAILABLE` if Pillow/OpenCV is not installed in the backend environment.
- Localhost-only prototype; TLS reverse proxy required before LAN/mobile exposure.
- Never commit `.env`, passwords, tokens, databases, or private images.

## Local design preview

Keep SolarGuard-Web and SolarGuard-Backend as sibling checkouts. With the web dependencies installed, run `.venv\Scripts\python.exe preview.py` in SolarGuard-Web. Open http://127.0.0.1:5001. This loopback-only, direct-access preview uses an isolated temporary database and starts a gradual dust simulation with seed 11. Closing the preview discards its data. Use run.py for a configured backend.

The overview shows sample windows, the selected source and last receipt time. Robot targets never establish location. The dock marker requires current contact and a docked state. Recorded robot activity and verified job results are separate. Manual image review requires an explicit observation and image quality.

## Dashboard verification

See the [42 screenshot gallery and regression results](docs/dashboard-review.md) for both themes, responsive layouts, performance measurements and limitations.

## v0.8.3 Live Stabilization Gallery

- 28 fresh Chrome headless screenshots (`1440×900` desktop & `390×844` mobile, light & dark modes across all 7 pages, `OVERFLOWS=0`): `docs/screenshots-v083/`.
- Compact topbar provenance selector (`Simulation` / `Device` / `Replay`), one-click continuous closed-loop demo (`Start demo` / `Stop demo` on Overview and Simulation Lab), live SSE updates verified without full-page reloads.

## v0.8.4 Experiment & Analytics Laboratory

- 28 fresh desktop (`1440×900`) & mobile (`390×844`) Light & Dark PNG screenshots (`OVERFLOWS=0`, full-height Analytics shots with live verified cleaning pairs & policy comparisons): `docs/screenshots-v084/`.
- Dedicated `Monitoring & Thresholds` tab in Settings; compact topbar `· stale` / `· offline` micro-indicator inside provenance pill; AI Laboratory workflow strip + `SIM-FIXTURE-NO-MODEL` distinction banner; `Sensor fault` dropdown & `Pause/Resume` controls in Simulation Lab; full Analytics lab KPIs, energy/fault donuts, power-loss recovery curve, paired before/after cleaning bars, and policy comparisons.
