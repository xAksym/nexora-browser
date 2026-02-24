@echo off
echo ======================================
echo   Nexora Browser - Instalacja
echo ======================================
echo.

echo Sprawdzanie Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo [BLAD] Node.js nie jest zainstalowany!
    echo Pobierz z: https://nodejs.org/
    pause
    exit /b 1
)

echo [OK] Node.js zainstalowany
echo.

echo Instalowanie zaleznosci...
call npm install

if errorlevel 1 (
    echo.
    echo [BLAD] Instalacja nie powiodla sie!
    pause
    exit /b 1
)

echo.
echo ======================================
echo   Instalacja zakonczona!
echo ======================================
echo.
echo Uruchom przegladarke: start.bat
echo Zbuduj instalator: build.bat
echo.
pause
