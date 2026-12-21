@echo off
"%~dp0backend\venv311\Scripts\python.exe" "%~dp0scripts\dev.py"
if errorlevel 1 pause
