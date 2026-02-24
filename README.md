# 🌐 Nexora Browser

> Nowoczesna przeglądarka zbudowana na Electron — szybka, prywatna i zintegrowana z Discordem.

![Electron](https://img.shields.io/badge/Electron-Latest-47848F?logo=electron)
![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-blue)
![License](https://img.shields.io/badge/License-MIT-green)

---

## 🚀 Szybki start

### Windows
1. Pobierz i zainstaluj **[Node.js](https://nodejs.org/)** (wersja LTS)
2. Uruchom `install.bat` — zainstaluje wszystkie zależności
3. Uruchom `start.bat` — gotowe!

### Linux / macOS
```bash
chmod +x install.sh && ./install.sh
npm start
```

> **Ręczna instalacja?** `npm install` → `npm start`

---

## ✨ Co oferuje Nexora?

### 🛡️ Wbudowany AdBlocker
Blokuje reklamy i trackery automatycznie od pierwszego uruchomienia. Licznik zablokowanych reklam widoczny jest na górnym pasku. Możesz go włączyć/wyłączyć w Ustawieniach → Prywatność.

### 🎮 Discord Rich Presence
Nexora automatycznie pokazuje na Discordzie co teraz robisz — bez żadnej konfiguracji (Discord ID jest już wbudowany). Obsługiwane platformy z pełnym Rich Presence:

| Platforma | Co jest widoczne |
|-----------|-----------------|
| **YouTube** | Tytuł filmu, kanał, pasek postępu |
| **Netflix** | Tytuł serialu, sezon/odcinek, pasek postępu |
| **Twitch** | Nazwa streamera, status live |
| **Spotify** | Tytuł utworu, wykonawca |
| Inne strony | Nazwa domeny |

> 🔒 Prywatność: emaile, nazwy z Messengera i Facebooka są automatycznie ukrywane.

### 📑 Zarządzanie kartami
Otwieraj wiele kart jednocześnie, grupuj je w foldery (przycisk 📁 obok kart) i przełączaj się między nimi. Sesja jest zapisywana — po restarcie wróci dokładnie tam, gdzie skończyłeś.

### 🔒 Menedżer haseł
Zapisuj i zarządzaj hasłami bezpośrednio w przeglądarce. Hasła są szyfrowane lokalnie.

### 📥 Menadżer pobierania
Śledź pobierane pliki w czasie rzeczywistym. Otwórz pobrany plik lub pokaż go w folderze jednym kliknięciem.

### 🧩 Rozszerzenia (CRX)
Instaluj rozszerzenia w formacie `.crx` (Chrome/Brave). Przycisk 🧩 na pasku narzędzi.

### 📸 Screenshot
Zrób zrzut ekranu wybranego obszaru, widocznej części lub całej strony. Skrót: `Ctrl+Shift+S`.

### ⚡ Monitor wydajności
Przycisk ⚡ na pasku pokazuje aktualne zużycie CPU i pamięci. Skrót: `F10`.

---

## 📥 Import danych z innych przeglądarek

Przenosisz się z innej przeglądarki? Importuj zakładki i ustawienia w kilka sekund.

1. **Zamknij** przeglądarkę, z której importujesz (ważne!)
2. W Nexora kliknij **Menu (☰)** na górnym pasku
3. Wybierz **Importuj z Brave**, **Importuj z Chrome** lub **Importuj z Firefox**

---

## ⚙️ Ustawienia

Kliknij ⚙️ na pasku narzędzi, żeby otworzyć panel ustawień. Dostępne sekcje:

- **Wygląd** — motyw, zoom, strona startowa
- **Prywatność** — AdBlocker, historia, cookies
- **VPN** — zmiana lokalizacji (routing poziom aplikacji)
- **Discord RPC** — włącz/wyłącz Rich Presence
- **Import** — import danych z innych przeglądarek
- **Zaawansowane** — silnik wyszukiwania, ścieżka pobierania, sesja

---

## ⌨️ Skróty klawiszowe

| Skrót | Akcja |
|-------|-------|
| `Ctrl+T` | Nowa karta |
| `Ctrl+W` | Zamknij kartę |
| `Ctrl+R` | Odśwież stronę |
| `Ctrl+L` | Zaznacz pasek adresu |
| `Ctrl+Shift+S` | Screenshot |
| `F10` | Monitor wydajności |
| `Alt+←` | Wstecz |
| `Alt+→` | Dalej |

---

## 🔧 Budowanie instalatora

```bash
npm run build:win    # Windows (.exe)
npm run build:mac    # macOS (.dmg)
npm run build:linux  # Linux (.AppImage)
```

Gotowy instalator znajdziesz w folderze `dist/`.

---

## 🐛 Rozwiązywanie problemów

**Discord RPC nie działa**
- Upewnij się, że Discord jest uruchomiony
- Zrestartuj Nexora
- Sprawdź czy masz włączony "Activity Status" w Ustawieniach Discorda (Prywatność i bezpieczeństwo)

**AdBlocker nie blokuje reklam**
- Sprawdź czy AdBlocker jest włączony (ikona 🛡️ na pasku)
- Odśwież stronę (`Ctrl+R`)

**Import nie działa**
- Upewnij się, że zamknąłeś przeglądarkę źródłową przed importem
- Firefox: może wymagać ręcznego wskazania folderu profilu

---

## 🗺️ Plany na przyszłość

- [ ] Synchronizacja zakładek między urządzeniami
- [ ] Tryb prywatny (Incognito)
- [ ] Własne motywy kolorystyczne
- [ ] Pełny menedżer rozszerzeń z Chrome Web Store
- [ ] Panel narzędzi deweloperskich

---

## 🤝 Współpraca

Pull requesty są mile widziane! Jeśli znajdziesz błąd lub masz pomysł na nową funkcję — otwórz Issue lub wyślij PR.

## 📄 Licencja

[MIT](LICENSE) — możesz używać, modyfikować i dystrybuować.

---

*Stworzone z ❤️ przez [xAksym](https://github.com/xAksym)*