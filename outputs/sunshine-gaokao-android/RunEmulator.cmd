@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\RunEmulator.ps1" %*
if errorlevel 1 pause
