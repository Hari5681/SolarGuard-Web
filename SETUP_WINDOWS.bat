@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv" (
    echo Creating isolated Python virtual environment...
    python -m venv .venv
    if errorlevel 1 exit /b 1
)
call ".venv\Scripts\activate.bat"
python -m pip install --upgrade pip
pip install -r requirements.txt
echo.
echo Setup complete. Run START_WINDOWS.bat to launch SolarGuard Web.
pause
