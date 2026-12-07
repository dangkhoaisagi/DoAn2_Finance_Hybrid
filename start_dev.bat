@echo off
chcp 65001 >nul
echo ========================================================
echo   KHOI DONG HE THONG FINQUANT PRO (NEXT.JS + PYTHON AI)
echo ========================================================

echo [1/4] Dang tat cac tien trinh cu tren cong 3000 va 8000 ...
taskkill /FI "WINDOWTITLE eq FinQuant Backend API*" /F /T >nul 2>&1
taskkill /FI "WINDOWTITLE eq FinQuant Next.js Frontend*" /F /T >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort 3000,8000 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }" >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000 " ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8000 " ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1
timeout /t 1 /nobreak >nul

echo [2/4] Dang bat Python Backend API tai http://127.0.0.1:8000 ...
start "FinQuant Backend API" /D "%~dp0" cmd /k ".venv\Scripts\python.exe backend\server.py"

echo [3/4] Dang bat Next.js Frontend tai http://localhost:3000 ...
if exist "%~dp0frontend\.next-build\BUILD_ID" (
    start "FinQuant Next.js Frontend" /D "%~dp0frontend" cmd /k "npm run start"
) else (
    if exist "%~dp0frontend\.next" rmdir /s /q "%~dp0frontend\.next" >nul 2>&1
    start "FinQuant Next.js Frontend" /D "%~dp0frontend" cmd /k "npm run dev"
)

echo [4/4] Dang cho may chu san sang (3 giay) va mo trinh duyet ...
timeout /t 3 /nobreak >nul
start http://localhost:3000
echo.
echo Hoan tat! Giao dien cao cap dang chay tai: http://localhost:3000
