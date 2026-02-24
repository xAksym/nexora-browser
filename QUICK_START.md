# 🚀 Szybki Start - Nexora Browser

## 📋 Wymagania

- Windows 10/11, macOS 10.13+, lub Linux
- Node.js 16.x lub nowszy
- 200 MB wolnego miejsca
- (Opcjonalnie) Discord dla Rich Presence

## ⚡ Instalacja w 3 krokach

### Windows

```batch
1. Kliknij install.bat
2. Poczekaj na instalację
3. Kliknij start.bat
```

### Linux / macOS

```bash
1. chmod +x install.sh
2. ./install.sh
3. npm start
```

## 🎮 Konfiguracja Discord RPC (opcjonalnie)

### Krok 1: Stwórz aplikację Discord

1. Wejdź na: https://discord.com/developers/applications
2. Kliknij "New Application"
3. Nazwij aplikację "Nexora Browser"
4. Skopiuj **Application ID**

### Krok 2: Uploaduj obrazy

W zakładce **Rich Presence** → **Art Assets**:

1. Kliknij "Add Image(s)"
2. Uploaduj logo (512x512px) jako `nexora_logo`
3. Uploaduj ikonę przeglądania (512x512px) jako `browsing`

### Krok 3: Wklej ID

Otwórz `main.js` i znajdź linię:

```javascript
const CLIENT_ID = '1471581500611756173';
```

Zamień na swoje Application ID:

```javascript
const CLIENT_ID = 'TWOJE_APPLICATION_ID';
```

### Krok 4: Zrestartuj przeglądarkę

```batch
# Windows
start.bat

# Linux/macOS
npm start
```

## 🎨 Zmiana ikony

### Krok 1: Przygotuj obrazy

Potrzebujesz:
- `icon.png` - 512x512px (dla Linux)
- `icon.ico` - 256x256px (dla Windows)

### Krok 2: Umieść w folderze

```
nexora-browser/
  └── assets/
      ├── icon.png
      └── icon.ico
```

### Krok 3: Przebuduj

```batch
# Windows
build.bat

# Linux/macOS
npm run build:linux
```

## 📥 Import danych z innych przeglądarek

### Z Brave/Chrome/Firefox

1. **Zamknij** przeglądarkę źródłową (Brave/Chrome/Firefox)
2. W Nexora kliknij ikonę **Menu (☰)**
3. Wybierz "Importuj z Brave/Chrome/Firefox"
4. Poczekaj na komunikat o sukcesie

**WAŻNE:** Przeglądarka źródłowa MUSI być zamknięta!

## 🔨 Budowanie instalatora

### Windows (NSIS)

```batch
build.bat
```

Instalator: `dist/Nexora Browser Setup.exe`

### Linux (AppImage)

```bash
npm run build:linux
```

Aplikacja: `dist/Nexora-Browser-1.0.0.AppImage`

### macOS (DMG)

```bash
npm run build:mac
```

Instalator: `dist/Nexora Browser-1.0.0.dmg`

## 🐛 Częste problemy

### "Node.js nie jest zainstalowany"

**Rozwiązanie:**
1. Pobierz Node.js: https://nodejs.org/
2. Zainstaluj wersję LTS (Long Term Support)
3. Uruchom ponownie terminal/cmd
4. Sprawdź: `node --version`

### "Discord RPC nie działa"

**Rozwiązanie:**
1. Sprawdź czy Discord jest **uruchomiony**
2. Sprawdź czy Application ID jest **prawidłowe**
3. Zrestartuj **obie** aplikacje (Nexora + Discord)
4. Włącz "Activity Status" w Discord Settings

### "Import nie działa"

**Rozwiązanie:**
1. **Zamknij** przeglądarkę źródłową
2. Poczekaj 5 sekund
3. Spróbuj ponownie
4. Sprawdź logi w Menu → Ustawienia

### "Zakładki się bugują"

**Rozwiązanie:**
Ta wersja ma naprawione wszystkie błędy z kartami:
- ✅ Przełączanie działa
- ✅ Usuwanie działa  
- ✅ Nawigacja działa

Jeśli nadal masz problem - zrestartuj przeglądarkę.

## 📱 Skróty klawiszowe

| Skrót | Akcja |
|-------|-------|
| `Ctrl+T` | Nowa karta |
| `Ctrl+W` | Zamknij kartę |
| `Ctrl+Tab` | Następna karta |
| `Ctrl+Shift+Tab` | Poprzednia karta |
| `Ctrl+R` | Odśwież |
| `F5` | Odśwież |
| `Alt+←` | Wstecz |
| `Alt+→` | Dalej |
| `Ctrl+L` | Zaznacz URL |

## 🎯 Pierwsze kroki

### 1. Sprawdź AdBlocker

Status AdBlockera widoczny na pasku statusu:
```
🛡️ AdBlocker: Włączony
```

### 2. Włącz Discord RPC

Status RPC widoczny na pasku statusu:
```
🎮 Discord RPC: Połączono
```

### 3. Importuj zakładki

Menu (☰) → Import z Brave/Chrome/Firefox

### 4. Wypróbuj karty

- Kliknij `+` żeby dodać kartę
- Kliknij `×` żeby zamknąć kartę
- Kliknij kartę żeby ją otworzyć

## 💡 Wskazówki

### Wydajność

- Zamknij nieużywane karty
- Wyczyść cache regularnie
- Używaj AdBlockera

### Prywatność

- AdBlocker blokuje trackery
- Używaj HTTPS wszędzie
- Regularnie czyść cookies

### Discord RPC

- Pokazuje co oglądasz na Netflix/YouTube
- Automatycznie wykrywa strony
- Przyciski "Odwiedź stronę" działają

## 📞 Wsparcie

Masz problem? Sprawdź:

1. **README.md** - Pełna dokumentacja
2. **GitHub Issues** - Znane problemy
3. **Discord** - Społeczność

## 🎉 Gotowe!

Twoja przeglądarka Nexora jest gotowa do użycia!

**Funkcje:**
- ✅ AdBlocker aktywny
- ✅ Discord RPC gotowy
- ✅ Karty działają
- ✅ Import gotowy
- ✅ Wszystko naprawione

Miłego przeglądania! 🌐
