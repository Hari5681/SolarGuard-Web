# SolarGuard Web (Python Flask + Jinja2)

Minimal glassmorphism operations console for **SolarGuard AI**, built as a thin, secure same-origin **Python Flask + Jinja2 + custom CSS + modular vanilla JS** layer over the authoritative [SolarGuard-Backend](https://github.com/Hari5681/SolarGuard-Backend) REST API.

- **Local Desktop workspace:** `C:\Users\hari krishna\OneDrive\Desktop\SolarGuard-Web`
- **Historical prototype preserved:** `prototype/` (untouched)
- **No React / Next.js / Streamlit / fabricated telemetry** — every value displayed comes strictly from SolarGuard-Backend.

## Features
- **Auth & Security:** Opens directly to the eco-green daylight dashboard on localhost (`SOLARGUARD_WEB_DISABLE_LOGIN=1`, token supplied via `SOLARGUARD_BACKEND_TOKEN` env var — never committed). Set `SOLARGUARD_WEB_DISABLE_LOGIN=0` to re-enable named-account login (`/login`) with server-side opaque session storage (raw backend bearer tokens NEVER sent to browser cookies or JS), CSRF protection on all mutations, role-gated `/admin`, strict CSP & security headers.
- **Navigation (9 sections):** Overview, Solar array, AI inspection, Robot & dock (rail-less 3-panel + custom 4-wheel robot + warehouse topology), Work orders, Faults & maintenance, Simulation lab (all 15 scenarios, step/pause/resume/stop/reset, 4-policy benchmarks), Analytics & reports (CSV/PDF downloads), Administration, Settings.
- **Design & Motion:** Dark (`#10191F`/`#1C2A35`/`#F4F6F7`), Light (`#F7F9FA`/`#E8EDF0`/`#14212B`), and System theme modes; `#F47B32` accent, teal healthy, red critical; frosted glass sidebar/topbar/drawers, ambient solar drift, staggered reveals, numeric odometer transitions, SVG line-draw & pulse charts, energy-flow dashes, robot glide driven by observed backend targets, full `prefers-reduced-motion` support + manual toggle.
- **Real-time & PWA:** Authenticated fetch-based SSE (`/web-api/events/stream`) with graceful polling fallback & offline/stale detection; static-shell-only service worker (`sw.js`) that never caches private API responses.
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
