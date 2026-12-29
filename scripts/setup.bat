@echo off
echo ===================================================
echo   AAVASA - Windows Setup Script
echo ===================================================

echo.
echo [1/2] Installing frontend dependencies (npm)...
cd /d "%~dp0\..\frontend"
call npm install
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: npm install failed. Make sure Node.js is installed.
    exit /b 1
)

echo.
echo [2/2] Installing lightweight FastAPI backend packages...
cd /d "%~dp0\..\backend"
python -m venv .venv
call .venv\Scripts\activate.bat
pip install -r requirements.txt
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: pip install failed. Make sure Python is installed.
    exit /b 1
)

echo.
echo Setup complete! Run scripts\start.bat to launch AAVASA.
pause
