const { app, BrowserWindow, ipcMain, session, shell, dialog, globalShortcut, Menu } = require('electron');
const path = require('path');
const { ElectronBlocker } = require('@cliqz/adblocker-electron');
const fetch = require('cross-fetch');
const Store = require('electron-store');
const DiscordRPC = require('discord-rpc');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

const store = new Store();
let mainWindow;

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
  lastUpdate: Date.now()
};

// Download Manager
let activeDownloads = new Map();

function setupDiscordRPC() {
  rpc.on('ready', () => {
    console.log('Discord RPC connected');
    rpcConnected = true;
    rpcReconnectAttempts = 0;
    updateDiscordPresence({
      title: 'Nexora Browser',
      url: 'https://www.google.com'
    });
    
    if (mainWindow) {
      mainWindow.webContents.send('discord-status', { connected: true });
    }
  });

  rpc.on('disconnected', () => {
    console.log('Discord RPC disconnected');
    rpcConnected = false;
    
    if (rpcReconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      rpcReconnectAttempts++;
      setTimeout(() => {
        setupDiscordRPC();
      }, 5000);
    }
  });

  rpc.login({ clientId: CLIENT_ID }).catch(err => {
    console.error('Discord RPC login failed:', err);
    rpcConnected = false;
  });
}

function updateDiscordPresence(data) {
  if (!rpcConnected || !rpc) {
    console.log('[RPC] Not connected, skipping update');
    return;
  }
  
  try {
    const url = data.url || '';
    let title = data.title || 'Przeglądanie';
    const mediaInfo = data.mediaInfo || {}; // NOWE: Media info
    
    // Ukryj emaile i nazwy osób w Discord details
    if (title) {
      // Emaile
      title = title.replace(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/gi, '[Email ukryty]');
      title = title.replace(/\([^)]*@[^)]*\)/g, '(Email ukryty)');
      
      // Messenger: "Klamka nike pro | Messenger" → "Messenger"
      if (title.includes('| Messenger')) {
        title = 'Messenger';
      }
      
      // Gmail: "(3) email@gmail.com - Gmail" → "Gmail"
      title = title.replace(/\(\d+\)\s+[^@]+@[^\s]+\s+-\s+/g, '');
      
      // Facebook: "Imię | Facebook" → "Facebook"
      if (title.includes('| Facebook')) {
        const parts = title.split('|');
        title = parts[parts.length - 1].trim();
      }
    }
    
    if (!url || url.includes('newtab.html') || url.startsWith('file://')) {
      console.log('[RPC] Skipping internal page:', url);
      return;
    }
    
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
      
      // NETFLIX - Rich presence z info o serialu
      if (domain.includes('netflix.com')) {
        buttons = [
          { label: '▶️ Oglądaj na Netflix', url: url },
          { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
        ];
        
        // NOWE: Info o odcinku i sezonie
        if (mediaInfo.season && mediaInfo.episode) {
          state = `Sezon ${mediaInfo.season}, odcinek ${mediaInfo.episode}`;
          details = mediaInfo.episodeTitle || title;
        } else {
          state = 'Ogląda Netflix';
        }
        
        // Timestamps (Discord wymaga SEKUND!)
        if (mediaInfo.currentTime !== undefined && mediaInfo.duration > 0) {
          const now = Math.floor(Date.now() / 1000);
          const elapsed = mediaInfo.currentTime;
          const remaining = mediaInfo.duration - mediaInfo.currentTime;
          
          timestamps = {
            start: now - elapsed,
            end: now + remaining
          };
        }
        
        // NOWE: Small image dla stanu odtwarzania
        if (mediaInfo.isPlaying) {
          smallImageKey = 'playing';
          smallImageText = 'Odtwarza';
        } else if (mediaInfo.isPaused) {
          smallImageKey = 'paused';
          smallImageText = 'Wstrzymano';
        }
        
      // YOUTUBE - Rich presence z info o filmie
      } else if (domain.includes('youtube.com') || domain.includes('youtu.be')) {
        buttons = [
          { label: '▶️ Zobacz film', url: url },
          { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
        ];
        
        // State - zawsze kanał jeśli jest
        if (mediaInfo.channelName) {
          state = `Kanał: ${mediaInfo.channelName}`;
        } else {
          state = 'Ogląda YouTube';
        }
        
        // Timestamps (Discord wymaga SEKUND nie milisekund!)
        if (mediaInfo.currentTime !== undefined && mediaInfo.duration > 0) {
          const now = Math.floor(Date.now() / 1000);  // Sekundy!
          const elapsed = mediaInfo.currentTime;
          const remaining = mediaInfo.duration - mediaInfo.currentTime;
          
          timestamps = {
            start: now - elapsed,
            end: now + remaining
          };
          
          console.log('[RPC YT] Timestamps:', {
            currentTime: mediaInfo.currentTime,
            duration: mediaInfo.duration,
            start: timestamps.start,
            end: timestamps.end
          });
        }
        
        // NOWE: Stan odtwarzania
        if (mediaInfo.isPlaying) {
          smallImageKey = 'playing';
          smallImageText = 'Odtwarza';
        } else if (mediaInfo.isPaused) {
          smallImageKey = 'paused';
          smallImageText = 'Wstrzymano';
        }
        
      } else if (domain.includes('twitch.tv')) {
        buttons = [
          { label: '📺 Oglądaj stream', url: url },
          { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
        ];
        state = 'Ogląda Twitch';
        
        if (mediaInfo.streamerName) {
          state = `Ogląda: ${mediaInfo.streamerName}`;
        }
        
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
        
        if (mediaInfo.isPlaying) {
          smallImageKey = 'playing';
          smallImageText = 'Odtwarza';
        } else {
          smallImageKey = 'paused';
          smallImageText = 'Wstrzymano';
        }
      } else {
        if (url.startsWith('https://') || url.startsWith('http://')) {
          buttons = [
            { label: '🔗 Odwiedź stronę', url: url },
            { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
          ];
          state = `Przegląda ${domain}`;
        } else {
          buttons = [
            { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
          ];
          state = 'Przegląda internet';
        }
      }
    } catch (e) {
      console.log('[RPC] URL parse error:', e.message);
      buttons = [
        { label: '🌐 Pobierz Nexora', url: 'https://github.com/nexora-browser' }
      ];
      state = 'Przegląda internet';
    }
    
    let largeImageKey = 'browser_icon';
    let largeImageText = 'Nexora Browser';
    if (domain.includes('youtube.com') || domain.includes('youtu.be')) {
      largeImageKey = 'youtube'; largeImageText = 'YouTube';
    } else if (domain.includes('netflix.com')) {
      largeImageKey = 'netflix'; largeImageText = 'Netflix';
    } else if (domain.includes('spotify.com')) {
      largeImageKey = 'spotify'; largeImageText = 'Spotify';
    } else if (domain.includes('twitch.tv')) {
      largeImageKey = 'twitch'; largeImageText = 'Twitch';
    }
    const activity = {
      details: details,
      state: state.substring(0, 128),
      largeImageKey: largeImageKey,
      largeImageText: largeImageText,
      smallImageKey: smallImageKey,
      smallImageText: smallImageText,
      instance: false,
      buttons: buttons.length > 0 ? buttons.slice(0, 2) : undefined
    };
    
    // Dodaj timestamps jako obiekt (dla progress bara)
    if (timestamps.start && timestamps.end) {
      activity.timestamps = {
        start: timestamps.start,
        end: timestamps.end
      };
    } else {
      // Dla stron bez media - pokaż od kiedy przeglądasz
      activity.timestamps = {
        start: Math.floor(Date.now() / 1000)
      };
    }
    
    console.log('[RPC] Setting activity:', {
      details: activity.details,
      state: activity.state,
      timestamps: activity.timestamps
    });
    
    // Debounce - czekaj 300ms (zmniejsza spam do Discord)
    if (updateDiscordPresence.debounceTimer) {
      clearTimeout(updateDiscordPresence.debounceTimer);
    }
    updateDiscordPresence.debounceTimer = setTimeout(() => {
      rpc.setActivity(activity).then(() => {
        console.log('[RPC] Activity set successfully');
      }).catch(err => {
        console.error('[RPC] Failed to set Discord activity:', err);
      });
    }, 300);
  } catch (error) {
    console.error('[RPC] Error updating Discord presence:', error);
  }
}

function clearDiscordPresence() {
  if (!rpcConnected || !rpc) return;
  
  try {
    rpc.clearActivity().then(() => {
      console.log('Discord presence cleared');
    }).catch(err => {
      console.error('Failed to clear Discord activity:', err);
    });
  } catch (error) {
    console.error('Error clearing Discord presence:', error);
  }
}

function updatePerformanceData() {
  if (!mainWindow) return;
  
  try {
    const usage = process.getCPUUsage();
    const mem = process.getProcessMemoryInfo();
    
    performanceData = {
      cpuUsage: usage.percentCPUUsage.toFixed(1),
      memoryUsage: Math.round(mem.private / 1024), // KB to MB
      networkSpeed: 0, // TODO: Implement network tracking
      timestamp: Date.now()
    };
    
    // Wyślij do renderer
    mainWindow.webContents.send('performance-update', performanceData);
  } catch (error) {
    console.error('[PERF] Error updating performance:', error);
  }
}

// Start performance monitoring - co 2 sekundy
setInterval(updatePerformanceData, 2000);


function injectMediaTracker(webview) {
  const injectionCode = `
    (function() {
      // Track Netflix
      if (window.location.hostname.includes('netflix.com')) {
        const observer = new MutationObserver(() => {
          const videoElement = document.querySelector('video');
          if (videoElement) {
            const mediaInfo = {
              isPlaying: !videoElement.paused,
              isPaused: videoElement.paused,
              currentTime: videoElement.currentTime,
              duration: videoElement.duration
            };
            
            // Extract season/episode from URL or page
            const match = window.location.pathname.match(/watch\\/(\\d+)/);
            const titleElement = document.querySelector('[data-uia="video-title"]');
            
            if (titleElement) {
              const text = titleElement.textContent;
              const seasonMatch = text.match(/S(\\d+):E(\\d+)/i) || text.match(/Season\\s+(\\d+).*Episode\\s+(\\d+)/i);
              if (seasonMatch) {
                mediaInfo.season = seasonMatch[1];
                mediaInfo.episode = seasonMatch[2];
                mediaInfo.episodeTitle = text;
              }
            }
            
            window.electronMediaInfo = mediaInfo;
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
      
      // Track YouTube
      if (window.location.hostname.includes('youtube.com')) {
        const observer = new MutationObserver(() => {
          const videoElement = document.querySelector('video');
          if (videoElement) {
            const mediaInfo = {
              isPlaying: !videoElement.paused,
              isPaused: videoElement.paused,
              currentTime: videoElement.currentTime,
              duration: videoElement.duration
            };
            
            const channelElement = document.querySelector('#channel-name a');
            if (channelElement) {
              mediaInfo.channelName = channelElement.textContent.trim();
            }
            
            window.electronMediaInfo = mediaInfo;
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
    })();
  `;
  
  webview.executeJavaScript(injectionCode);
}

// AdBlocker Setup
async function setupAdBlocker() {
  try {
    globalBlocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch);
    
    globalBlocker.on('request-blocked', () => {
      adsBlocked++;
      store.set('ads-blocked-total', store.get('ads-blocked-total', 0) + 1);
      if (mainWindow) {
        mainWindow.webContents.send('ad-blocked', adsBlocked);
      }
    });
    
    if (adBlockerEnabled) {
      globalBlocker.enableBlockingInSession(session.defaultSession);
    }
    console.log('AdBlocker enabled');
    
    return true;
  } catch (error) {
    console.error('AdBlocker setup failed:', error);
    return false;
  }
}

function toggleAdBlocker(enabled) {
  adBlockerEnabled = enabled;
  store.set('adblocker-enabled', enabled);
  
  // Faktycznie włącz/wyłącz blokowanie w sesji
  if (globalBlocker) {
    try {
      if (enabled) {
        globalBlocker.enableBlockingInSession(session.defaultSession);
        console.log('[AdBlocker] Blocking ENABLED');
      } else {
        globalBlocker.disableBlockingInSession(session.defaultSession);
        console.log('[AdBlocker] Blocking DISABLED');
      }
    } catch (e) {
      console.error('[AdBlocker] Toggle error:', e);
    }
  }
  
  if (mainWindow) {
    mainWindow.webContents.send('adblocker-status', { 
      enabled: enabled,
      blocked: adsBlocked
    });
  }
  
  return true;
}

// VPN Functions
function enableVPN(location) {
  vpnEnabled = true;
  currentVPNLocation = location;
  
  const proxyConfig = getVPNProxyConfig(location);
  
  if (proxyConfig) {
    session.defaultSession.setProxy({
      proxyRules: proxyConfig
    }).then(() => {
      console.log('VPN enabled:', location);
      store.set('vpn-location', location);
      store.set('vpn-enabled', true);
      
      if (mainWindow) {
        mainWindow.webContents.send('vpn-status', { 
          enabled: true, 
          location: location 
        });
      }
    }).catch(err => {
      console.error('VPN setup failed:', err);
    });
  }
  
  return true;
}

function disableVPN() {
  vpnEnabled = false;
  currentVPNLocation = 'disabled';
  
  session.defaultSession.setProxy({
    proxyRules: ''
  }).then(() => {
    console.log('VPN disabled');
    store.set('vpn-enabled', false);
    
    if (mainWindow) {
      mainWindow.webContents.send('vpn-status', { 
        enabled: false, 
        location: 'disabled' 
      });
    }
  });
  
  return true;
}

function getVPNProxyConfig(location) {
  // VPN serwery (w prawdziwej implementacji użyj prawdziwych serwerów)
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
  
  extensions.forEach(ext => {
    if (ext.enabled) {
      loadExtension(ext);
    }
  });
}

function loadExtension(extensionData) {
  try {
    const extPath = path.join(app.getPath('userData'), 'Extensions', extensionData.id);
    
    if (!fs.existsSync(extPath)) {
      console.error('Extension path not found:', extPath);
      return false;
    }
    
    const manifestPath = path.join(extPath, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    
    if (manifest.content_scripts) {
      manifest.content_scripts.forEach(script => {
        const matches = script.matches || [];
        const js = script.js || [];
        const css = script.css || [];
        
        session.defaultSession.webRequest.onBeforeRequest({ urls: matches }, (details, callback) => {
          if (mainWindow) {
            mainWindow.webContents.send('inject-extension', {
              extensionId: extensionData.id,
              scripts: js.map(file => path.join(extPath, file)),
              styles: css.map(file => path.join(extPath, file))
            });
          }
          callback({});
        });
      });
    }
    
    if (manifest.background) {
      const bgScript = manifest.background.service_worker || manifest.background.scripts?.[0];
      if (bgScript) {
        const bgPath = path.join(extPath, bgScript);
        if (fs.existsSync(bgPath)) {
          const extContext = {
            id: extensionData.id,
            manifest: manifest,
            path: extPath
          };
          extensionContexts.set(extensionData.id, extContext);
        }
      }
    }
    
    installedExtensions.set(extensionData.id, {
      ...extensionData,
      manifest: manifest,
      path: extPath
    });
    
    console.log('Extension loaded:', extensionData.name);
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
  const filtered = extensions.filter(e => e.id !== extensionId);
  store.set('installed-extensions', filtered);
  
  return true;
}

async function installExtensionFromCRX(crxPath) {
  try {
    const extensionId = 'ext_' + Date.now();
    const extPath = path.join(app.getPath('userData'), 'Extensions', extensionId);
    
    if (!fs.existsSync(extPath)) {
      fs.mkdirSync(extPath, { recursive: true });
    }
    
    const extension = {
      id: extensionId,
      name: 'Nowe rozszerzenie',
      version: '1.0.0',
      enabled: true,
      installDate: Date.now()
    };
    
    const extensions = store.get('installed-extensions', []);
    extensions.push(extension);
    store.set('installed-extensions', extensions);
    
    loadExtension(extension);
    
    return {
      success: true,
      extension: extension
    };
  } catch (error) {
    console.error('Extension installation failed:', error);
    return {
      success: false,
      error: error.message
    };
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
  const encryptedText = parts[1];
  
  const key = crypto.scryptSync(masterPassword, 'salt', 32);
  const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
  
  let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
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
    console.log(`[IMPORT] Szukam ${browser} w:`, browserPath);
    
    if (!browserPath || !fs.existsSync(browserPath)) {
      return {
        success: false,
        message: `Nie znaleziono ${browser} na tym komputerze`,
        debug: `Ścieżka: ${browserPath}`
      };
    }
    
    const defaultProfile = browser === 'firefox' ? 
      fs.readdirSync(browserPath).find(f => f.endsWith('.default-release') || f.endsWith('.default')) :
      'Default';
    
    if (!defaultProfile) {
      return {
        success: false,
        message: 'Nie znaleziono profilu domyślnego'
      };
    }
    
    const profilePath = path.join(browserPath, defaultProfile);
    console.log(`[IMPORT] Profil znaleziony:`, profilePath);
    
    // Import zakładek
    let bookmarksImported = 0;
    const bookmarksPath = path.join(profilePath, 'Bookmarks');
    console.log(`[IMPORT] Sprawdzam zakładki:`, bookmarksPath);
    
    if (fs.existsSync(bookmarksPath)) {
      try {
        const bookmarksData = JSON.parse(fs.readFileSync(bookmarksPath, 'utf8'));
        const existingBookmarks = store.get('user-bookmarks', []);
        
        function extractBookmarks(node, bookmarks = []) {
          if (node.type === 'url') {
            bookmarks.push({
              id: Date.now() + Math.random(),
              url: node.url,
              title: node.name,
              timestamp: Date.now(),
              imported: true,
              source: browser
            });
          } else if (node.children) {
            node.children.forEach(child => extractBookmarks(child, bookmarks));
          }
          return bookmarks;
        }
        
        const importedBookmarks = [];
        if (bookmarksData.roots) {
          Object.values(bookmarksData.roots).forEach(root => {
            extractBookmarks(root, importedBookmarks);
          });
        }
        
        bookmarksImported = importedBookmarks.length;
        store.set('user-bookmarks', [...existingBookmarks, ...importedBookmarks]);
        console.log(`[IMPORT] Zaimportowano ${bookmarksImported} zakładek`);
      } catch (err) {
        console.error('[IMPORT] Bookmarks import error:', err);
      }
    } else {
      console.log('[IMPORT] Plik Bookmarks nie istnieje');
    }
    
    // NOWE: Import cookies i Login Data - NAPRAWIONE
    let cookiesImported = 0;
    let loginDataImported = 0;
    
    // Ścieżki do sprawdzenia
    const cookiesPath = path.join(profilePath, 'Cookies');
    const networkCookiesPath = path.join(profilePath, 'Network', 'Cookies');
    const loginDataPath = path.join(profilePath, 'Login Data');
    
    console.log(`[IMPORT] Sprawdzam Cookies:`, cookiesPath);
    console.log(`[IMPORT] Sprawdzam Network/Cookies:`, networkCookiesPath);
    console.log(`[IMPORT] Sprawdzam Login Data:`, loginDataPath);
    
    // Import Cookies - NAPRAWIONE
    let sourceCookiesPath = null;
    if (fs.existsSync(cookiesPath)) {
      sourceCookiesPath = cookiesPath;
    } else if (fs.existsSync(networkCookiesPath)) {
      sourceCookiesPath = networkCookiesPath;
    }
    
    if (sourceCookiesPath) {
      try {
        const nexoraNetworkDir = path.join(app.getPath('userData'), 'Network');
        const nexoraCookiesPath = path.join(nexoraNetworkDir, 'Cookies');
        
        console.log(`[IMPORT] Tworzę folder Network:`, nexoraNetworkDir);
        
        // WAŻNE: Utwórz folder Network PRZED kopiowaniem
        if (!fs.existsSync(nexoraNetworkDir)) {
          fs.mkdirSync(nexoraNetworkDir, { recursive: true });
          console.log(`[IMPORT] Folder Network utworzony`);
        } else {
          console.log(`[IMPORT] Folder Network już istnieje`);
        }
        
        // Sprawdź czy źródłowy plik jest dostępny
        try {
          fs.accessSync(sourceCookiesPath, fs.constants.R_OK);
          console.log(`[IMPORT] Plik źródłowy Cookies jest dostępny`);
        } catch (accessErr) {
          throw new Error(`Brak dostępu do pliku Cookies: ${accessErr.message}`);
        }
        
        // Skopiuj cookies - ZAWSZE nadpisuj dla świeżych danych
        fs.copyFileSync(sourceCookiesPath, nexoraCookiesPath);
        cookiesImported = 1;
        console.log(`[IMPORT] Cookies skopiowane z:`, sourceCookiesPath);
        console.log(`[IMPORT] Cookies skopiowane do:`, nexoraCookiesPath);
      } catch (err) {
        console.error('[IMPORT] Cookies import error:', err);
        console.error('[IMPORT] Cookies import failed - ale kontynuuję z Login Data');
      }
    } else {
      console.log('[IMPORT] Plik Cookies nie istnieje');
    }
    
    // Import Login Data
    if (fs.existsSync(loginDataPath)) {
      try {
        const nexoraLoginPath = path.join(app.getPath('userData'), 'Login Data');
        
        // Skopiuj Login Data - ZAWSZE nadpisuj
        fs.copyFileSync(loginDataPath, nexoraLoginPath);
        loginDataImported = 1;
        console.log(`[IMPORT] Login Data skopiowane z:`, loginDataPath);
        console.log(`[IMPORT] Login Data skopiowane do:`, nexoraLoginPath);
        
        // Skopiuj także Login Data-journal jeśli istnieje
        const journalPath = loginDataPath + '-journal';
        if (fs.existsSync(journalPath)) {
          fs.copyFileSync(journalPath, nexoraLoginPath + '-journal');
          console.log('[IMPORT] Login Data-journal skopiowane');
        }
      } catch (err) {
        console.error('[IMPORT] Login Data import error:', err);
      }
    } else {
      console.log('[IMPORT] Plik Login Data nie istnieje');
    }
    
    // Import historii
    let historyImported = 0;
    const historyPath = path.join(profilePath, 'History');
    console.log(`[IMPORT] Sprawdzam History:`, historyPath);
    
    if (fs.existsSync(historyPath)) {
      try {
        const nexoraHistoryPath = path.join(app.getPath('userData'), 'History');
        fs.copyFileSync(historyPath, nexoraHistoryPath);
        historyImported = 1;
        console.log(`[IMPORT] History skopiowane`);
      } catch (err) {
        console.error('[IMPORT] History import error:', err);
      }
    } else {
      console.log('[IMPORT] Plik History nie istnieje');
    }
    
    return {
      success: true,
      message: `Zaimportowano dane z ${browser}`,
      stats: {
        bookmarks: bookmarksImported,
        cookies: cookiesImported,
        loginData: loginDataImported,
        history: historyImported
      }
    };
    
  } catch (error) {
    console.error('[IMPORT] Import error:', error);
    return {
      success: false,
      message: 'Błąd podczas importu: ' + error.message
    };
  }
}

// Session Management
function saveSession() {
  try {
    const sessions = store.get('saved-sessions', []);
    
    if (mainWindow) {
      mainWindow.webContents.send('save-session-request');
    }
    
    return true;
  } catch (error) {
    console.error('Session save error:', error);
    return false;
  }
}

function restoreSession() {
  try {
    const session = store.get('session');
    
    if (session && mainWindow) {
      setTimeout(() => {
        mainWindow.webContents.send('restore-session', session);
      }, 1000);
    }
  } catch (error) {
    console.error('Session restore error:', error);
  }
}

// Download Manager
function setupDownloadManager() {
  session.defaultSession.on('will-download', (event, item, webContents) => {
    const fileName = item.getFilename();
    const totalBytes = item.getTotalBytes();
    const downloadId = Date.now().toString();
    
    const downloadPath = path.join(app.getPath('downloads'), fileName);
    item.setSavePath(downloadPath);
    
    const downloadInfo = {
      id: downloadId,
      filename: fileName,
      path: downloadPath,
      totalBytes: totalBytes,
      receivedBytes: 0,
      progress: 0,
      state: 'progressing',
      startTime: Date.now()
    };
    
    activeDownloads.set(downloadId, downloadInfo);
    
    if (mainWindow) {
      mainWindow.webContents.send('download-started', downloadInfo);
    }
    
    item.on('updated', (event, state) => {
      if (state === 'interrupted') {
        downloadInfo.state = 'interrupted';
      } else if (state === 'progressing') {
        if (item.isPaused()) {
          downloadInfo.state = 'paused';
        } else {
          downloadInfo.receivedBytes = item.getReceivedBytes();
          downloadInfo.progress = (downloadInfo.receivedBytes / downloadInfo.totalBytes) * 100;
          downloadInfo.state = 'progressing';
        }
      }
      
      if (mainWindow) {
        mainWindow.webContents.send('download-progress', downloadInfo);
      }
    });
    
    item.once('done', (event, state) => {
      if (state === 'completed') {
        downloadInfo.state = 'completed';
        downloadInfo.progress = 100;
        
        const history = store.get('download-history', []);
        history.unshift({
          ...downloadInfo,
          endTime: Date.now()
        });
        store.set('download-history', history.slice(0, 100));
        
        activeDownloads.delete(downloadId);
        
        if (mainWindow) {
          mainWindow.webContents.send('download-completed', downloadInfo);
        }
      } else {
        downloadInfo.state = state;
        activeDownloads.delete(downloadId);
        
        if (mainWindow) {
          mainWindow.webContents.send('download-failed', downloadInfo);
        }
      }
    });
  });
}

// Window Creation
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    frame: true,
    titleBarStyle: 'default',
    autoHideMenuBar: true,
    backgroundColor: '#1e1e1e',
    title: '',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webviewTag: true,
      enableRemoteModule: true,
      partition: 'persist:main'
    },
    icon: path.join(__dirname, 'assets', 'icon.png')
  });

  mainWindow.loadFile('index.html');
  
  // Globalne skróty klawiszowe
  globalShortcut.register('CommandOrControl+Shift+P', () => {
    if (mainWindow) {
      mainWindow.webContents.send('open-passwords');
    }
  });
  
  globalShortcut.register('CommandOrControl+Shift+G', () => {
    if (mainWindow) {
      mainWindow.webContents.send('toggle-vpn');
    }
  });
  
  globalShortcut.register('CommandOrControl+J', () => {
    if (mainWindow) {
      mainWindow.webContents.send('open-downloads');
    }
  });
  
  globalShortcut.register('CommandOrControl+Shift+E', () => {
    if (mainWindow) {
      mainWindow.webContents.send('open-extensions');
    }
  });
  
  mainWindow.webContents.on('did-finish-load', () => {
    // Ustaw pusty tytuł - żeby nie było "Nexora Browser" w pasku
    mainWindow.setTitle('');
    setTimeout(() => {
      checkDefaultBrowser();
      
      // Wyślij początkowy status VPN i AdBlocker
      mainWindow.webContents.send('vpn-status', {
        enabled: vpnEnabled,
        location: currentVPNLocation
      });
      
      mainWindow.webContents.send('adblocker-status', {
        enabled: adBlockerEnabled,
        blocked: adsBlocked
      });
    }, 1000);
    
    setTimeout(() => {
      restoreSession();
    }, 500);
  });

  mainWindow.on('maximize', () => {
    mainWindow.webContents.send('window-maximized');
  });

  mainWindow.on('unmaximize', () => {
    mainWindow.webContents.send('window-unmaximized');
  });

  mainWindow.on('close', (e) => {
    saveSession();
  });

  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    details.requestHeaders['Sec-CH-Prefers-Color-Scheme'] = 'dark';
    callback({ requestHeaders: details.requestHeaders });
  });

  mainWindow.on('closed', () => {
    clearDiscordPresence();
    
    // Wyrejestruj skróty
    globalShortcut.unregisterAll();
    
    setTimeout(() => {
      if (rpc && rpcConnected) {
        rpc.destroy();
      }
      mainWindow = null;
    }, 1000);
  });
  
  setupDownloadManager();
  setupExtensionSystem();
}

function checkDefaultBrowser() {
  const isDefault = app.isDefaultProtocolClient('http') && app.isDefaultProtocolClient('https');
  
  if (mainWindow) {
    mainWindow.webContents.send('default-browser-status', isDefault);
  }
  
  return isDefault;
}

function setAsDefaultBrowser() {
  try {
    const httpSet = app.setAsDefaultProtocolClient('http');
    const httpsSet = app.setAsDefaultProtocolClient('https');
    
    if (httpSet && httpsSet) {
      console.log('Nexora set as default browser');
      return true;
    } else {
      console.error('Failed to set as default browser');
      return false;
    }
  } catch (error) {
    console.error('Error setting default browser:', error);
    return false;
  }
}

ipcMain.on('get-media-info', (event) => {
  const webview = mainWindow.webContents;
  webview.executeJavaScript('window.electronMediaInfo || {}')
    .then(mediaInfo => {
      event.reply('media-info-result', mediaInfo);
    })
    .catch(err => {
      console.error('[MEDIA] Error getting media info:', err);
      event.reply('media-info-result', {});
    });
});

ipcMain.on('performance-request', (event) => {
  event.reply('performance-update', performanceData);
});

ipcMain.on('restart-app', () => {
  app.relaunch();
  app.exit(0);
});

// IPC Handlers
ipcMain.on('update-discord', (event, data) => {
  updateDiscordPresence(data);
});

ipcMain.on('window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.on('window-close', () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.on('import-browser', (event, browser) => {
  const result = importBrowserData(browser);
  event.reply('import-result', result);
});

ipcMain.on('set-default-browser', (event) => {
  const success = setAsDefaultBrowser();
  event.reply('default-browser-set', success);
});

ipcMain.on('restart-app', () => {
  app.relaunch();
  app.quit();
});

ipcMain.on('save-session', (event, sessionData) => {
  try {
    store.set('session', sessionData);
  } catch (error) {
    console.error('Error saving session:', error);
  }
});

ipcMain.on('get-history', (event) => {
  try {
    const history = store.get('history', []);
    event.reply('history-data', history);
  } catch (error) {
    event.reply('history-data', []);
  }
});

ipcMain.on('add-to-history', (event, entry) => {
  try {
    const history = store.get('history', []);
    const filtered = history.filter(h => h.url !== entry.url);
    filtered.unshift({ ...entry, timestamp: Date.now() });
    store.set('history', filtered.slice(0, 1000));
  } catch (error) {
    console.error('Error adding to history:', error);
  }
});

ipcMain.on('clear-history', (event) => {
  try {
    store.set('history', []);
    event.reply('history-cleared');
  } catch (error) {
    console.error('Error clearing history:', error);
  }
});

ipcMain.on('get-bookmarks', (event) => {
  try {
    const bookmarks = store.get('user-bookmarks', []);
    event.reply('bookmarks-data', bookmarks);
  } catch (error) {
    event.reply('bookmarks-data', []);
  }
});

ipcMain.on('add-bookmark', (event, bookmark) => {
  try {
    const bookmarks = store.get('user-bookmarks', []);
    bookmarks.push({ ...bookmark, id: Date.now(), timestamp: Date.now() });
    store.set('user-bookmarks', bookmarks);
    event.reply('bookmark-added', true);
  } catch (error) {
    event.reply('bookmark-added', false);
  }
});

ipcMain.on('remove-bookmark', (event, bookmarkId) => {
  try {
    const bookmarks = store.get('user-bookmarks', []);
    store.set('user-bookmarks', bookmarks.filter(b => b.id !== bookmarkId));
    event.reply('bookmark-removed', true);
  } catch (error) {
    event.reply('bookmark-removed', false);
  }
});

ipcMain.on('get-settings', (event) => {
  try {
    const settings = store.get('user-settings', {
      defaultZoom: 0.9,
      theme: 'dark',
      searchEngine: 'google',
      homepage: 'newtab.html',
      downloadPath: app.getPath('downloads'),
      adBlocker: true,
      discordRPC: true,
      autoSaveSession: true,
      vpnEnabled: false,
      vpnLocation: 'disabled'
    });
    event.reply('settings-data', settings);
  } catch (error) {
    console.error('Error getting settings:', error);
  }
});

ipcMain.on('save-settings', (event, settings) => {
  try {
    store.set('user-settings', settings);
    event.reply('settings-saved', true);
  } catch (error) {
    event.reply('settings-saved', false);
  }
});

// VPN IPC
ipcMain.on('enable-vpn', (event, location) => {
  const success = enableVPN(location);
  event.reply('vpn-enabled', success);
});

ipcMain.on('disable-vpn', (event) => {
  const success = disableVPN();
  event.reply('vpn-disabled', success);
});

ipcMain.on('get-vpn-status', (event) => {
  event.reply('vpn-status', {
    enabled: vpnEnabled,
    location: currentVPNLocation
  });
});

// AdBlocker IPC
ipcMain.on('toggle-adblocker', (event, enabled) => {
  toggleAdBlocker(enabled);
});

ipcMain.on('get-adblocker-stats', (event) => {
  event.reply('adblocker-stats', {
    enabled: adBlockerEnabled,
    blocked: adsBlocked,
    total: store.get('ads-blocked-total', 0)
  });
});

// Password Manager IPC
ipcMain.on('save-password', (event, data) => {
  try {
    const { url, username, password, masterPassword } = data;
    const encrypted = encryptPassword(password, masterPassword);
    
    const passwords = store.get('passwords', []);
    passwords.push({
      id: Date.now(),
      url: url,
      username: username,
      password: encrypted,
      createdAt: Date.now()
    });
    
    store.set('passwords', passwords);
    event.reply('password-saved', true);
  } catch (error) {
    event.reply('password-saved', false);
  }
});

ipcMain.on('get-passwords', (event, masterPassword) => {
  try {
    const passwords = store.get('passwords', []);
    event.reply('passwords-data', passwords);
  } catch (error) {
    event.reply('passwords-data', []);
  }
});

ipcMain.on('decrypt-password', (event, data) => {
  try {
    const decrypted = decryptPassword(data.encrypted, data.masterPassword);
    event.reply('password-decrypted', { id: data.id, password: decrypted });
  } catch (error) {
    event.reply('password-decrypted', { id: data.id, password: null });
  }
});

// Download Manager IPC
ipcMain.on('get-downloads', (event) => {
  const history = store.get('download-history', []);
  event.reply('downloads-data', {
    active: Array.from(activeDownloads.values()),
    history: history
  });
});

ipcMain.on('open-download', (event, downloadPath) => {
  shell.openPath(downloadPath);
});

ipcMain.on('show-in-folder', (event, downloadPath) => {
  shell.showItemInFolder(downloadPath);
});

// Extensions IPC
ipcMain.on('install-extension', async (event, crxPath) => {
  const result = await installExtensionFromCRX(crxPath);
  event.reply('extension-installed', result);
});

ipcMain.on('uninstall-extension', (event, extensionId) => {
  const success = unloadExtension(extensionId);
  event.reply('extension-uninstalled', success);
});

ipcMain.on('get-extensions', (event) => {
  const extensions = store.get('installed-extensions', []);
  event.reply('extensions-data', extensions);
});

ipcMain.on('toggle-extension', (event, data) => {
  try {
    const extensions = store.get('installed-extensions', []);
    const index = extensions.findIndex(e => e.id === data.extensionId);
    
    if (index !== -1) {
      extensions[index].enabled = data.enabled;
      store.set('installed-extensions', extensions);
      
      if (data.enabled) {
        loadExtension(extensions[index]);
      } else {
        unloadExtension(data.extensionId);
      }
      
      event.reply('extension-toggled', true);
    }
  } catch (error) {
    event.reply('extension-toggled', false);
  }
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  await setupAdBlocker();
  createWindow();
  
  setTimeout(() => {
    setupDiscordRPC();
  }, 2000);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  clearDiscordPresence();
  globalShortcut.unregisterAll();
  
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  clearDiscordPresence();
  
  setTimeout(() => {
    if (rpc && rpcConnected) {
      rpc.destroy();
    }
  }, 1000);
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  
  if (rpc && rpcConnected) {
    try {
      rpc.clearActivity();
      rpc.destroy();
    } catch (e) {
      console.error('Error destroying RPC:', e);
    }
  }
});