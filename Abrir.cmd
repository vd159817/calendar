@echo off
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 Iniciar.py
) else (
  python Iniciar.py
)
if errorlevel 1 (
  echo Si no tienes Python 3, abre agenda.html directamente.
  pause
)
