@echo off
cd /d "%~dp0"
if exist "C:\dev\node-v24.22.2-win-x64\node.exe" ("C:\dev\node-v24.22.2-win-x64\node.exe" scripts/configure-deepseek.mjs) else (node scripts/configure-deepseek.mjs)
pause
