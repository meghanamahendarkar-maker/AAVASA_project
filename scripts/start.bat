@echo off
echo ===================================================
echo   Starting AAVASA Platform
echo   Backend:  http://127.0.0.1:8001 (Docs: /docs)
echo   Frontend: http://localhost:5173
echo ===================================================

start "AAVASA FastAPI Backend" cmd /k "cd /d "%~dp0\..\backend" && if exist .venv\Scripts\activate.bat (call .venv\Scripts\activate.bat) && uvicorn main:app --reload --port 8001"
start "AAVASA React Frontend" cmd /k "cd /d "%~dp0\..\frontend" && npm run dev"

echo Both servers launching in separate windows.
