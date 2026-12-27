# SolarGuard Web

**Status: historical prototype preserved; independent web implementation pending backend API review.**

This is the separate web client repository for the SolarGuard AI final-year project. The common backend is [SolarGuard-Backend](https://github.com/Hari5681/SolarGuard-Backend); the hardware and shared project contract remain in [SolarGuard-AI](https://github.com/Hari5681/SolarGuard-AI). The mobile client is [SolarGuard-Mobile](https://github.com/Hari5681/SolarGuard-Mobile).

## Source provenance
`prototype/` contains the existing HTML/CSS/JavaScript/PWA proof-of-concept, copied from the public master repository's `software/frontend/` at commit [bb8fc64](https://github.com/Hari5681/SolarGuard-AI/commit/bb8fc64afa46e01eefa3771e56a6389405c8e98b). It is not a new or validated web release. The original source and its history remain in the master repository.

The prototype was originally served same-origin by the old localhost REST gateway. It uses relative API paths and the old local demo token flow. Loading it as static files alone does not provide a running monitoring application. Do not deploy it publicly; the newer v0.2 backend is being reviewed and migrated from the local Antigravity workspace. Adapt client integration only after that migration and contract verification.

## Next phase
- Review the published backend's API schema, authentication and role rules.
- Build the responsive dashboard independently, consuming only the operator/client API.
- Use a narrowly scoped same-origin development proxy if needed; never expose device credentials or put business logic in frontend code.
- Show data provenance, quality, timestamps, connectivity, panel telemetry, inspection evidence, alarms, jobs, robot/dock status, recovery results, maintenance, history and reports.
- Offline display must distinguish last-known values from live data. No offline queued physical actions.
- Test accessibility, responsive layouts, authentication failures, stale data, and rejected commands. Physical actuation remains disabled.

No credentials, actual private images, databases or generated measurements are included. No new web tests or hardware results are claimed. Backend work remains first.
