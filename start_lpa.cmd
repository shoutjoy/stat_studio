@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "index.html" (
    echo index.html not found. Extract all ZIP files into the same folder.
    pause
    exit /b 1
)
python local_ai_server.py
if errorlevel 1 pause
