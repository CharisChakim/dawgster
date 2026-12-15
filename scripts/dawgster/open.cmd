@echo off
setlocal
for /l %%i in (1,1,30) do (
  "%SystemRoot%\System32\timeout.exe" /t 1 /nobreak >nul 2>&1
  "%SystemRoot%\System32\curl.exe" --noproxy "*" --max-time 2 -fsS http://127.0.0.1:18254/dashboard/ 2>nul | "%SystemRoot%\System32\findstr.exe" /i Dawgster >nul
  if not errorlevel 1 (
    start "" http://127.0.0.1:18254/dashboard/
    exit /b 0
  )
)
exit /b 0
