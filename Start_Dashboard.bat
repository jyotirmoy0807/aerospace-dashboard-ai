@echo off
echo ===================================================
echo   Aerospace Dashboard - Heavyweight Startup
echo   Engine: DeepSeek-Coder-33B
echo ===================================================
echo.

echo [1/3] Waking up the 33B AI Engine (This will consume heavy RAM)...
start cmd /k "ollama run deepseek-coder:33b"

echo [2/3] Starting Python Backend API...
start cmd /k "cd /d %~dp0 && python -m uvicorn rocket_api:app --reload --port 8000"

echo [3/3] Launching React User Interface...
start cmd /k "cd /d %~dp0\aerospace-dashboard && npm run dev"

echo.
echo All systems go! The dashboard will be live at http://localhost:5173
echo WARNING: Analysis generation may take 2-5 minutes depending on hardware.
echo You can minimize these terminal windows, but do not close them.
pause