@echo off
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 Iniciar.py
) else (
  python Iniciar.py
)
if errorlevel 1 (
  echo If Python 3 is unavailable, open agenda.html directly.
  pause
)
