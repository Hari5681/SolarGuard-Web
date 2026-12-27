@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    echo Virtual environment missing. Run SETUP_WINDOWS.bat first.
    exit /b 1
)
if not defined SOLARGUARD_BACKEND_URL set SOLARGUARD_BACKEND_URL=http://127.0.0.1:8765
if not defined SOLARGUARD_WEB_PORT set SOLARGUARD_WEB_PORT=5000
echo Starting SolarGuard Web at http://127.0.0.1:%SOLARGUARD_WEB_PORT%
echo Connected backend target: %SOLARGUARD_BACKEND_URL%
".venv\Scripts\python.exe" run.py
pause
