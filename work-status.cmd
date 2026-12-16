@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\handoff.ps1" -Action status %*
set "CODE=%ERRORLEVEL%"
echo.
pause
exit /b %CODE%
