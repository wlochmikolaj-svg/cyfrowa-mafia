@echo off
chcp 65001 >nul
title Cyfrowa Mafia - Tryb Deweloperski
cd /d "%~dp0"

if not exist "node_modules" (
    echo [INFO] Pierwsze uruchomienie - instaluje pakiety...
    call npm install
)

echo [INFO] Uruchamiam serwer lokalny i otwieram Tryb Deweloperski...
call npm run dev:editor

echo.
echo [INFO] Serwer zostal zatrzymany.
pause