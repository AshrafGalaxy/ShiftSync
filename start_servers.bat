@echo off
start "Backend" /D "%~dp0backend" cmd /k "venv311\Scripts\python.exe -m uvicorn main:app --port 8000 --reload"
start "Frontend" /D "%~dp0frontend" cmd /k "npm run dev"
