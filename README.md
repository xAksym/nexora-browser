# 🌐 Nexora Browser

> Nowoczesna przeglądarka zbudowana na Electron — szybka, prywatna i zintegrowana z Discordem.

![Electron](https://img.shields.io/badge/Electron-Latest-47848F?logo=electron)
![Version](https://img.shields.io/badge/Version-1.2.1-purple)
![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-blue)
![License](https://img.shields.io/badge/License-MIT-green)

---

## 📥 Pobieranie

Pobierz najnowszą wersję z zakładki **[Releases](https://github.com/xAksym/nexora-browser/releases)**.

1. Pobierz `Nexora Browser Setup.exe`
2. Uruchom instalator
3. Gotowe!

---

## ✨ Co oferuje Nexora?

### 🛡️ Wbudowany AdBlocker
Blokuje reklamy i trackery automatycznie od pierwszego uruchomienia. Licznik zablokowanych reklam widoczny jest na górnym pasku. Możesz go włączyć/wyłączyć w Ustawieniach → Prywatność.

Popularne strony (YouTube, ChatGPT, Instagram, Facebook i inne) są automatycznie wykluczane z blokowania, żeby działały poprawnie.

### 🎮 Discord Rich Presence
Nexora automatycznie pokazuje na Discordzie co teraz robisz — bez żadnej konfiguracji. Obsługiwane platformy z pełnym Rich Presence:

| Platforma | Co jest widoczne |
|-----------|-----------------|
| **YouTube** | Tytuł filmu, kanał, pasek postępu |
| **Netflix** | Tytuł serialu, sezon/odcinek, pasek postępu |
| **Twitch** | Nazwa streamera, status live |
| **Spotify** | Tytuł utworu, wykonawca |
| Inne strony | Nazwa domeny |

> 🔒 Prywatność: emaile, nazwy z Messengera i Facebooka są automatycznie ukrywane.

### 📑 Zarządzanie kartami
Otwieraj wiele kart jednocześnie, grupuj je w foldery (przycisk ⊞ obok kart) i przełączaj się między nimi skrótami klawiszowymi. Sesja jest zapisywana — po restarcie wróci dokładnie tam, gdzie skończyłeś. Zamknięte karty możesz przywrócić przez `Ctrl+Shift+T`.

### 🔒 Menedżer haseł
Zapisuj i zarządzaj hasłami bezpośrednio w przeglądarce. Hasła są szyfrowane lokalnie algorytmem AES-256.

### 📥 Menadżer pobierania
Śledź pobierane pliki w czasie rzeczywistym. Otwórz pobrany plik lub pokaż go w folderze jednym kliknięciem.

### 🧩 Rozszerzenia (CRX)
Instaluj rozszerzenia w formacie `.crx` (Chrome/Brave). Przycisk 🧩 na pasku narzędzi.

### 📸 Screenshot
Zrób zrzut ekranu wybranego obszaru, widocznej części lub całej strony. Skrót: `Ctrl+Shift+S`.

### ⚡ Monitor wydajności
Przycisk ⚡ na pasku pokazuje aktualne zużycie CPU i pamięci RAM. Skrót: `F10`.

---

## 📥 Import danych z innych przeglądarek

Przenosisz się z innej przeglądarki? Importuj zakładki i ustawienia w kilka sekund.

1. **Zamknij** przeglądarkę, z której importujesz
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
| `Ctrl+Shift+T` | Przywróć zamkniętą kartę |
| `Ctrl+Tab` | Następna karta |
| `Ctrl+Shift+Tab` | Poprzednia karta |
| `Ctrl+1–8` | Przejdź do karty N |
| `Ctrl+R` / `F5` | Odśwież stronę |
| `Ctrl+Shift+R` / `Shift+F5` | Odśwież bez cache |
| `Ctrl+L` / `F6` | Zaznacz pasek adresu |
| `Ctrl+D` | Dodaj zakładkę |
| `Ctrl+H` | Historia |
| `Ctrl+J` | Pobrane pliki |
| `Ctrl+Shift+S` | Screenshot |
| `Ctrl+Shift+E` | Rozszerzenia |
| `Ctrl+Shift+B` | Zakładki |
| `Ctrl+Shift+P` | Menedżer haseł |
| `Ctrl+Shift+G` | VPN |
| `Ctrl++` / `Ctrl+-` | Zoom + / – |
| `Ctrl+0` | Resetuj zoom |
| `F10` | Monitor wydajności |
| `F12` | DevTools |
| `Alt+←` / `Mouse4` | Wstecz |
| `Alt+→` / `Mouse5` | Dalej |

---

## 🛠️ Uruchamianie ze źródła

```bash
# Sklonuj repozytorium
git clone https://github.com/xAksym/nexora-browser.git
cd nexora-browser

# Zainstaluj zależności
npm install

# Uruchom
npm start

# Zbuduj instalator
npm run build
```

**Wymagania:** Node.js 18+ oraz npm.

---

## 🐛 Rozwiązywanie problemów

**YouTube / ChatGPT / Instagram się nie ładują**
- Upewnij się, że używasz wersji 1.2.1+
- Jeśli problem nadal występuje, spróbuj wyłączyć AdBlocker tymczasowo (ikona 🛡️)

**Discord RPC nie działa**
- Upewnij się, że Discord jest uruchomiony przed otwarciem Nexory
- Zrestartuj Nexora
- Sprawdź czy masz włączony "Activity Status" w Ustawieniach Discorda → Prywatność i bezpieczeństwo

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

## 📋 Changelog

### v1.2.1
- Naprawiono ładowanie YouTube, ChatGPT, Instagram, Facebook, TikTok i innych popularnych stron
- Naprawiono czarny ekran spowodowany błędem GPU DirectComposition
- Adblocker z whitelistą — blokuje reklamy ale nie psuje stron
- Własne przyciski okna (minimize/maximize/close) zamiast natywnego paska Windows
- Naprawiono Discord RPC crash przy długich URLach
- Pełny zestaw skrótów klawiszowych jak w Chrome
- Naprawiono wyświetlanie RAM w monitorze wydajności

### v1.2.0
- Dodano paginację skrótów na stronie nowej karty
- Dodano grupy kart
- Dodano monitor wydajności (CPU/RAM)
- Dodano obsługę Mouse4/Mouse5 (przyciski boczne myszy)

---

## 🤝 Współpraca

Pull requesty są mile widziane! Jeśli znajdziesz błąd lub masz pomysł na nową funkcję — otwórz Issue lub wyślij PR.

## 📄 Licencja

[MIT](LICENSE) — możesz używać, modyfikować i dystrybuować.

---

*Stworzone z ❤️ przez [xAksym](https://github.com/xAksym)*