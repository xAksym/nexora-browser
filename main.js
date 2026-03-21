const { app, BrowserWindow, ipcMain, session, shell, dialog, globalShortcut, Menu } = require('electron');
const path = require('path');
const { ElectronBlocker, Request } = require('@cliqz/adblocker-electron');
const fetch = require('cross-fetch');
const Store = require('electron-store');
const DiscordRPC = require('discord-rpc');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

const store = new Store();
let mainWindow;

// ─────────────────────────────────────────────
// KLUCZOWE: Flagi GPU/sandbox MUSZĄ być przed app.whenReady()
// Błąd SharedImageManager::ProduceSkia → wyłącz UseSkiaRenderer,
// przełącz na ANGLE (gl). Bez tego YouTube/ChatGPT = czarny ekran.
// ─────────────────────────────────────────────
// GPU flags dla Windows — bez disable-gpu (to powoduje 30fps software rendering)
// Błąd GetGpuDriverOverlayInfo / SharedImageManager → wyłącz DirectComposition overlays
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-gpu-sandbox');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('disable-direct-composition');
app.commandLine.appendSwitch('disable-features', 'DirectComposition,UseSkiaRenderer');

// Discord Rich Presence Setup
const CLIENT_ID = '1471581500611756173';
const rpc = new DiscordRPC.Client({ transport: 'ipc' });
let rpcConnected = false;
let installedExtensions = new Map();
let extensionContexts = new Map();
let rpcReconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 3;

// VPN Configuration
let vpnEnabled = false;
let currentVPNLocation = 'disabled';
let adBlockerEnabled = true;
let adsBlocked = 0;

// AdBlocker global instance
let globalBlocker = null;

let performanceData = {
  cpuUsage: 0,
  memoryUsage: 0,
  networkSpeed: 0,
  timestamp: Date.now()
};

// Download Manager
let activeDownloads = new Map();

let discordDebounceTimer = null;

// ─────────────────────────────────────────────
// POPRAWKA: User-Agent identyczny jak Chrome 124
// Dzięki temu YouTube, ChatGPT, Instagram, Facebook, TikTok działają poprawnie
// ─────────────────────────────────────────────
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function applyUserAgent(sess) {
  sess.setUserAgent(CHROME_UA);
  // Usuń nagłówki zdradzające Electron
  sess.webRequest.onBeforeSendHeaders((details, callback) => {
    // Pomiń lokalne pliki — adblocker/UA spoofing nie dotyka file://
    if (details.url.startsWith('file://')) {
      callback({ requestHeaders: details.requestHeaders });
      return;
    }
    const headers = details.requestHeaders;
    headers['User-Agent'] = CHROME_UA;
    delete headers['X-Nexora-Version'];
    headers['Sec-CH-UA'] = '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"';
    headers['Sec-CH-UA-Mobile'] = '?0';
    headers['Sec-CH-UA-Platform'] = '"Windows"';
    headers['Sec-CH-Prefers-Color-Scheme'] = 'dark';
    callback({ requestHeaders: headers });
  });
}

function setupDiscordRPC() {
  if (rpcConnected) return;

  rpc.on('ready', () => {
    console.log('Discord RPC connected');
    rpcConnected = true;
    rpcReconnectAttempts = 0;
    updateDiscordPresence({ title: 'Nexora Browser', url: 'https://www.google.com' });
    if (mainWindow) mainWindow.webContents.send('discord-status', { connected: true });
  });

  rpc.on('disconnected', () => {
    console.log('Discord RPC disconnected');
    rpcConnected = false;
    if (mainWindow) mainWindow.webContents.send('discord-status', { connected: false });

    if (rpcReconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      rpcReconnectAttempts++;
      console.log(`[RPC] Reconnect attempt ${rpcReconnectAttempts}/${MAX_RECONNECT_ATTEMPTS} in 10s...`);
      setTimeout(() => {
        try {
          rpc.login({ clientId: CLIENT_ID }).catch(err => {
            console.error('[RPC] Reconnect login failed:', err);
          });
        } catch(e) {
          console.error('[RPC] Reconnect error:', e);
        }
      }, 10000);
    } else {
      console.log('[RPC] Max reconnect attempts reached, giving up');
    }
  });

  rpc.login({ clientId: CLIENT_ID }).catch(err => {
    console.error('Discord RPC login failed:', err);
    rpcConnected = false;
  });
}

function updateDiscordPresence(data) {
  if (!rpcConnected || !rpc) return;
  
  try {
    const url = data.url || '';
    let title = data.title || 'Przeglądanie';
    const mediaInfo = data.mediaInfo || {};
    
    if (title) {
      title = title.replace(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/gi, '[Email ukryty]');
      title = title.replace(/\([^)]*@[^)]*\)/g, '(Email ukryty)');
      if (title.includes('| Messenger')) title = 'Messenger';
      title = title.replace(/\(\d+\)\s+[^@]+@[^\s]+\s+-\s+/g, '');
      if (title.includes('| Facebook')) {
        const parts = title.split('|');
        title = parts[parts.length - 1].trim();
      }
    }
    
    if (!url || url.includes('newtab.html') || url.startsWith('file://')) return;
    
    let domain = 'Strona główna';
    let state = 'Przegląda internet';
    let buttons = [];
    let details = title.substring(0, 128);
    let smallImageKey = 'browsing';
    let smallImageText = 'Przeglądanie';
    let timestamps = {};
    
    try {
      const urlObj = new URL(url);
      domain = urlObj.hostname.replace('www.', '');
      
      if (domain.includes('netflix.com')) {
        buttons = [
          { label: '▶️ Oglądaj na Netflix', url: url },
          { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
        ];
        if (mediaInfo.season && mediaInfo.episode) {
          state = `Sezon ${mediaInfo.season}, odcinek ${mediaInfo.episode}`;
          details = mediaInfo.episodeTitle || title;
        } else {
          state = 'Ogląda Netflix';
        }
        if (mediaInfo.currentTime !== undefined && mediaInfo.duration > 0) {
          const now = Math.floor(Date.now() / 1000);
          timestamps = { start: now - mediaInfo.currentTime, end: now + (mediaInfo.duration - mediaInfo.currentTime) };
        }
        smallImageKey = mediaInfo.isPlaying ? 'playing' : (mediaInfo.isPaused ? 'paused' : 'browsing');
        smallImageText = mediaInfo.isPlaying ? 'Odtwarza' : 'Wstrzymano';
        
      } else if (domain.includes('youtube.com') || domain.includes('youtu.be')) {
        buttons = [
          { label: '▶️ Zobacz film', url: url },
          { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
        ];
        state = mediaInfo.channelName ? `Kanał: ${mediaInfo.channelName}` : 'Ogląda YouTube';
        if (mediaInfo.currentTime !== undefined && mediaInfo.duration > 0) {
          const now = Math.floor(Date.now() / 1000);
          timestamps = { start: now - mediaInfo.currentTime, end: now + (mediaInfo.duration - mediaInfo.currentTime) };
        }
        smallImageKey = mediaInfo.isPlaying ? 'playing' : (mediaInfo.isPaused ? 'paused' : 'browsing');
        smallImageText = mediaInfo.isPlaying ? 'Odtwarza' : 'Wstrzymano';
        
      } else if (domain.includes('twitch.tv')) {
        buttons = [
          { label: '📺 Oglądaj stream', url: url },
          { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
        ];
        state = mediaInfo.streamerName ? `Ogląda: ${mediaInfo.streamerName}` : 'Ogląda Twitch';
        smallImageKey = mediaInfo.isLive ? 'live' : 'browsing';
        smallImageText = mediaInfo.isLive ? '🔴 NA ŻYWO' : 'Przeglądanie';
        
      } else if (domain.includes('spotify.com')) {
        buttons = [
          { label: '🎵 Słuchaj na Spotify', url: url },
          { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
        ];
        if (mediaInfo.artist && mediaInfo.track) {
          details = mediaInfo.track;
          state = `Wykonawca: ${mediaInfo.artist}`;
        } else {
          state = 'Słucha muzyki';
        }
        smallImageKey = mediaInfo.isPlaying ? 'playing' : 'paused';
        smallImageText = mediaInfo.isPlaying ? 'Odtwarza' : 'Wstrzymano';
        
      } else {
        if (url.startsWith('https://') || url.startsWith('http://')) {
          buttons = [
            { label: '🔗 Odwiedź stronę', url: url },
            { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
          ];
          state = `Przegląda ${domain}`;
        } else {
          buttons = [{ label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }];
          state = 'Przegląda internet';
        }
      }
    } catch (e) {
      buttons = [{ label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }];
      state = 'Przegląda internet';
    }
    
    let largeImageKey = 'browser_icon';
    let largeImageText = 'Nexora Browser';
    if (domain.includes('youtube.com') || domain.includes('youtu.be')) { largeImageKey = 'youtube'; largeImageText = 'YouTube'; }
    else if (domain.includes('netflix.com')) { largeImageKey = 'netflix'; largeImageText = 'Netflix'; }
    else if (domain.includes('spotify.com')) { largeImageKey = 'spotify'; largeImageText = 'Spotify'; }
    else if (domain.includes('twitch.tv')) { largeImageKey = 'twitch'; largeImageText = 'Twitch'; }

    const activity = {
      details: details,
      state: state.substring(0, 128),
      largeImageKey,
      largeImageText,
      smallImageKey,
      smallImageText,
      instance: false,
      buttons: buttons.length > 0 ? buttons.slice(0, 2).map(b => ({ ...b, url: b.url.substring(0, 512) })) : undefined,
      timestamps: (timestamps.start && timestamps.end) ? timestamps : { start: Math.floor(Date.now() / 1000) }
    };
    
    if (discordDebounceTimer) clearTimeout(discordDebounceTimer);
    discordDebounceTimer = setTimeout(() => {
      discordDebounceTimer = null;
      if (!rpcConnected) return;
      rpc.setActivity(activity).catch(err => {
        console.error('[RPC] Failed to set Discord activity:', err);
        if (err.message && err.message.includes('socket')) rpcConnected = false;
      });
    }, 500);
  } catch (error) {
    console.error('[RPC] Error updating Discord presence:', error);
  }
}

function clearDiscordPresence() {
  if (!rpcConnected || !rpc) return;
  try {
    rpc.clearActivity().catch(err => console.error('Failed to clear Discord activity:', err));
  } catch (error) {
    console.error('Error clearing Discord presence:', error);
  }
}

// ─────────────────────────────────────────────
// POPRAWKA: RAM NaN — getProcessMemoryInfo() jest async, trzeba await
// ─────────────────────────────────────────────
async function updatePerformanceData() {
  if (!mainWindow) return;
  
  try {
    const usage = process.getCPUUsage();
    // POPRAWKA: await — bez tego zwraca Promise zamiast liczby → NaN
    const mem = await process.getProcessMemoryInfo();
    
    // private jest w KB → dzielimy przez 1024 → MB
    const memMB = mem && mem.private ? Math.round(mem.private / 1024) : 0;
    
    performanceData = {
      cpuUsage: parseFloat(usage.percentCPUUsage.toFixed(1)),
      memoryUsage: memMB,
      networkSpeed: 0,
      timestamp: Date.now()
    };
    
    mainWindow.webContents.send('performance-update', performanceData);
  } catch (error) {
    console.error('[PERF] Error updating performance:', error);
  }
}

// Co 2 sekundy
setInterval(updatePerformanceData, 2000);

// AdBlocker Setup
// Domeny których adblocker nie powinien blokować
const WHITELIST_DOMAINS = [
  'youtube.com','youtu.be','ytimg.com','googlevideo.com','yt3.ggpht.com','yt3.googleusercontent.com',
  'chatgpt.com','openai.com','oaistatic.com','oaiusercontent.com','auth0.com',
  'instagram.com','cdninstagram.com','fbcdn.net',
  'facebook.com','fbsbx.com','facebook.net',
  'tiktok.com','tiktokcdn.com','tiktokv.com','tiktokcdn-us.com','musical.ly',
  'twitter.com','x.com','twimg.com','t.co',
  'netflix.com','nflxvideo.net','nflximg.net','nflxext.com',
  'spotify.com','scdn.co','spotifycdn.com','pscdn.co',
  'twitch.tv','jtvnw.net','twitchsvc.net','twitchapps.com',
  'reddit.com','redd.it','redditmedia.com','reddituploads.com','reddstatic.com',
  'discord.com','discordapp.com','discordapp.net','discord.gg',
  'google.com','googleapis.com','gstatic.com','googleusercontent.com',
  'amazon.com','primevideo.com',
  'notion.so','claude.ai','anthropic.com',
];

function isWhitelisted(url) {
  try {
    const hostname = new URL(url).hostname;
    return WHITELIST_DOMAINS.some(d => hostname === d || hostname.endsWith('.' + d));
  } catch { return false; }
}

// Własny handler blokowania — rejestrujemy go zamiast enableBlockingInSession.
// Dzięki temu mamy pełną kontrolę: whitelist sprawdzamy PRZED adblockerem.
function registerBlockingHandler(sess) {
  sess.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    // Nigdy nie blokuj lokalnych plików
    if (details.url.startsWith('file://') || details.url.startsWith('devtools://')) {
      callback({ cancel: false });
      return;
    }

    // Jeśli adblocker wyłączony — przepuść wszystko
    if (!adBlockerEnabled || !globalBlocker) {
      callback({ cancel: false });
      return;
    }

    // Jeśli domena na whiteliście — przepuść bez sprawdzania
    if (isWhitelisted(details.url)) {
      callback({ cancel: false });
      return;
    }

    // Sprawdź czy adblocker chce zablokować
    try {
      const request = Request.fromRawDetails({
        url: details.url,
        sourceUrl: details.referrer || details.url,
        type: details.resourceType || 'other',
      });
      const { match } = globalBlocker.match(request);
      if (match) {
        adsBlocked++;
        store.set('ads-blocked-total', store.get('ads-blocked-total', 0) + 1);
        if (mainWindow) mainWindow.webContents.send('ad-blocked', adsBlocked);
        callback({ cancel: true });
      } else {
        callback({ cancel: false });
      }
    } catch (e) {
      callback({ cancel: false });
    }
  });
}

async function setupAdBlocker() {
  try {
    globalBlocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch);

    if (adBlockerEnabled) {
      registerBlockingHandler(session.defaultSession);
      const persistSession = session.fromPartition('persist:main');
      registerBlockingHandler(persistSession);
    }

    console.log('AdBlocker enabled');
    return true;
  } catch (error) {
    console.error('AdBlocker setup failed:', error);
    return false;
  }
}

function toggleAdBlocker(enabled) {
  // Nasz registerBlockingHandler sprawdza flagę adBlockerEnabled dynamicznie,
  // więc wystarczy zmienić flagę — handler sam się dostosuje bez re-rejestracji.
  adBlockerEnabled = enabled;
  store.set('adblocker-enabled', enabled);
  if (mainWindow) {
    mainWindow.webContents.send('adblocker-status', { enabled, blocked: adsBlocked });
  }
  return true;
}

// VPN Functions
function enableVPN(location) {
  vpnEnabled = true;
  currentVPNLocation = location;
  const proxyConfig = getVPNProxyConfig(location);
  if (proxyConfig) {
    session.defaultSession.setProxy({ proxyRules: proxyConfig }).then(() => {
      store.set('vpn-location', location);
      store.set('vpn-enabled', true);
      if (mainWindow) mainWindow.webContents.send('vpn-status', { enabled: true, location });
    }).catch(err => console.error('VPN setup failed:', err));
  }
  return true;
}

function disableVPN() {
  vpnEnabled = false;
  currentVPNLocation = 'disabled';
  session.defaultSession.setProxy({ proxyRules: '' }).then(() => {
    store.set('vpn-enabled', false);
    if (mainWindow) mainWindow.webContents.send('vpn-status', { enabled: false, location: 'disabled' });
  });
  return true;
}

function getVPNProxyConfig(location) {
  const vpnServers = {
    'usa': 'socks5://us-proxy.nexora-vpn.com:1080',
    'uk': 'socks5://uk-proxy.nexora-vpn.com:1080',
    'germany': 'socks5://de-proxy.nexora-vpn.com:1080',
    'japan': 'socks5://jp-proxy.nexora-vpn.com:1080',
    'poland': 'socks5://pl-proxy.nexora-vpn.com:1080',
    'brazil': 'socks5://br-proxy.nexora-vpn.com:1080',
    'canada': 'socks5://ca-proxy.nexora-vpn.com:1080',
    'australia': 'socks5://au-proxy.nexora-vpn.com:1080',
    'france': 'socks5://fr-proxy.nexora-vpn.com:1080',
    'netherlands': 'socks5://nl-proxy.nexora-vpn.com:1080'
  };
  return vpnServers[location] || null;
}

function setupExtensionSystem() {
  const extensions = store.get('installed-extensions', []);
  extensions.forEach(ext => { if (ext.enabled) loadExtension(ext); });
}

function loadExtension(extensionData) {
  try {
    const extPath = path.join(app.getPath('userData'), 'Extensions', extensionData.id);
    if (!fs.existsSync(extPath)) return false;
    
    const manifest = JSON.parse(fs.readFileSync(path.join(extPath, 'manifest.json'), 'utf8'));
    
    if (manifest.content_scripts) {
      manifest.content_scripts.forEach(script => {
        session.defaultSession.webRequest.onBeforeRequest({ urls: script.matches || [] }, (details, callback) => {
          if (mainWindow) {
            mainWindow.webContents.send('inject-extension', {
              extensionId: extensionData.id,
              scripts: (script.js || []).map(f => path.join(extPath, f)),
              styles: (script.css || []).map(f => path.join(extPath, f))
            });
          }
          callback({});
        });
      });
    }
    
    installedExtensions.set(extensionData.id, { ...extensionData, manifest, path: extPath });
    return true;
  } catch (error) {
    console.error('Error loading extension:', error);
    return false;
  }
}

function unloadExtension(extensionId) {
  installedExtensions.delete(extensionId);
  extensionContexts.delete(extensionId);
  const extensions = store.get('installed-extensions', []);
  store.set('installed-extensions', extensions.filter(e => e.id !== extensionId));
  return true;
}

async function installExtensionFromCRX(crxPath) {
  try {
    const extensionId = 'ext_' + Date.now();
    const extPath = path.join(app.getPath('userData'), 'Extensions', extensionId);
    if (!fs.existsSync(extPath)) fs.mkdirSync(extPath, { recursive: true });
    
    const extension = { id: extensionId, name: 'Nowe rozszerzenie', version: '1.0.0', enabled: true, installDate: Date.now() };
    const extensions = store.get('installed-extensions', []);
    extensions.push(extension);
    store.set('installed-extensions', extensions);
    loadExtension(extension);
    return { success: true, extension };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// Encryption
function encryptPassword(password, masterPassword) {
  const key = crypto.scryptSync(masterPassword, 'salt', 32);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  let encrypted = cipher.update(password, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

function decryptPassword(encrypted, masterPassword) {
  const parts = encrypted.split(':');
  const iv = Buffer.from(parts[0], 'hex');
  const key = crypto.scryptSync(masterPassword, 'salt', 32);
  const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
  let decrypted = decipher.update(parts[1], 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

// Browser Data Import
function getBrowserPath(browser) {
  const homedir = os.homedir();
  const platform = process.platform;
  const paths = {
    brave: {
      win32: path.join(homedir, 'AppData', 'Local', 'BraveSoftware', 'Brave-Browser', 'User Data'),
      darwin: path.join(homedir, 'Library', 'Application Support', 'BraveSoftware', 'Brave-Browser'),
      linux: path.join(homedir, '.config', 'BraveSoftware', 'Brave-Browser')
    },
    chrome: {
      win32: path.join(homedir, 'AppData', 'Local', 'Google', 'Chrome', 'User Data'),
      darwin: path.join(homedir, 'Library', 'Application Support', 'Google', 'Chrome'),
      linux: path.join(homedir, '.config', 'google-chrome')
    },
    firefox: {
      win32: path.join(homedir, 'AppData', 'Roaming', 'Mozilla', 'Firefox', 'Profiles'),
      darwin: path.join(homedir, 'Library', 'Application Support', 'Firefox', 'Profiles'),
      linux: path.join(homedir, '.mozilla', 'firefox')
    }
  };
  return paths[browser]?.[platform];
}

function importBrowserData(browser) {
  try {
    const browserPath = getBrowserPath(browser);
    if (!browserPath || !fs.existsSync(browserPath)) {
      return { success: false, message: `Nie znaleziono ${browser} na tym komputerze`, debug: `Ścieżka: ${browserPath}` };
    }

    let defaultProfile = null;
    if (browser === 'firefox') {
      defaultProfile = fs.readdirSync(browserPath).find(f => f.endsWith('.default-release') || f.endsWith('.default'));
    } else {
      for (const c of ['Default', 'Profile 1', 'Profile 2']) {
        const cp = path.join(browserPath, c);
        if (fs.existsSync(cp) && (fs.existsSync(path.join(cp, 'Bookmarks')) || fs.existsSync(path.join(cp, 'History')))) {
          defaultProfile = c; break;
        }
      }
      if (!defaultProfile) defaultProfile = 'Default';
    }

    if (!defaultProfile) return { success: false, message: 'Nie znaleziono profilu domyślnego' };

    const profilePath = path.join(browserPath, defaultProfile);
    if (!fs.existsSync(profilePath)) return { success: false, message: `Profil "${defaultProfile}" nie istnieje` };

    let bookmarksImported = 0, cookiesImported = 0, loginDataImported = 0, historyImported = 0;

    // Zakładki
    const bookmarksPath = path.join(profilePath, 'Bookmarks');
    if (fs.existsSync(bookmarksPath)) {
      try {
        const bookmarksData = JSON.parse(fs.readFileSync(bookmarksPath, 'utf8'));
        const existingBookmarks = store.get('user-bookmarks', []);
        const existingUrls = new Set(existingBookmarks.map(b => b.url));
        function extractBookmarks(node, arr = []) {
          if (node.type === 'url') arr.push({ id: Date.now() + Math.random(), url: node.url, title: node.name, timestamp: Date.now(), imported: true, source: browser });
          else if (node.children) node.children.forEach(c => extractBookmarks(c, arr));
          return arr;
        }
        const imported = [];
        if (bookmarksData.roots) Object.values(bookmarksData.roots).forEach(r => extractBookmarks(r, imported));
        const newBm = imported.filter(b => !existingUrls.has(b.url));
        bookmarksImported = newBm.length;
        store.set('user-bookmarks', [...existingBookmarks, ...newBm]);
      } catch(e) {}
    }

    // Cookies
    const srcCookies = [path.join(profilePath, 'Network', 'Cookies'), path.join(profilePath, 'Cookies')].find(p => fs.existsSync(p));
    if (srcCookies) {
      try {
        const nexDir = path.join(app.getPath('userData'), 'Network');
        if (!fs.existsSync(nexDir)) fs.mkdirSync(nexDir, { recursive: true });
        fs.copyFileSync(srcCookies, path.join(nexDir, 'Cookies'));
        cookiesImported = 1;
      } catch(e) {}
    }

    // Login Data
    const loginDataPath = path.join(profilePath, 'Login Data');
    if (fs.existsSync(loginDataPath)) {
      try {
        fs.copyFileSync(loginDataPath, path.join(app.getPath('userData'), 'Login Data'));
        loginDataImported = 1;
        const jp = loginDataPath + '-journal';
        if (fs.existsSync(jp)) fs.copyFileSync(jp, path.join(app.getPath('userData'), 'Login Data-journal'));
      } catch(e) {}
    }

    // Historia
    const historyPath = path.join(profilePath, 'History');
    if (fs.existsSync(historyPath)) {
      try {
        fs.copyFileSync(historyPath, path.join(app.getPath('userData'), 'History'));
        historyImported = 1;
      } catch(e) {}
    }

    return { success: true, message: `Zaimportowano dane z ${browser}`, stats: { bookmarks: bookmarksImported, cookies: cookiesImported, loginData: loginDataImported, history: historyImported } };
  } catch (error) {
    return { success: false, message: 'Błąd podczas importu: ' + error.message };
  }
}

// Session Management
function saveSession() {
  try {
    if (mainWindow) mainWindow.webContents.send('save-session-request');
    return true;
  } catch(e) { return false; }
}

function restoreSession() {
  try {
    const sess = store.get('session');
    if (sess && mainWindow) setTimeout(() => mainWindow.webContents.send('restore-session', sess), 1000);
  } catch(e) {}
}

// Download Manager
function setupDownloadManager() {
  session.defaultSession.on('will-download', (event, item) => {
    const fileName = item.getFilename();
    const totalBytes = item.getTotalBytes();
    const downloadId = Date.now().toString();
    const downloadPath = path.join(app.getPath('downloads'), fileName);
    item.setSavePath(downloadPath);
    
    const downloadInfo = { id: downloadId, filename: fileName, path: downloadPath, totalBytes, receivedBytes: 0, progress: 0, state: 'progressing', startTime: Date.now() };
    activeDownloads.set(downloadId, downloadInfo);
    if (mainWindow) mainWindow.webContents.send('download-started', downloadInfo);
    
    item.on('updated', (e, state) => {
      if (state === 'interrupted') downloadInfo.state = 'interrupted';
      else if (state === 'progressing') {
        if (item.isPaused()) downloadInfo.state = 'paused';
        else {
          downloadInfo.receivedBytes = item.getReceivedBytes();
          downloadInfo.progress = (downloadInfo.receivedBytes / downloadInfo.totalBytes) * 100;
          downloadInfo.state = 'progressing';
        }
      }
      if (mainWindow) mainWindow.webContents.send('download-progress', downloadInfo);
    });
    
    item.once('done', (e, state) => {
      if (state === 'completed') {
        downloadInfo.state = 'completed'; downloadInfo.progress = 100;
        const history = store.get('download-history', []);
        history.unshift({ ...downloadInfo, endTime: Date.now() });
        store.set('download-history', history.slice(0, 100));
        activeDownloads.delete(downloadId);
        if (mainWindow) mainWindow.webContents.send('download-completed', downloadInfo);
      } else {
        downloadInfo.state = state;
        activeDownloads.delete(downloadId);
        if (mainWindow) mainWindow.webContents.send('download-failed', downloadInfo);
      }
    });
  });
}

// ─────────────────────────────────────────────
// GŁÓWNE OKNO
// ─────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    frame: false,
    autoHideMenuBar: true,
    backgroundColor: '#1e1e1e',
    title: '',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webviewTag: true,
      enableRemoteModule: true,
      // UWAGA: partition NIE powinno być w BrowserWindow webPreferences
      // bo to nadpisuje sesję webview i blokuje ich renderowanie
      webSecurity: false,
      allowRunningInsecureContent: true,
      backgroundThrottling: false
    },
    icon: path.join(__dirname, 'assets', 'icon.png')
  });

  mainWindow.loadFile('index.html');

  // Nowe okna → nowa karta
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (mainWindow) mainWindow.webContents.send('open-in-new-tab', url);
    return { action: 'deny' };
  });

  app.on('browser-window-created', (event, win) => {
    if (win === mainWindow) return;
    win.webContents.once('did-navigate', (e, url) => {
      if (url && url !== 'about:blank' && !url.startsWith('devtools://')) {
        if (mainWindow) mainWindow.webContents.send('open-in-new-tab', url);
        win.close();
      }
    });
    setTimeout(() => {
      try { const url = win.webContents.getURL(); if (!url || url === 'about:blank') win.destroy(); } catch(e) {}
    }, 500);
  });

  // ─────────────────────────────────────────────
  // POPRAWKA Mouse4/Mouse5: before-input-event działa tylko gdy focus jest
  // w BrowserWindow, nie w webview. Dodajemy obsługę przez usingMouseEventFlags.
  // W Electron przyciski boczne myszy mają button=3 (back) i button=4 (forward)
  // ale before-input-event nie łapie kliknięć myszy — trzeba użyć globalShortcut
  // lub przechwycić przez webContents input events na poziomie app.
  // Najlepsza metoda: rejestracja przez app.on('browser-window-focused') + 
  // nasłuchiwanie 'input-event' na każdym webContents webview.
  // ─────────────────────────────────────────────

  // Mouse4/Mouse5 gdy focus w głównym oknie (nie w webview)
  mainWindow.webContents.on('input-event', (event, inputEvent) => {
    if (inputEvent.type === 'mouseDown') {
      if (inputEvent.button === 3) {
        event.preventDefault();
        mainWindow.webContents.send('mouse-navigate', 'back');
      } else if (inputEvent.button === 4) {
        event.preventDefault();
        mainWindow.webContents.send('mouse-navigate', 'forward');
      }
    }
  });

  // ─────────────────────────────────────────────
  // SKRÓTY KLAWISZOWE (globalShortcut) — backup dla skrótów systemowych
  // Główne skróty obsługiwane są w renderer.js przez keydown
  // Tu tylko te które mogą być przechwycone przez system
  // ─────────────────────────────────────────────
  globalShortcut.register('CommandOrControl+Shift+P', () => {
    if (mainWindow) mainWindow.webContents.send('open-passwords');
  });
  
  globalShortcut.register('CommandOrControl+Shift+G', () => {
    if (mainWindow) mainWindow.webContents.send('toggle-vpn');
  });
  
  globalShortcut.register('CommandOrControl+Shift+E', () => {
    if (mainWindow) mainWindow.webContents.send('open-extensions');
  });

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.setTitle('');
    setTimeout(() => {
      checkDefaultBrowser();
      mainWindow.webContents.send('vpn-status', { enabled: vpnEnabled, location: currentVPNLocation });
      mainWindow.webContents.send('adblocker-status', { enabled: adBlockerEnabled, blocked: adsBlocked });
    }, 1000);
    setTimeout(() => restoreSession(), 500);
  });

  mainWindow.on('maximize', () => mainWindow.webContents.send('window-maximized'));
  mainWindow.on('unmaximize', () => mainWindow.webContents.send('window-unmaximized'));
  mainWindow.on('close', () => saveSession());

  mainWindow.on('closed', () => {
    clearDiscordPresence();
    globalShortcut.unregisterAll();
    setTimeout(() => {
      if (rpc && rpcConnected) rpc.destroy();
      mainWindow = null;
    }, 1000);
  });

  setupDownloadManager();
  setupExtensionSystem();
}

// ─────────────────────────────────────────────
// POPRAWKA: Mouse4/Mouse5 gdy focus jest wewnątrz webview
// Webview jest osobnym procesem — musimy przechwycić zdarzenia przez
// webview 'ipc-message' lub przez 'input-event' na webContents webview.
// Robimy to przez nasłuchiwanie 'did-attach-webview' na mainWindow.webContents
// ─────────────────────────────────────────────
function setupWebviewMouseButtons() {
  if (!mainWindow) return;
  
  mainWindow.webContents.on('did-attach-webview', (event, webContents) => {
    webContents.on('input-event', (evt, inputEvent) => {
      if (inputEvent.type === 'mouseDown') {
        if (inputEvent.button === 3) {
          evt.preventDefault();
          mainWindow.webContents.send('mouse-navigate', 'back');
        } else if (inputEvent.button === 4) {
          evt.preventDefault();
          mainWindow.webContents.send('mouse-navigate', 'forward');
        }
      }
    });
  });
}

function checkDefaultBrowser() {
  const isDefault = app.isDefaultProtocolClient('http') && app.isDefaultProtocolClient('https');
  if (mainWindow) mainWindow.webContents.send('default-browser-status', isDefault);
  return isDefault;
}

function setAsDefaultBrowser() {
  try {
    if (process.platform === 'win32') {
      const { exec } = require('child_process');
      const httpSet = app.setAsDefaultProtocolClient('http');
      const httpsSet = app.setAsDefaultProtocolClient('https');
      if (httpSet && httpsSet) return true;
      exec('start ms-settings:defaultapps', (err) => {
        if (err) exec('control /name Microsoft.DefaultPrograms /page pageDefaultProgram', () => {});
      });
      if (mainWindow) mainWindow.webContents.send('show-notification', { message: 'Otwarto Ustawienia Windows.', type: 'info' });
      return false;
    } else {
      return app.setAsDefaultProtocolClient('http') && app.setAsDefaultProtocolClient('https');
    }
  } catch(e) { return false; }
}

// ─────────────────────────────────────────────
// IPC HANDLERS
// ─────────────────────────────────────────────
ipcMain.on('get-media-info', (event) => {
  if (!mainWindow) return;
  mainWindow.webContents.executeJavaScript('window.electronMediaInfo || {}')
    .then(info => event.reply('media-info-result', info))
    .catch(() => event.reply('media-info-result', {}));
});

ipcMain.on('performance-request', (event) => {
  event.reply('performance-update', performanceData);
});

ipcMain.on('update-discord', (event, data) => updateDiscordPresence(data));
ipcMain.on('window-minimize', () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.on('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) mainWindow.unmaximize(); else mainWindow.maximize();
  }
});
ipcMain.on('window-close', () => { if (mainWindow) mainWindow.close(); });
ipcMain.on('import-browser', (event, browser) => { event.reply('import-result', importBrowserData(browser)); });
ipcMain.on('set-default-browser', (event) => { event.reply('default-browser-set', setAsDefaultBrowser()); });

ipcMain.on('restart-app', () => { app.relaunch(); app.exit(0); });

ipcMain.on('save-session', (event, sessionData) => {
  try { store.set('session', sessionData); } catch(e) {}
});

ipcMain.on('get-history', (event) => {
  try { event.reply('history-data', store.get('history', [])); } catch(e) { event.reply('history-data', []); }
});

ipcMain.on('add-to-history', (event, entry) => {
  try {
    const history = store.get('history', []);
    const filtered = history.filter(h => h.url !== entry.url);
    filtered.unshift({ ...entry, timestamp: Date.now() });
    store.set('history', filtered.slice(0, 1000));
  } catch(e) {}
});

ipcMain.on('clear-history', (event) => {
  try { store.set('history', []); event.reply('history-cleared'); } catch(e) {}
});

ipcMain.on('get-bookmarks', (event) => {
  try { event.reply('bookmarks-data', store.get('user-bookmarks', [])); } catch(e) { event.reply('bookmarks-data', []); }
});

ipcMain.on('add-bookmark', (event, bookmark) => {
  try {
    const bookmarks = store.get('user-bookmarks', []);
    bookmarks.push({ ...bookmark, id: Date.now(), timestamp: Date.now() });
    store.set('user-bookmarks', bookmarks);
    event.reply('bookmark-added', true);
  } catch(e) { event.reply('bookmark-added', false); }
});

ipcMain.on('remove-bookmark', (event, bookmarkId) => {
  try {
    store.set('user-bookmarks', store.get('user-bookmarks', []).filter(b => b.id !== bookmarkId));
    event.reply('bookmark-removed', true);
  } catch(e) { event.reply('bookmark-removed', false); }
});

ipcMain.on('get-settings', (event) => {
  try {
    event.reply('settings-data', store.get('user-settings', {
      defaultZoom: 0.9, theme: 'dark', searchEngine: 'google', homepage: 'newtab.html',
      downloadPath: app.getPath('downloads'), adBlocker: true, discordRPC: true,
      autoSaveSession: true, vpnEnabled: false, vpnLocation: 'disabled'
    }));
  } catch(e) {}
});

ipcMain.on('save-settings', (event, settings) => {
  try { store.set('user-settings', settings); event.reply('settings-saved', true); } catch(e) { event.reply('settings-saved', false); }
});

ipcMain.on('enable-vpn', (event, location) => { event.reply('vpn-enabled', enableVPN(location)); });
ipcMain.on('disable-vpn', (event) => { event.reply('vpn-disabled', disableVPN()); });
ipcMain.on('get-vpn-status', (event) => { event.reply('vpn-status', { enabled: vpnEnabled, location: currentVPNLocation }); });
ipcMain.on('toggle-adblocker', (event, enabled) => { toggleAdBlocker(enabled); });
ipcMain.on('get-adblocker-stats', (event) => {
  event.reply('adblocker-stats', { enabled: adBlockerEnabled, blocked: adsBlocked, total: store.get('ads-blocked-total', 0) });
});

ipcMain.on('save-password', (event, data) => {
  try {
    const encrypted = encryptPassword(data.password, data.masterPassword);
    const passwords = store.get('passwords', []);
    passwords.push({ id: Date.now(), url: data.url, username: data.username, password: encrypted, createdAt: Date.now() });
    store.set('passwords', passwords);
    event.reply('password-saved', true);
  } catch(e) { event.reply('password-saved', false); }
});

ipcMain.on('get-passwords', (event) => {
  try { event.reply('passwords-data', store.get('passwords', [])); } catch(e) { event.reply('passwords-data', []); }
});

ipcMain.on('decrypt-password', (event, data) => {
  try {
    event.reply('password-decrypted', { id: data.id, password: decryptPassword(data.encrypted, data.masterPassword) });
  } catch(e) { event.reply('password-decrypted', { id: data.id, password: null }); }
});

ipcMain.on('get-downloads', (event) => {
  event.reply('downloads-data', { active: Array.from(activeDownloads.values()), history: store.get('download-history', []) });
});

ipcMain.on('open-download', (event, p) => { shell.openPath(p); });
ipcMain.on('show-in-folder', (event, p) => { shell.showItemInFolder(p); });

ipcMain.on('install-extension', async (event, crxPath) => {
  event.reply('extension-installed', await installExtensionFromCRX(crxPath));
});

ipcMain.on('uninstall-extension', (event, extensionId) => {
  event.reply('extension-uninstalled', unloadExtension(extensionId));
});

ipcMain.on('get-extensions', (event) => {
  event.reply('extensions-data', store.get('installed-extensions', []));
});

ipcMain.on('toggle-extension', (event, data) => {
  try {
    const extensions = store.get('installed-extensions', []);
    const idx = extensions.findIndex(e => e.id === data.extensionId);
    if (idx !== -1) {
      extensions[idx].enabled = data.enabled;
      store.set('installed-extensions', extensions);
      if (data.enabled) loadExtension(extensions[idx]); else unloadExtension(data.extensionId);
      event.reply('extension-toggled', true);
    }
  } catch(e) { event.reply('extension-toggled', false); }
});

// ─────────────────────────────────────────────
// APP READY
// ─────────────────────────────────────────────
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);

  if (process.platform === 'win32') {
    try { app.setAppUserModelId('com.nexora.browser'); } catch(e) {}
  }

  // POPRAWKA: Deklaruj persistSession wcześniej (potrzebne dla onHeadersReceived)
  const persistSession = session.fromPartition('persist:main');

  // POPRAWKA: Wyłącz CSP który blokuje niektóre strony
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    if (details.url.startsWith('file://')) { callback({}); return; }
    const headers = details.responseHeaders || {};
    delete headers['x-frame-options'];
    delete headers['X-Frame-Options'];
    callback({ responseHeaders: headers });
  });
  persistSession.webRequest.onHeadersReceived((details, callback) => {
    if (details.url.startsWith('file://')) { callback({}); return; }
    const headers = details.responseHeaders || {};
    delete headers['x-frame-options'];
    delete headers['X-Frame-Options'];
    callback({ responseHeaders: headers });
  });

  await setupAdBlocker();

  // KLUCZOWA POPRAWKA: applyUserAgent MUSI być PO setupAdBlocker()!
  // ElectronBlocker.enableBlockingInSession() rejestruje własny onBeforeSendHeaders,
  // który zastępuje poprzednio ustawiony listener. Jeśli UA spoofing jest ustawiony
  // przed adblockerem, adblocker go nadpisuje → YouTube/ChatGPT/Instagram/Facebook
  // widzą prawdziwy User-Agent Elektrona i odmawiają załadowania strony.
  applyUserAgent(session.defaultSession);
  applyUserAgent(persistSession);
  createWindow();
  setupWebviewMouseButtons();

  setTimeout(() => setupDiscordRPC(), 2000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  clearDiscordPresence();
  globalShortcut.unregisterAll();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  clearDiscordPresence();
  setTimeout(() => { if (rpc && rpcConnected) rpc.destroy(); }, 1000);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (rpc && rpcConnected) {
    try { rpc.clearActivity(); rpc.destroy(); } catch(e) {}
  }
});