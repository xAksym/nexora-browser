@echo off
title Nexora Browser - Fix Cookies Import
color 0A
echo ========================================
echo   Nexora Browser - Fix Cookies Import
echo ========================================
echo.
echo Ten skrypt naprawia import Cookies z Brave.
echo.

REM Sprawdz czy Brave istnieje
if not exist "%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\Default" (
    echo [BLAD] Brave nie znaleziony!
    echo.
    echo Sprawdz czy Brave jest zainstalowany.
    pause
    exit /b 1
)

echo [OK] Brave znaleziony
echo.

REM Sprawdz czy Nexora istnieje
if not exist "%APPDATA%\nexora-browser" (
    echo [BLAD] Folder Nexora nie istnieje!
    echo.
    echo Uruchom Nexora przynajmniej raz przed uzyciem tego skryptu.
    pause
    exit /b 1
)

echo [OK] Nexora znaleziona
echo.

REM Utworz folder Network
echo Tworze folder Network...
if not exist "%APPDATA%\nexora-browser\Network" (
    mkdir "%APPDATA%\nexora-browser\Network"
    echo [OK] Folder Network utworzony
) else (
    echo [OK] Folder Network juz istnieje
)
echo.

REM Kopiuj Cookies
echo Kopiuje Cookies...
if exist "%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\Default\Network\Cookies" (
    copy /Y "%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\Default\Network\Cookies" "%APPDATA%\nexora-browser\Network\Cookies" >nul
    if errorlevel 1 (
        echo [BLAD] Nie udalo sie skopiowac Cookies!
        echo.
        echo Mozliwe przyczyny:
        echo 1. Brave jest uruchomiony - zamknij go calkowicie
        echo 2. Brak uprawnien - uruchom jako Administrator
        pause
        exit /b 1
    ) else (
        echo [OK] Cookies skopiowane
    )
) else (
    echo [UWAGA] Plik Cookies nie znaleziony w: 
    echo %LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\Default\Network\Cookies
)
echo.

REM Kopiuj Login Data (jesli jeszcze nie ma)
echo Kopiuje Login Data...
if not exist "%APPDATA%\nexora-browser\Login Data" (
    if exist "%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\Default\Login Data" (
        copy /Y "%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\Default\Login Data" "%APPDATA%\nexora-browser\Login Data" >nul
        echo [OK] Login Data skopiowane
    )
) else (
    echo [OK] Login Data juz istnieje
)
echo.

REM Kopiuj Login Data-journal
if exist "%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\Default\Login Data-journal" (
    copy /Y "%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\Default\Login Data-journal" "%APPDATA%\nexora-browser\Login Data-journal" >nul 2>nul
)

REM Kopiuj History (jesli jeszcze nie ma)
echo Kopiuje History...
if not exist "%APPDATA%\nexora-browser\History" (
    if exist "%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\Default\History" (
        copy /Y "%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\Default\History" "%APPDATA%\nexora-browser\History" >nul
        echo [OK] History skopiowane
    )
) else (
    echo [OK] History juz istnieje
)
echo.

echo ========================================
echo          IMPORT ZAKONCZONY!
echo ========================================
echo.
echo Zaimportowano:
echo.

REM Sprawdz co sie skopiowalo
if exist "%APPDATA%\nexora-browser\Network\Cookies" (
    echo [+] Cookies ^(sesje logowania^)
) else (
    echo [-] Cookies - BLAD
)

if exist "%APPDATA%\nexora-browser\Login Data" (
    echo [+] Login Data ^(hasla^)
) else (
    echo [-] Login Data - brak
)

if exist "%APPDATA%\nexora-browser\History" (
    echo [+] History ^(historia^)
) else (
    echo [-] History - brak
)

echo.
echo ========================================
echo.
echo WAZNE: Uruchom Nexora ponownie!
echo.
echo Po restarcie:
echo 1. Otworz Netflix.com lub YouTube.com
echo 2. Powinienes byc zalogowany automatycznie!
echo.
pause

REM Opcja uruchomienia Nexora
echo.
set /p answer=Czy uruchomic Nexora teraz? (T/N): 
if /i "%answer%"=="T" (
    echo.
    echo Uruchamiam Nexora...
    start npm start
    timeout /t 2 >nul
)

echo.
echo Gotowe!
pause
