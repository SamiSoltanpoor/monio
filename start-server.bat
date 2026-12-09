@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "RUNNER=node"
where node >nul 2>nul
if errorlevel 1 (
  if exist "%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe" (
    set "RUNNER=%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe"
    echo Node.js not found. Using the Bun runtime that is already installed.
  ) else (
    echo Node.js is not installed.
    echo Install Node.js 22.5 or newer from https://nodejs.org and run this file again.
    pause
    exit /b 1
  )
)

if /i not "%~1"=="nobrowser" start "" cmd /c "timeout /t 3 >nul & start http://127.0.0.1:8080"
"%RUNNER%" server\src\server.js
pause
