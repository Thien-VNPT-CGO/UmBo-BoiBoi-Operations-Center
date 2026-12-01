@echo off
setlocal
title Agent Haravan - do giao dien
cd /d "%~dp0"

echo Mo Haravan de do nut / o nhap. Dang nhap neu duoc yeu cau.
echo.

if "%~1"=="" (
  call npm run inspect
) else (
  call npm run inspect -- %*
)

echo.
pause
