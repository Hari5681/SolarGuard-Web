# SolarGuard Web — Handover & Working Agreement

- **Architecture:** Thin Flask + Jinja2 server-side integration layer over `SolarGuard-Backend` (`http://127.0.0.1:8765`). Zero duplicated DB, AI, simulation, or business logic.
- **Security:** Server-side opaque sessions (`app/auth.py`), CSRF token checks on every mutation, strict CSP (`script-src 'self'`), no secrets or device credentials in frontend source or Git.
- **Evidence honesty:** Never fabricate sensor readings, AI predictions, confidence scores, or robot motion. Keep `device`, `simulated`, and `replay` views strictly separated.
- **Hardware safety:** Motor and charging actuation remain hard-disabled (`403 HARDWARE_ACTUATION_DISABLED`).
- **Historical prototype:** Preserved intact under `prototype/`.
