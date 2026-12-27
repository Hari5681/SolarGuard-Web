# SolarGuard Web (Python Flask + Jinja2)

Minimal glassmorphism operations console for **SolarGuard AI**, built as a thin, secure same-origin **Python Flask + Jinja2 + custom CSS + modular vanilla JS** layer over the authoritative [SolarGuard-Backend](https://github.com/Hari5681/SolarGuard-Backend) REST API.

- **Local Desktop workspace:** `C:\Users\hari krishna\OneDrive\Desktop\SolarGuard-Web`
- **Historical prototype preserved:** `prototype/` (untouched)
- **No React / Next.js / Streamlit / fabricated telemetry** — every value displayed comes strictly from SolarGuard-Backend.

## Features
- **Direct Access & Security:** Opens directly to the Pixel/Android-inspired **Blue / White / Graphite / Teal** dashboard on localhost (`SOLARGUARD_WEB_DISABLE_LOGIN=1`, token supplied via `SOLARGUARD_BACKEND_TOKEN` env var — never committed). Set `SOLARGUARD_WEB_DISABLE_LOGIN=0` to re-enable named-account login (`/login`) with server-side opaque session storage, CSRF protection, RBAC, strict CSP & security headers.
- **7 Primary Navigation Items:** `Overview`, `Solar Panels`, `AI & Faults` (inspection, evidence, faults, maintenance, CPU CV/MobileNetV3-Small pipeline status), `Robot & Cleaning` (rail-less 2D site topology, missions, history, `403` command block), `Analytics & Reports` (energy summary, predictive OLS degradation & cleaning worthwhileness, CSV/PDF exports), `Simulation` (deterministic scenarios & 4-policy benchmarks), `Settings` (themes, connectivity, users, devices, retention, backup & security audit). Legacy routes redirect cleanly.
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

## Local verification

- Six unittest cases passed against the sibling backend, including named login, roles, CSRF, CSV/PDF output, simulation isolation and blocked actuation.
- Chrome screenshots covered all seven routes in light and dark at 1440 px and light at 390 px. No document-level horizontal overflow was measured. Tables scroll within their containers.
- The full 21-view pass returned navigation loadEventEnd values from 98 to 282 ms. One authenticated status request took 903 ms. Navigation timings exclude later telemetry rendering. These are local observations, not performance guarantees.
- Checked metric and sample selection, P02 navigation and switching to the empty device source. On a fresh step-by-step run the API returned running, paused, running, stopped and reset in response to step, pause, resume, stop and reset. Resume changes the run state. Use Step to advance the backend clock.
- No physical hardware, trained-model inference, end-to-end image review, backup restoration or manual cleaning dispatch was tested. The sample run recorded robot activity without paired workflow job readings. The comparison stays hidden in this case.
