@echo off
title Vampiee AI - Local
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Install Node.js 20+ from https://nodejs.org then double-click again.
  pause
  exit /b 1
)
node scripts\start-local.mjs %*
echo.
echo Vampiee stopped.
pause
