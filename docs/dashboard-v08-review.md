# SolarGuard Web v0.8 (Tactile Bento Glass · Solar Amber & Deep Slate) — Review & Verification

Visual overhaul adopting a **Tactile Bento Glass** aesthetic (detached floating frosted-glass
sidebar and pill topbar, warm alabaster light canvas & obsidian-slate dark canvas with subtle
radial atmospheric washes, specular top rims, rounded bento tiles, **Solar Amber** primary accent
with `#0F172A` high-contrast active text, **Eco Teal** healthy/expected baseline, and **Deep Slate**
tertiary series). Removed the external Google Fonts request in `login.html` for faster offline load.

Captured with headless **Google Chrome (`chrome.exe`) via CDP** against an isolated ephemeral
`SolarGuard-Backend` (schema v8, OpenAPI `0.8.1`, 71 paths) subprocess seeded with one `recovery`
closed-loop synthetic simulation run, one paired synthetic benchmark (`healthy`, `long_gradual_dust`),
and live steps emitted via the Interactive Physics Simulation Lab (`data_origin='simulated'`).
**All telemetry shown in screenshots is synthetic (`Simulation`) — not real hardware data.**

## Navigation & Layout (6 Primary Items)
1. `Overview` (`/`) — KPI row, clickable P01–P03 cards, 1-second-bucketed Actual vs Expected chart (`12`/`30`/`60`/`120` samples), compact Robot & Dock summary (`online`/`stale`/`offline` pill), **Panel contribution** & **Health & fault mix** SVG donuts, Inspection & Maintenance cards.
2. `Solar Panels` (`/panels`) — Channel diagnostics with **radial SVG performance gauge**, selectable metric (`Power`, `Energy`, `Voltage`, `Current`, `Temperature`) and period window (`20`/`60`/`120`/`240`), interactive UTC crosshair chart, history table.
3. `AI & Faults` (`/ai-faults`) — Compact status strip, USB camera ROI capture, human evidence review, explainable fusion checklists, **fault table filters** (severity / state / panel), lazy-loaded `Models & Pipeline` tab with on-demand **CPU timing probe** (`GET /web-api/ai/benchmark-cpu`, timing only — not accuracy).
4. `Robot & Warehouse` (`/robot-warehouse`) — Phase 02 `SG-ROBOT` live telemetry (`online`/`stale`/`offline`, last update, ultrasonic distance cm, MPU6050 roll/pitch deg, obstacle/tilt warnings, sensor faults, `Unavailable` for `null`), **Battery SOC trend chart**, **timestamped mission timeline**, dock & charging, warehouse LED/buzzer/OLED preview, disabled `Move`/`Cleaning`/`Charging` controls.
5. `Analytics` (`/analytics`) — Energy summary by period, **Panel contribution** & **Fault distribution** donuts, OLS trends & cleaning priority, **Before / After grouped bar chart** + table, lazy-loaded synthetic policy benchmarks, collapsible **Research Guide** (methodology, equations, SVG system architecture diagram, fault/cleaning verification gate, recorded synthetic benchmark outcomes).
6. `Settings` (`/settings`) — 5 URL-synced tabs: `Preferences`, `Simulation` (**Interactive Physics Simulation Lab** with sliders for sunlight, ambient temp, dust %, shading %, robot battery, target panel, fault injection, speed `1×–5×`, obstacle/offline toggles, step/auto-stream/pause/reset, snapshot comparison, and live power/battery sparklines + batch runner), `Thresholds`, `Users & Devices`, `Audit & Storage`.

Legacy routes (`/array`, `/ai-inspection`, `/faults`, `/robot-cleaning`, `/robot-dock`, `/work-orders`, `/simulation`, `/admin`) redirect cleanly with HTTP `302`.

## Measured Performance (Windows Loopback, 2 Real Verification Runs)
| Metric | Measured Value (Range across 2 runs) |
|---|---|
| Backend `GET /api/v1/status?origin=simulated` p50 / p95 | `1.22–3.58 ms` / `2.37–4.62 ms` (prior baseline: `2.98` / `5.40 ms`) |
| Web pooled proxy `GET /web-api/status?origin=simulated` p50 / p95 | `16.28–30.61 ms` / `26.73–34.92 ms` |
| SQLite covering index (`idx_events_origin_type_node_id`) | Present — `SEARCH events USING INDEX idx_events_origin_type_node_id (origin=? AND message_type=? AND node_id=?)` |
| Verified JSON artifact cache (cold / warm avg of 50) | `1.68–1.97 ms` / `0.49–1.00 ms` |
| OpenCV 640×480 CPU probe (10 synthetic runs; **not accuracy**) | 9-feat `4.27–10.77 ms` p50 · 14-feat `7.89–19.57 ms` p50 · centroid lookup `0.03–0.07 ms` p50 |
| Backend process tree RSS memory | `28.8–28.9 MB` |
| Web process tree RSS memory | `45.4 MB` |
| Desktop Light `loadEventEnd` — Overview / Solar Panels | `65 ms` / `55 ms` |
| Desktop Light `loadEventEnd` — AI & Faults / Robot & Warehouse | `81 ms` / `72 ms` |
| Desktop Light `loadEventEnd` — Analytics / Settings (Prefs / Sim / Thr) | `49 ms` / `126 ms` / `66 ms` / `50 ms` |
| All 29 captures (desktop & mobile, light & dark) `loadEventEnd` | `35–126 ms` |

## Automated Browser Checks (29 Captures)
- **Console errors:** `0`
- **Network errors (HTTP ≥ 400):** `0`
- **Horizontal overflow (`1440×900` desktop & `390×844` mobile, light & dark):** `0 / 29`
- **Primary nav item count (`6` expected):** `29 / 29` matched
- **Visual defect caught & fixed during inspection:** `core.js` tab scoping previously failed when `[data-tabs]` was wrapped inside `.row-actions` on `/panels`, leaving `SG-P01` diagnostics shown while `SG-P02` tab was selected; fixed and re-verified (`desktop-light-panels.webp`, `desktop-dark-panels.webp`). Also refined `.research-eq-grid` to render cleanly as 3 + 2 balanced rows on desktop.
- **Note on transient outlier:** Run 1 recorded one `5338 ms` load spike on `mobile-dark-analytics`; Run 2 recorded `120 ms` across the same route (`64–203 ms` across all 29 captures in Run 2).

## Screenshot Gallery (`docs/screenshots-v08/`)
- Desktop Light (`1440×900`): `desktop-light-overview.webp`, `desktop-light-panels.webp`, `desktop-light-ai-faults.webp`, `desktop-light-robot-warehouse.webp`, `desktop-light-analytics.webp`, `desktop-light-analytics-research.webp`, `desktop-light-settings.webp`, `desktop-light-settings-simulation.webp`, `desktop-light-settings-thresholds.webp`
- Desktop Dark (`1440×900`): `desktop-dark-overview.webp`, `desktop-dark-panels.webp`, `desktop-dark-ai-faults.webp`, `desktop-dark-robot-warehouse.webp`, `desktop-dark-analytics.webp`, `desktop-dark-settings.webp`, `desktop-dark-settings-simulation.webp`, `desktop-dark-settings-thresholds.webp`
- Mobile Light (`390×844`): `mobile-light-overview.webp`, `mobile-light-panels.webp`, `mobile-light-ai-faults.webp`, `mobile-light-robot-warehouse.webp`, `mobile-light-analytics.webp`, `mobile-light-settings.webp`
- Mobile Dark (`390×844`): `mobile-dark-overview.webp`, `mobile-dark-panels.webp`, `mobile-dark-ai-faults.webp`, `mobile-dark-robot-warehouse.webp`, `mobile-dark-analytics.webp`, `mobile-dark-settings.webp`

## Known Limitations
- No trained SolarGuard vision model is installed (`Manual review mode`); no model accuracy is claimed.
- Screenshots reflect synthetic simulation data only; physical ESP32 hardware integration is postponed until the board is connected.
- Motor, cleaning, and charging controls remain hard-disabled (`403 HARDWARE_ACTUATION_DISABLED`).
