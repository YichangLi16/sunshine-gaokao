@echo off
setlocal
cd /d "%~dp0"
echo Liaoning Gaokao Web: http://127.0.0.1:8081/
echo Keep this window open. Press Ctrl+C to stop the Web service.
where node.exe >nul 2>nul
if errorlevel 1 set "PATH=C:\dev\node-v24.22.2-win-x64;%PATH%"
node scripts\start.mjs
pause
