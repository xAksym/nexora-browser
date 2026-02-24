# 🎮 Discord Rich Presence - Szczegółowa Instrukcja

## 📋 Czym jest Rich Presence?

Discord Rich Presence pokazuje na Twoim profilu Discord co aktualnie robisz w Nexora Browser:

- 🎬 Co oglądasz na Netflix
- 🎥 Jaki film oglądasz na YouTube  
- 📺 Jaki stream oglądasz na Twitch
- 🌐 Jaką stronę przeglądasz

## 🔧 Konfiguracja krok po kroku

### Krok 1: Stwórz aplikację Discord

1. Wejdź na: **https://discord.com/developers/applications**
2. Zaloguj się na swoje konto Discord
3. Kliknij przycisk **"New Application"** (prawy górny róg)
4. Nazwij aplikację: **"Nexora Browser"**
5. Kliknij **"Create"**

### Krok 2: Skopiuj Application ID

1. W lewym menu wybierz **"General Information"**
2. Znajdź **"APPLICATION ID"**
3. Kliknij **"Copy"** obok ID
4. Zapisz ID w notatniku - będzie potrzebne!

Przykład ID: `1234567890123456789`

### Krok 3: Dodaj obrazy (Art Assets)

1. W lewym menu wybierz **"Rich Presence"** → **"Art Assets"**
2. Kliknij **"Add Image(s)"**

#### Obraz 1: Logo przeglądarki

- **Nazwa:** `nexora_logo`
- **Rozmiar:** 512x512 pikseli
- **Format:** PNG z przezroczystym tłem
- **Zawartość:** Logo Twojej przeglądarki

#### Obraz 2: Ikona przeglądania

- **Nazwa:** `browsing`
- **Rozmiar:** 512x512 pikseli  
- **Format:** PNG z przezroczystym tłem
- **Zawartość:** Ikona globusa/przeglądarki

**WAŻNE:** Nazwy muszą być dokładnie takie jak podane!

### Krok 4: Wklej ID do kodu

1. Otwórz plik **`main.js`** w edytorze (np. Notepad++)
2. Znajdź linię (około linia 11):

```javascript
const CLIENT_ID = '1471581500611756173';
```

3. Zamień `1471581500611756173` na swoje **APPLICATION ID**:

```javascript
const CLIENT_ID = '1234567890123456789'; // Twoje ID
```

4. **Zapisz plik** (Ctrl+S)

### Krok 5: Zrestartuj przeglądarkę

1. Zamknij Nexora Browser jeśli jest otwarty
2. Uruchom ponownie:

**Windows:**
```batch
start.bat
```

**Linux/macOS:**
```bash
npm start
```

### Krok 6: Sprawdź czy działa

1. Upewnij się że **Discord jest uruchomiony**
2. Otwórz dowolną stronę w Nexora
3. Sprawdź swój profil Discord
4. Powinieneś zobaczyć aktywność "Nexora Browser"

## ✅ Jak wygląda działający RPC?

### Na Netflix:

```
🎬 Nexora Browser
Oglądanie: Stranger Things S1E1
Na: netflix.com
[Oglądaj odcinek] [Pobierz Nexora]
```

### Na YouTube:

```
🎬 Nexora Browser
Oglądanie: How to code in JavaScript
Na: youtube.com
[Obejrzyj film] [Pobierz Nexora]
```

### Na innych stronach:

```
🌐 Nexora Browser
Przeglądanie: GitHub
Na: github.com
[Odwiedź stronę] [Pobierz Nexora]
```

## 🎨 Przygotowanie obrazów

### Narzędzia online:

1. **Canva** - https://canva.com
   - Wybierz "Custom size" → 512x512
   - Stwórz logo
   - Pobierz jako PNG

2. **Photopea** - https://photopea.com
   - File → New → 512x512px
   - Stwórz logo
   - File → Export as → PNG

3. **GIMP** - https://gimp.org
   - Image → New → 512x512
   - Stwórz logo
   - Export as PNG

### Wymagania obrazów:

- ✅ Rozmiar: **512x512 pikseli**
- ✅ Format: **PNG**
- ✅ Przezroczyste tło (zalecane)
- ✅ Czytelne nawet w małym rozmiarze
- ❌ Nie używaj JPG
- ❌ Nie używaj animowanych GIF

## 🔧 Zaawansowana konfiguracja

### Własne przyciski

Edytuj w `main.js` (około linia 50-80):

```javascript
// Netflix
if (domain.includes('netflix.com')) {
  buttons = [
    { 
      label: 'Oglądaj odcinek',  // ← Zmień tekst
      url: url 
    },
    { 
      label: 'Pobierz Nexora',    // ← Zmień tekst
      url: 'https://twoja-strona.com' // ← Zmień link
    }
  ];
}
```

### Własne teksty

Edytuj w `main.js`:

```javascript
const activity = {
  details: title,           // ← Pierwszy wiersz
  state: domain,            // ← Drugi wiersz
  largeImageKey: 'nexora_logo',  // ← Nazwa obrazu z Discord
  largeImageText: 'Nexora Browser', // ← Tekst po najechaniu
  smallImageKey: 'browsing',
  smallImageText: 'Przeglądanie',
  // ...
};
```

### Dodaj własne strony

Dodaj w `main.js` (po linii 60):

```javascript
else if (domain.includes('twoja-strona.com')) {
  buttons = [
    { label: 'Odwiedź', url: url },
    { label: 'Pobierz Nexora', url: 'https://...' }
  ];
}
```

## 🐛 Rozwiązywanie problemów

### Problem: "Discord RPC: Niepołączony"

**Sprawdź:**
1. Czy Discord jest uruchomiony?
2. Czy Application ID jest prawidłowe?
3. Czy zapisałeś `main.js`?
4. Czy zrestartowałeś przeglądarkę?

**Rozwiązanie:**
```bash
1. Zamknij Nexora
2. Zamknij Discord
3. Uruchom Discord
4. Poczekaj 5 sekund
5. Uruchom Nexora
```

### Problem: "Invalid Client ID"

**Przyczyna:** Źle skopiowane Application ID

**Rozwiązanie:**
1. Sprawdź `main.js` - czy ID jest w cudzysłowach?
2. ID powinno być liczbą (np. `'1234567890123456789'`)
3. Nie dodawaj spacji ani innych znaków
4. Zapisz i zrestartuj

### Problem: Obrazy się nie wyświetlają

**Przyczyna:** Źle nazwane obrazy w Discord

**Rozwiązanie:**
1. W Discord Dev Portal → Rich Presence → Art Assets
2. Sprawdź nazwy:
   - `nexora_logo` (dokładnie tak!)
   - `browsing` (dokładnie tak!)
3. Jeśli są inne - zmień w `main.js`:

```javascript
largeImageKey: 'twoja_nazwa',  // Zmień tutaj
smallImageKey: 'inna_nazwa',   // I tutaj
```

### Problem: RPC znika po chwili

**Przyczyna:** Discord czeka na aktywność

**Rozwiązanie:**
- To normalne! RPC aktualizuje się co kilka sekund
- Otwórz nową stronę - RPC się odświeży
- Jeśli nie działa wcale - sprawdź logi:
  - Otwórz DevTools (Ctrl+Shift+I)
  - Sprawdź zakładkę Console

### Problem: Przyciski nie działają

**Sprawdź:**
1. URL w przycisku jest poprawny?
2. Zaczyna się od `https://`?
3. Nie ma błędów w konsoli?

**Rozwiązanie:**
Edytuj w `main.js`:

```javascript
buttons: [
  { 
    label: 'Przycisk 1',
    url: 'https://poprawny-url.com'  // MUSI zaczynać się od https://
  }
]
```

## 📊 Testy

### Test 1: Podstawowe połączenie

1. Uruchom Discord
2. Uruchom Nexora  
3. Sprawdź pasek statusu: `🎮 Discord RPC: Połączono`

✅ **Działa** - przejdź do Testu 2  
❌ **Nie działa** - sprawdź Application ID

### Test 2: Wyświetlanie stron

1. Otwórz https://google.com
2. Sprawdź swój profil Discord
3. Powinno pokazać: "Przeglądanie: google.com"

✅ **Działa** - przejdź do Testu 3  
❌ **Nie działa** - zrestartuj obie aplikacje

### Test 3: Specjalne strony

1. Otwórz https://youtube.com
2. Sprawdź profil Discord
3. Powinieneś zobaczyć przycisk "Obejrzyj film"

✅ **Działa** - wszystko OK!  
❌ **Nie działa** - sprawdź logi w konsoli

## 💡 Wskazówki

### Prywatność

Nie chcesz pokazywać co przeglądasz?

**Opcja 1:** Wyłącz w Discord:
- Settings → Activity Privacy → Activity Status (OFF)

**Opcja 2:** Wyłącz w Nexora:
- Zamknij Discord przed uruchomieniem Nexora
- RPC się nie połączy

### Wydajność

RPC ma minimalny wpływ:
- ~5 MB RAM
- ~0.1% CPU
- Aktualizacja co 5 sekund

### Customizacja

Możesz zmienić:
- ✅ Teksty
- ✅ Przyciski
- ✅ Obrazy
- ✅ Kolory (w Discord Dev Portal)
- ✅ Czasy
- ❌ Nie możesz dodać 3+ przycisków (limit Discord)

## 📞 Pomoc

Nadal nie działa?

1. Sprawdź logi:
   - Otwórz DevTools (Ctrl+Shift+I)
   - Zakładka Console
   - Szukaj błędów "Discord" lub "RPC"

2. Sprawdź plik `main.js`:
   - Czy Application ID jest prawidłowe?
   - Czy jest w cudzysłowach?
   - Czy zapisałeś plik?

3. Pytaj na Discord/GitHub:
   - Podaj Application ID (bezpieczne)
   - Załącz screenshot błędu
   - Opisz co już próbowałeś

## 🎉 Gotowe!

Twój Discord RPC jest skonfigurowany!

**Sprawdź czy wszystko działa:**
- ✅ Discord pokazuje aktywność
- ✅ Przyciski są klikalne
- ✅ Obrazy się wyświetlają
- ✅ Tekst się zmienia gdy zmieniasz strony

**Miłego przeglądania!** 🌐
