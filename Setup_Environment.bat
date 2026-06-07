@echo off
echo Installing Python Dependencies...
pip install fastapi uvicorn httpx python-multipart pydantic

echo Installing React Dependencies...
cd /d %~dp0\aerospace-dashboard
npm install

echo Pulling the 33B AI Model (Warning: 18GB Download)...
ollama pull deepseek-coder:33b

echo Setup Complete! You can now use Start_Dashboard.bat
pause