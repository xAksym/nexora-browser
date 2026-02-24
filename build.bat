@echo off
echo ======================================
echo   Nexora Browser - Budowanie
echo ======================================
echo.

REM Usun stary folder dist
if exist "dist\" (
    echo Usuwam stary folder dist...
    rmdir /s /q "dist"
    echo Folder dist usuniÄ™ty.
    echo.
)

echo Budowanie instalatora dla Windows...
call npm run build:win
if errorlevel 1 (
    echo.
    echo [BLAD] Budowanie nie powiodlo sie!
    pause
    exit /b 1
)

echo.
echo ======================================
echo   Budowanie zakonczone!
echo ======================================
echo.
echo Instalator znajduje sie w folderze: dist\
echo.
echo Pliki:
dir /b dist\*.exe 2>nul
echo.
pause