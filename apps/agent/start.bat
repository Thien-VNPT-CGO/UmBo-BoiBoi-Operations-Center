@echo off
setlocal
title Agent Haravan - M30
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Khong tim thay Node.js. Cai Node 20+ tu https://nodejs.org roi chay lai.
  pause
  exit /b 1
)

if not exist "node_modules\playwright-core" (
  echo Dang cai thu vien lan dau...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo Cai thu vien that bai.
    pause
    exit /b 1
  )
)

echo.
echo  Agent Haravan chay tai http://127.0.0.1:4319
echo  Giu cua so nay mo trong khi dung phan he Nhap - dieu chuyen.
echo  Nhan Ctrl+C de dung.
echo.

call npm start
echo.
echo Agent da dung.
pause
