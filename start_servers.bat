@echo off
if not exist "%~dp0backend\venv311\Scripts\python.exe" (
    echo Error: backend\venv311\Scripts\python.exe not found.
    echo Create the virtual environment and install backend\requirements-dev.txt first.
    pause
    exit /b 1
)
"%~dp0backend\venv311\Scripts\python.exe" "%~dp0scripts\dev.py"
if errorlevel 1 pause
