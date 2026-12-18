@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || goto :missing
where npm.cmd >nul 2>nul || goto :missing
if not exist node_modules\.package-lock.json (
    call npm.cmd ci --omit=dev
    if errorlevel 1 goto :error
)
node server.js --local
if errorlevel 1 goto :error
exit /b 0
:missing
echo Please install Node.js 24 and npm first.
:error
pause
exit /b 1
