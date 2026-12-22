@echo off
title Cheevo Studio
cd /d "%~dp0"
rem Starts Cheevo Studio in the background (this window closes by itself) and opens its window:
rem the installed app if you installed it (Setup > App window), else a browser tab.
rem With the app installed on Windows you can also just open its icon: that starts Cheevo Studio too.
rem Stop it from the Setup tab. To watch its messages instead, run:  node server.js
node launcher.js --open
if errorlevel 1 (
  echo.
  echo Cheevo Studio could not start. Is Node.js installed? Get it from https://nodejs.org
  pause
  exit /b 1
)
