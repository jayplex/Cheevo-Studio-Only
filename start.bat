@echo off
title Cheevo Studio
cd /d "%~dp0"
rem Starts Cheevo Studio in the background (this window closes by itself) and opens it in your browser.
rem Stop it from the Setup tab. To watch its messages instead, run:  node server.js
node launcher.js
if errorlevel 1 (
  echo.
  echo Cheevo Studio could not start. Is Node.js installed? Get it from https://nodejs.org
  pause
  exit /b 1
)
start "" http://localhost:4747
