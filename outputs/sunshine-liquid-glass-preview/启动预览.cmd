@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 set "PATH=C:\dev\node-v24.22.2-win-x64;%PATH%"
echo Open http://127.0.0.1:5174/ in your browser.
echo Keep this window open. Press Ctrl+C to stop.
node scripts\serve-preview.mjs
pause
