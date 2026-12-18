@echo off
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Python 3 was not found.
  pause
  exit /b 1
)
python tools\serve-mobile.py --stop
pause
