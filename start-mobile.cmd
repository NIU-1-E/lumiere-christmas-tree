@echo off
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Python 3 was not found. You can still send index.html to your phone and open it there.
  pause
  exit /b 1
)
python tools\serve-mobile.py --stop >nul 2>nul
python tools\serve-mobile.py --open
pause
