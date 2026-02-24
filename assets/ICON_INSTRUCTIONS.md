# 📂 Folder Assets - Ikony

Ten folder zawiera ikony dla twojej przeglądarki Nexora.

## 🎨 Wymagane pliki

### icon.png
- **Rozmiar:** 512x512 pikseli
- **Format:** PNG z przezroczystym tłem
- **Użycie:** Linux, Developer Portal Discord

### icon.ico (Windows)
- **Rozmiar:** 256x256 pikseli (główny)
- **Format:** ICO (multi-resolution)
- **Zawiera rozmiary:** 16x16, 32x32, 48x48, 256x256
- **Użycie:** Windows installer, taskbar

### icon.icns (macOS) - Opcjonalnie
- **Format:** ICNS
- **Użycie:** macOS aplikacja

## 🔧 Jak stworzyć ikony

### Online (najłatwiejsze):

1. **Canva** - https://canva.com
   - Wybierz "Custom size" → 512x512
   - Stwórz logo
   - Pobierz jako PNG
   - Konwertuj do ICO: https://convertio.co/png-ico/

2. **Favicon.io** - https://favicon.io
   - "PNG to ICO"
   - Upload PNG 512x512
   - Pobierz ICO

### Desktop software:

1. **GIMP** (Free)
   - Stwórz 512x512 PNG
   - Export as ICO (plugin required)

2. **Photoshop** (Paid)
   - Stwórz 512x512 PNG
   - Save as ICO (plugin required)

3. **Inkscape** (Free, SVG)
   - Stwórz wektorowe logo
   - Export do PNG 512x512

## 📥 Gdzie umieścić

```
nexora-browser/
  └── assets/
      ├── icon.png     ← Tutaj!
      ├── icon.ico     ← Tutaj!
      └── icon.icns    ← Opcjonalnie
```

## 🎯 Zalecenia designu

### Dla lepszej widoczności:
- ✅ Prosty, rozpoznawalny kształt
- ✅ Kontrastowe kolory
- ✅ Czytelne w małym rozmiarze (16x16)
- ✅ Przezroczyste tło
- ❌ Zbyt dużo szczegółów
- ❌ Cienkie linie (< 2px)
- ❌ Małe teksty

### Inspiracje:
- Chrome: Koło z kolorami
- Firefox: Lis i kula ziemska
- Brave: Lew
- Edge: Fala
- Opera: Czerwone "O"

## 🔄 Po dodaniu ikon

### Windows:
```batch
build.bat
```

### Linux:
```bash
npm run build:linux
```

### macOS:
```bash
npm run build:mac
```

## 📱 Discord Rich Presence

**WAŻNE:** Te same obrazki możesz użyć dla Discord RPC!

1. Upload `icon.png` jako `nexora_logo`
2. Stwórz ikonę globusa 512x512 jako `browsing`
3. Upload w Discord Developer Portal

Szczegóły w: **DISCORD_RPC_SETUP.md**

## 💡 Przykładowe palety kolorów

### Technologiczne:
- Niebieski: #0078d4 (Windows style)
- Fioletowy: #7c3aed (Modern)
- Turkusowy: #06b6d4 (Fresh)

### Ciemne:
- Czarny + Accent: #1e1e1e + #0078d4
- Granatowy: #1e293b
- Grafitowy: #2d2d2d

### Jasne:
- Białe + Accent: #ffffff + #f97316
- Szare: #f3f4f6

## 🎨 Generatory logo

### AI-powered (Free):
1. **Logo.com** - https://logo.com
2. **Canva AI** - https://canva.com/ai
3. **Looka** - https://looka.com

### Template-based:
1. **Flaticon** - https://flaticon.com
2. **IconFinder** - https://iconfinder.com
3. **Icons8** - https://icons8.com

## ✅ Checklist

Przed buildem sprawdź:
- [ ] icon.png jest 512x512px
- [ ] icon.ico jest multi-resolution
- [ ] Tło jest przezroczyste
- [ ] Ikona jest czytelna w 16x16
- [ ] Kolory są kontrastowe
- [ ] Pliki są w folderze assets/

## 🐛 Problemy?

### Ikona się nie zmienia po buildzie
**Rozwiązanie:**
```bash
# Usuń cache
rm -rf dist/
rm -rf out/

# Przebuduj
npm run build:win
```

### Ikona jest rozmazana
**Przyczyna:** Zbyt mały rozmiar źródłowy  
**Rozwiązanie:** Użyj minimum 512x512px

### Tło nie jest przezroczyste
**Rozwiązanie:** Zapisz jako PNG-24 z alpha channel

---

**Po dodaniu ikon możesz usunąć ten plik!**
