@echo off
chcp 65001 >nul
cd /d "%~dp0"
node scripts/share.mjs start
pause
