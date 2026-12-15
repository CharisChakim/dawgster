@echo off
setlocal DisableDelayedExpansion
title Dawgster
set "DAWGSTER_DESKTOP=1"
set "NOURIDE_HOME=%LOCALAPPDATA%\Dawgster\Data"
set "NOURIDE_CONFIG="
set "NOURIDE_DATA_DIR="
set "NOURIDE_AGENTS_DIR="
set "NOUGATE_HOME="
set "NOUGATE_IN_PROCESS="
set "HOST=127.0.0.1"
set "PORT=18254"
set "NOURIDE_PORT=18254"
if not exist "%NOURIDE_HOME%\.nouride\" mkdir "%NOURIDE_HOME%\.nouride"
cd /d "%NOURIDE_HOME%"
if /i not "%CD%"=="%NOURIDE_HOME%" goto failure
if not exist ".nouride\config.toml" if not exist ".nouride\data" if not exist "config.toml" (
  >".nouride\config.toml" echo [nougate]
  >>".nouride\config.toml" echo in_process = true
  if not exist ".nouride\config.toml" goto failure
)
echo Dawgster    http://127.0.0.1:18254/dashboard/
echo Keep this window open. Press Ctrl+C to stop.
if not defined DAWGSTER_NO_OPEN start "" /b "%ComSpec%" /d /c call "%~dp0open.cmd"
"%~dp0dawgster.exe" start
if not errorlevel 1 exit /b 0
:failure
echo Unable to start Dawgster. Check the message above and close any other running copy.
if not defined DAWGSTER_NO_OPEN pause
exit /b 1
