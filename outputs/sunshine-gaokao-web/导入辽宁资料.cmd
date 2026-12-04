@echo off
chcp 65001 >nul
cd /d "%~dp0"
"C:\dev\node-v24.22.2-win-x64\node.exe" scripts\import-local.mjs
if errorlevel 1 echo 导入未完成，请查看上方具体错误。
pause
