# 🌐 Nexora Browser

Nowoczesna przeglądarka internetowa zbudowana na Electron z wbudowanym AdBlockerem i Discord Rich Presence.

## ✨ Funkcje

- 🛡️ **Wbudowany AdBlocker** - Blokowanie reklam i trackerów
- 🎮 **Discord Rich Presence** - Pokazuj co przeglądasz na Discord
- 🎨 **Ciemny motyw** - Przyjemny dla oczu interfejs
- 📑 **Zarządzanie kartami** - Wielokartowe przeglądanie
- 📥 **Import danych** - Import z Brave, Chrome i Firefox
- 🔒 **Bezpieczeństwo** - HTTPS i nowoczesne zabezpieczenia
- ⚡ **Wydajność** - Szybkie ładowanie stron

## 📦 Instalacja

### Windows

1. Zainstaluj Node.js (https://nodejs.org/)
2. Uruchom `install.bat`
3. Uruchom `start.bat`

### Linux / macOS

1. Zainstaluj Node.js
2. Uruchom `chmod +x install.sh && ./install.sh`
3. Uruchom `npm start`

## 🔧 Ręczna instalacja

```bash
# Zainstaluj zależności
npm install

# Uruchom przeglądarkę
npm start

# Zbuduj aplikację
npm run build:win    # Windows
npm run build:mac    # macOS
npm run build:linux  # Linux
```

## 🎮 Discord Rich Presence

### Konfiguracja

1. Wejdź na https://discord.com/developers/applications
2. Stwórz nową aplikację
3. Skopiuj Application ID
4. Wklej do `main.js` w linii `const CLIENT_ID = 'TWOJE_ID';`
5. W zakładce "Rich Presence" -> "Art Assets" uploaduj obrazy:
   - `nexora_logo` - logo przeglądarki (512x512px)
   - `browsing` - ikona przeglądania (512x512px)

### Funkcje RPC

- ✅ Pokazuje aktualnie przeglądaną stronę
- ✅ Specjalne wsparcie dla Netflix, YouTube, Twitch
- ✅ Przyciski "Odwiedź stronę" i "Pobierz Nexora"
- ✅ Automatyczne czyszczenie przy zamknięciu

## 📥 Import danych

### Brave / Chrome

1. Zamknij przeglądarkę Brave/Chrome
2. W Nexora kliknij Menu (☰) -> Import z Brave/Chrome
3. Zaimportowane zostaną zakładki i ustawienia

### Firefox

1. Zamknij przeglądarkę Firefox
2. W Nexora kliknij Menu (☰) -> Import z Firefox
3. Zaimportowane zostaną zakładki

## 🎨 Własne ikony

### Zmiana ikony

1. Przygotuj obrazy:
   - `icon.png` (512x512px) - dla Linux
   - `icon.ico` (256x256px) - dla Windows
   - `icon.icns` - dla macOS (opcjonalnie)

2. Umieść je w folderze `assets/`

3. Przebuduj aplikację:
```bash
npm run build:win
```

## 🔨 Budowanie instalatora

### Windows (NSIS)

```bash
npm run build:win
```

Instalator znajdziesz w `dist/Nexora Browser Setup.exe`

### macOS (DMG)

```bash
npm run build:mac
```

### Linux (AppImage)

```bash
npm run build:linux
```

## 🐛 Rozwiązywanie problemów

### Discord RPC nie działa

1. Sprawdź czy Discord jest uruchomiony
2. Zrestartuj przeglądarkę
3. Sprawdź czy Application ID jest prawidłowe
4. Włącz "Activity Status" w ustawieniach Discord

### AdBlocker nie blokuje reklam

1. Sprawdź czy AdBlocker jest włączony (pasek statusu)
2. Odśwież stronę (Ctrl+R)
3. Sprawdź logi w konsoli (Ctrl+Shift+I)

### Problemy z importem

1. Zamknij przeglądarkę źródłową (Brave/Chrome/Firefox)
2. Spróbuj ponownie
3. Sprawdź logi w konsoli

### Zakładki się bugują

- ✅ NAPRAWIONE - aktualizacja usuwa błędy z zarządzaniem kartami
- Karty teraz poprawnie się przełączają
- Usuwanie kart działa prawidłowo
- Przycisk powrotu i dalej działają

## 📝 Changelog

### v1.0.0

- ✅ Naprawiono ukryte zakładki
- ✅ Naprawiono przełączanie między kartami
- ✅ Naprawiono usuwanie kart
- ✅ Dodano menu z opcjami
- ✅ Poprawiono Discord RPC
- ✅ Dodano import z Chrome, Brave, Firefox
- ✅ Naprawiono przyciski nawigacji
- ✅ Poprawiono wygląd interfejsu
- ✅ Dodano responsywny layout

## 🤝 Wkład

Chcesz pomóc? Pull requesty mile widziane!

## 📄 Licencja

MIT License - możesz używać, modyfikować i dystrybuować.

## 🔗 Linki

- Discord: https://discord.gg/nexora
- GitHub: https://github.com/nexora-browser
- Dokumentacja: https://docs.nexora.app

## ⚠️ Znane ograniczenia

- Historia i cookies z innych przeglądarek wymagają ich zamknięcia
- Import Firefox może wymagać ręcznego wskazania profilu
- Discord RPC wymaga włączonego Discord
- Rozszerzenia są w fazie rozwoju

## 💡 Przyszłe funkcje

- [ ] Pełna synchronizacja zakładek
- [ ] Menedżer rozszerzeń
- [ ] Wbudowany VPN
- [ ] Tryb prywatny
- [ ] Menedżer haseł
- [ ] Panel developer tools
- [ ] Własne motywy
- [ ] Import rozszerzeń z Chrome

---

Stworzone z ❤️ dla społeczności open-source
