@echo off
cd /d "%~dp0"
powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:4317/api/state).StatusCode | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 (
 start "" http://127.0.0.1:4317
 exit /b
)
if not exist dist\index.html call npm.cmd run build
if not exist dist\index.html exit /b 1
start "" /b powershell -NoProfile -Command "Start-Sleep -Seconds 3; Start-Process http://127.0.0.1:4317"
node server.ts
pause
