# SolarGuard dashboard review

The seven routes below were captured in Chrome at 1440, 820 and 390 CSS pixels with a 900 px viewport height. Each link opens a full-page WebP. Captures use the isolated backend at revision `06c7bc9`, scenario `gradual_dust`, evidence-gated policy and seed 11. The simulated source clock differs from the local receipt clock. Later captures show stale readings because the completed simulation stops sending samples.

| Page | Desktop light | Desktop dark | Tablet light | Tablet dark | Mobile light | Mobile dark |
|---|---|---|---|---|---|---|
| Overview | [1440 px](screenshots/desktop-light-overview.webp) | [1440 px](screenshots/desktop-dark-overview.webp) | [820 px](screenshots/tablet-light-overview.webp) | [820 px](screenshots/tablet-dark-overview.webp) | [390 px](screenshots/mobile-light-overview.webp) | [390 px](screenshots/mobile-dark-overview.webp) |
| Solar Panels | [1440 px](screenshots/desktop-light-panels.webp) | [1440 px](screenshots/desktop-dark-panels.webp) | [820 px](screenshots/tablet-light-panels.webp) | [820 px](screenshots/tablet-dark-panels.webp) | [390 px](screenshots/mobile-light-panels.webp) | [390 px](screenshots/mobile-dark-panels.webp) |
| AI & Faults | [1440 px](screenshots/desktop-light-ai-faults.webp) | [1440 px](screenshots/desktop-dark-ai-faults.webp) | [820 px](screenshots/tablet-light-ai-faults.webp) | [820 px](screenshots/tablet-dark-ai-faults.webp) | [390 px](screenshots/mobile-light-ai-faults.webp) | [390 px](screenshots/mobile-dark-ai-faults.webp) |
| Robot & Cleaning | [1440 px](screenshots/desktop-light-robot-cleaning.webp) | [1440 px](screenshots/desktop-dark-robot-cleaning.webp) | [820 px](screenshots/tablet-light-robot-cleaning.webp) | [820 px](screenshots/tablet-dark-robot-cleaning.webp) | [390 px](screenshots/mobile-light-robot-cleaning.webp) | [390 px](screenshots/mobile-dark-robot-cleaning.webp) |
| Analytics & Reports | [1440 px](screenshots/desktop-light-analytics.webp) | [1440 px](screenshots/desktop-dark-analytics.webp) | [820 px](screenshots/tablet-light-analytics.webp) | [820 px](screenshots/tablet-dark-analytics.webp) | [390 px](screenshots/mobile-light-analytics.webp) | [390 px](screenshots/mobile-dark-analytics.webp) |
| Simulation | [1440 px](screenshots/desktop-light-simulation.webp) | [1440 px](screenshots/desktop-dark-simulation.webp) | [820 px](screenshots/tablet-light-simulation.webp) | [820 px](screenshots/tablet-dark-simulation.webp) | [390 px](screenshots/mobile-light-simulation.webp) | [390 px](screenshots/mobile-dark-simulation.webp) |
| Settings | [1440 px](screenshots/desktop-light-settings.webp) | [1440 px](screenshots/desktop-dark-settings.webp) | [820 px](screenshots/tablet-light-settings.webp) | [820 px](screenshots/tablet-dark-settings.webp) | [390 px](screenshots/mobile-light-settings.webp) | [390 px](screenshots/mobile-dark-settings.webp) |

## Verification

- All seven unittest cases passed, including the live backend integration cases. Run `python -m unittest discover -s tests -v` with the backend repository beside this checkout. Check for skipped tests if the backend is missing.
- The 42 screenshots were visually reviewed. All 42 had zero page-level horizontal overflow, zero visible loading skeletons and no uncaught browser exceptions during capture. Wide data tables use local scrolling. Chrome navigation loadEventEnd ranged from 114 to 483 ms and excludes later telemetry delivery.
- Browser checks covered chart hover, metric and history window selection, P02 navigation, the AI and Settings tabs, and switching from simulation to device and replay with no recorded readings. The simulation returned running, paused, running, stopped and reset for step, pause, resume, stop and reset. Resume changes the run state. Step advances the clock.
- The isolated tests covered login, viewer restrictions, CSRF, CSV and PDF output and the disabled hardware command path. No physical robot, trained-model inference, image review submission or backup restoration was exercised. The simulation reported robot state transitions without paired workflow results. The comparison card remains hidden in that case.

## Local timing

An authenticated HTTPX client made sequential GET requests to a threaded loopback Flask server with an isolated backend. The table shows medians of ten timed requests after one warm-up per endpoint. Neither the Flask HTML request nor the API request measures browser rendering.

| Endpoint | Baseline bdb67ee | Refined |
|---|---:|---:|
| /web-api/status?origin=simulated | 448.7 ms | 15.3 ms |
| / | 5.25 ms | 8.85 ms |

The earlier 903 ms result was a single observation. In a separate 453 ms baseline profile, certificate loading accounted for 433 ms. Loopback requests now reuse a verification context initialized once per backend client. Cookies and authorization remain request-local. This moves initialization cost to startup. The small HTML response was slower in this sample. These local measurements do not predict performance on other hosts.

Overview and Robot use the initial event-stream snapshot without a duplicate status request. Unchanged snapshots skip rendering. History uses source timestamps, excludes incomplete array totals and separates measured power from expected power. A robot target is never treated as confirmation of arrival.

## Follow-up polish (post-`31722b8`)

- **Solar Panels (`array.js`):** Replaced bare solid-blue rectangle bars with a labeled SVG actual-versus-expected power chart using consistent panel colors (`SG-P01` blue, `SG-P02` teal, `SG-P03` violet-slate), Y-axis watt ticks, UTC X-axis timestamps, gap-safe dashed expected series, legend, and pointer/keyboard tooltip.
- **Analytics & Reports (`analytics.js`):** Added explicit `0 W` / midpoint / max `W` scale ticks beneath single-period horizontal comparison bars.
- **Overview (`overview.js`):** Cleaned `Dock status` formatting so `simulated_disabled` renders concisely as `Disabled` instead of `Simulated Disabled` (origin stays declared in the topbar switcher).
- **AI & Faults (`ai_faults.html`, `ai.js`):** Aligned bottom submit buttons across `Camera inspection` and `Evidence fusion` columns and wired a `View model status` button inside the registry banner to switch directly to the `Models & Pipeline` tab.
- **Integration test portability (`tests/test_integration_live.py`):** Honors optional `SOLARGUARD_BACKEND_DIR` env var while keeping the sibling-directory default for CI.
- **Latest local verification (median of 10 sequential requests after 1 warm-up on `http://127.0.0.1:5000`):** `/` `8.17 ms`, `/panels` `7.22 ms`, `/ai-faults` `6.77 ms`, `/robot-cleaning` `16.68 ms`, `/analytics` `16.51 ms`, `/simulation` `15.05 ms`, `/settings` `8.72 ms`, `/web-api/status?origin=simulated` `18.63 ms`, `/web-api/analytics/predictive?origin=simulated` `15.72 ms`. Unit + live integration suite: **7/7 OK (`5.479s`, 0 skipped)**. Note: the 42 committed WebP captures reflect `31722b8`; headless Playwright/Pillow are not installed in this local venv to re-render them automatically.
