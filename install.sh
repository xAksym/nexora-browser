#!/bin/bash

echo "======================================"
echo "  Nexora Browser - Instalacja"
echo "======================================"
echo ""

echo "Sprawdzanie Node.js..."
if ! command -v node &> /dev/null; then
    echo "[BŁĄD] Node.js nie jest zainstalowany!"
    echo "Zainstaluj z: https://nodejs.org/"
    exit 1
fi

echo "[OK] Node.js zainstalowany"
echo ""

echo "Instalowanie zależności..."
npm install

if [ $? -ne 0 ]; then
    echo ""
    echo "[BŁĄD] Instalacja nie powiodła się!"
    exit 1
fi

echo ""
echo "======================================"
echo "  Instalacja zakończona!"
echo "======================================"
echo ""
echo "Uruchom przeglądarkę: npm start"
echo "Zbuduj aplikację: npm run build:linux"
echo ""
