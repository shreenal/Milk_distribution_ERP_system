@echo off
rem Wrapper for Task Scheduler and double-click use.
rem Passes every argument to backup-database.ps1.
setlocal

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0backup-database.ps1" %*
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
    echo Backup failed with exit code %EXIT_CODE%.
)

exit /b %EXIT_CODE%
