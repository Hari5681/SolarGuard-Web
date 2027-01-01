# SolarGuard Web v0.8 — Dashboard Review & Measured Verification

Captured with headless **Google Chrome (`chrome.exe`) via CDP** against an isolated ephemeral
`SolarGuard-Backend` (schema v8) subprocess seeded with one `recovery` closed-loop synthetic
simulation run (`ingest_events=false` for the companion `gradual_dust` lab-run history entry).
**All telemetry shown in screenshots is synthetic (`Simulation`) — not real hardware data.**

## Navigation & Layout (6 Primary Items)
1. `Overview` (`/`) — KPI row, clickable P01–P03 diagnostic cards, interactive time-series chart with selectable window (`12`/`30`/`60`/`120`) and metric tabs, compact Robot & Dock summary (`online`/`stale`/`offline` pill), Inspection & Maintenance cards.
2. `Solar Panels` (`/panels`) — Channel diagnostics, selectable metric (`Power`, `Voltage`, `Current`, `Temperature`) and period window (`20`/`60`/`120`/`240`), interactive UTC SVG crosshair chart, history table.
3. `AI & Faults` (`/ai-faults`) — Compact status strip (replaces oversized banner), USB camera ROI capture, human evidence review, explainable fusion checklists (`maintenance_steps`, `uncertainty` pill, `confidence_note`), lazy-loaded `Models & Pipeline` tab.
4. `Robot & Warehouse` (`/robot-warehouse`) — Phase 02 `SG-ROBOT` live sensor telemetry (`online`/`stale`/`offline`, last update, ultrasonic distance cm, MPU6050 roll/pitch deg, obstacle/tilt warnings, sensor faults, `Unavailable` for `null`), dock & charging, warehouse LED/buzzer/OLED preview, disabled `Move`/`Cleaning`/`Charging` controls.
5. `Analytics` (`/analytics`) — Energy summary by period, OLS trends & cleaning priority, origin-scoped before/after cleaning comparisons, lazy-loaded synthetic policy benchmarks (`<details>`).
6. `Settings` (`/settings`) — 5 URL-synced tabs: `Preferences`, `Simulation` (moved out of top-level nav, lazy-loaded), `Thresholds` (SQLite v8 validated config, lazy-loaded), `Users & Devices` (lazy-loaded), `Audit & Storage` (lazy-loaded).

Legacy routes (`/array`, `/ai-inspection`, `/faults`, `/robot-cleaning`, `/robot-dock`, `/work-orders`, `/simulation`, `/admin`) redirect cleanly with HTTP `302`.

## Measured Performance (Windows Loopback, Warm 30-Call Samples)
| Metric | Measured Value |
|---|---|
| Backend `GET /api/v1/status?origin=simulated` p50 / p95 | `2.98 ms` / `5.40 ms` |
| Web pooled proxy `GET /web-api/status?origin=simulated` p50 / p95 | `14.28 ms` / `34.16 ms` |
| Backend process tree RSS memory | `28.2 MB` |
| Web process tree RSS memory | `45.5 MB` |
| Desktop Light `loadEventEnd` — Overview (cold) | `403 ms` |
| Desktop Light `loadEventEnd` — Solar Panels | `166 ms` |
| Desktop Light `loadEventEnd` — AI & Faults | `170 ms` |
| Desktop Light `loadEventEnd` — Robot & Warehouse | `114 ms` |
| Desktop Light `loadEventEnd` — Analytics | `124 ms` |
| Desktop Light `loadEventEnd` — Settings (Prefs / Sim / Thresholds) | `124 ms` / `110 ms` / `80 ms` |

## Automated Browser Checks (28 Captures)
- **Console errors:** `0`
- **Network errors (HTTP ≥ 400):** `0`
- **Horizontal overflow (`1440×900` desktop & `390×844` mobile, light & dark):** `0 / 28`
- **Primary nav item count (`6` expected):** `28 / 28` matched

## Screenshot Gallery (`docs/screenshots-v08/`)
- Desktop Light (`1440×900`): `desktop-light-overview.webp`, `desktop-light-panels.webp`, `desktop-light-ai-faults.webp`, `desktop-light-robot-warehouse.webp`, `desktop-light-analytics.webp`, `desktop-light-settings.webp`, `desktop-light-settings-simulation.webp`, `desktop-light-settings-thresholds.webp`
- Desktop Dark (`1440×900`): `desktop-dark-overview.webp`, `desktop-dark-panels.webp`, `desktop-dark-ai-faults.webp`, `desktop-dark-robot-warehouse.webp`, `desktop-dark-analytics.webp`, `desktop-dark-settings.webp`, `desktop-dark-settings-simulation.webp`, `desktop-dark-settings-thresholds.webp`
- Mobile Light (`390×844`): `mobile-light-overview.webp`, `mobile-light-panels.webp`, `mobile-light-ai-faults.webp`, `mobile-light-robot-warehouse.webp`, `mobile-light-analytics.webp`, `mobile-light-settings.webp`
- Mobile Dark (`390×844`): `mobile-dark-overview.webp`, `mobile-dark-panels.webp`, `mobile-dark-ai-faults.webp`, `mobile-dark-robot-warehouse.webp`, `mobile-dark-analytics.webp`, `mobile-dark-settings.webp`

## Known Limitations
- No trained SolarGuard vision model is installed (`Manual review mode`); no model accuracy is claimed.
- Screenshots reflect synthetic simulation data only; physical ESP32 hardware integration is postponed until the board is connected.
- Motor, cleaning, and charging controls remain hard-disabled (`403 HARDWARE_ACTUATION_DISABLED`).
