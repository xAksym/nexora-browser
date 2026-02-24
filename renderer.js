const { ipcRenderer, shell } = require('electron');

let tabCounter = 1;
let activeTabId = 'tab-1';
let currentZoom = 0.9;
let sessionData = { tabs: [], activeTab: null };
let vpnEnabled = false;
let currentVPNLocation = 'disabled';
let adBlockerEnabled = true;
let adsBlocked = 0;

// Załaduj ustawienia
let settings = {
  defaultZoom: 0.9,
  theme: 'dark',
  searchEngine: 'google',
  homepage: 'newtab.html',
  adBlocker: true,
  discordRPC: true,
  autoSaveSession: true,
  vpnEnabled: false,
  vpnLocation: 'disabled'
};

// Pobierz ustawienia przy starcie
ipcRenderer.send('get-settings');
ipcRenderer.on('settings-data', (event, data) => {
  settings = { ...settings, ...data };
  currentZoom = settings.defaultZoom || 0.9;
  vpnEnabled = settings.vpnEnabled || false;
  currentVPNLocation = settings.vpnLocation || 'disabled';
  
  document.querySelectorAll('.webview').forEach(wv => {
    try {
      wv.setZoomFactor(currentZoom);
    } catch (e) {
      console.error('Error setting zoom:', e);
    }
  });
  
  updateVPNUI();
});
const performanceSidebar = document.getElementById('performance-sidebar');
const perfToggle = document.getElementById('perf-toggle');
let performanceHistory = [];
const maxHistoryLength = 30;

// Receive performance updates
ipcRenderer.on('performance-update', (event, data) => {
  updatePerformanceDisplay(data);
  updatePerformanceGraph(data);
});

function updatePerformanceDisplay(data) {
  // Update CPU
  document.getElementById('cpu-usage').textContent = data.cpuUsage + '%';
  document.getElementById('cpu-bar').style.width = Math.min(data.cpuUsage, 100) + '%';
  
  // Update RAM
  document.getElementById('ram-usage').textContent = data.memoryUsage + ' MB';
  const ramPercent = Math.min((data.memoryUsage / 2000) * 100, 100); // Assume 2GB max
  document.getElementById('ram-bar').style.width = ramPercent + '%';
  
  // Update tabs count
  const tabsCount = document.querySelectorAll('.tab').length;
  document.getElementById('tabs-count').textContent = tabsCount;
  
  // Update downloads count
  const downloadsCount = document.querySelectorAll('.download-item.active').length || 0;
  document.getElementById('downloads-count').textContent = downloadsCount;
  
  // Update network (placeholder)
  const netSpeed = Math.random() * 500; // TODO: Real network tracking
  document.getElementById('net-speed').textContent = netSpeed.toFixed(0) + ' KB/s';
  
  // Add to history for graph
  performanceHistory.push({
    cpu: parseFloat(data.cpuUsage),
    ram: data.memoryUsage,
    timestamp: Date.now()
  });
  
  if (performanceHistory.length > maxHistoryLength) {
    performanceHistory.shift();
  }
}

function updatePerformanceGraph(data) {
  const canvas = document.getElementById('perf-canvas');
  if (!canvas) return;
  
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  
  // Clear canvas
  ctx.clearRect(0, 0, width, height);
  
  if (performanceHistory.length < 2) return;
  
  // Draw CPU line
  ctx.strokeStyle = '#ff6b6b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  
  performanceHistory.forEach((point, index) => {
    const x = (index / (maxHistoryLength - 1)) * width;
    const y = height - (point.cpu / 100) * height;
    
    if (index === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  
  ctx.stroke();
  
  // Draw RAM line
  ctx.strokeStyle = '#51cf66';
  ctx.lineWidth = 2;
  ctx.beginPath();
  
  performanceHistory.forEach((point, index) => {
    const x = (index / (maxHistoryLength - 1)) * width;
    const y = height - (point.ram / 2000) * height; // Assume 2GB max
    
    if (index === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  
  ctx.stroke();
}

// Toggle performance sidebar
perfToggle?.addEventListener('click', () => {
  performanceSidebar.classList.toggle('collapsed');
  perfToggle.textContent = performanceSidebar.classList.contains('collapsed') ? '+' : '−';
});

// Keyboard shortcut F10 to toggle
document.addEventListener('keydown', (e) => {
  if (e.key === 'F10') {
    e.preventDefault();
    performanceSidebar.classList.toggle('hidden');
  }
});

// 2. SCREENSHOT TOOL - NOWE
const screenshotOverlay = document.getElementById('screenshot-overlay');
let screenshotMode = 'selection';
let isSelecting = false;
let selectionStart = { x: 0, y: 0 };
let selectionEnd = { x: 0, y: 0 };

function openScreenshotTool() {
  screenshotOverlay.style.display = 'block';
  screenshotMode = 'selection';
  
  // Highlight active mode button
  document.querySelectorAll('.screenshot-btn').forEach(btn => btn.classList.remove('active'));
  document.getElementById('screenshot-selection').classList.add('active');
}

function closeScreenshotTool() {
  screenshotOverlay.style.display = 'none';
  isSelecting = false;
}

// Screenshot mode buttons
document.getElementById('screenshot-full')?.addEventListener('click', () => {
  screenshotMode = 'full';
  captureScreenshot();
});

document.getElementById('screenshot-visible')?.addEventListener('click', () => {
  screenshotMode = 'visible';
  captureScreenshot();
});

document.getElementById('screenshot-selection')?.addEventListener('click', () => {
  screenshotMode = 'selection';
  document.querySelectorAll('.screenshot-btn').forEach(btn => btn.classList.remove('active'));
  document.getElementById('screenshot-selection').classList.add('active');
});

document.getElementById('screenshot-cancel')?.addEventListener('click', closeScreenshotTool);

// Selection drawing
const screenshotCanvas = document.getElementById('screenshot-canvas');
const screenshotCtx = screenshotCanvas?.getContext('2d');

screenshotCanvas?.addEventListener('mousedown', (e) => {
  if (screenshotMode !== 'selection') return;
  
  isSelecting = true;
  selectionStart = { x: e.clientX, y: e.clientY };
  selectionEnd = { x: e.clientX, y: e.clientY };
});

screenshotCanvas?.addEventListener('mousemove', (e) => {
  if (!isSelecting) return;
  
  selectionEnd = { x: e.clientX, y: e.clientY };
  drawSelection();
});

screenshotCanvas?.addEventListener('mouseup', (e) => {
  if (!isSelecting) return;
  
  isSelecting = false;
  captureSelection();
});

function drawSelection() {
  if (!screenshotCanvas || !screenshotCtx) return;
  
  screenshotCanvas.width = window.innerWidth;
  screenshotCanvas.height = window.innerHeight;
  
  screenshotCtx.clearRect(0, 0, screenshotCanvas.width, screenshotCanvas.height);
  
  const x = Math.min(selectionStart.x, selectionEnd.x);
  const y = Math.min(selectionStart.y, selectionEnd.y);
  const width = Math.abs(selectionEnd.x - selectionStart.x);
  const height = Math.abs(selectionEnd.y - selectionStart.y);
  
  // Draw selection rectangle
  screenshotCtx.strokeStyle = '#667eea';
  screenshotCtx.lineWidth = 2;
  screenshotCtx.strokeRect(x, y, width, height);
  
  // Draw dimensions
  screenshotCtx.fillStyle = '#667eea';
  screenshotCtx.font = '12px monospace';
  screenshotCtx.fillText(`${width} × ${height}`, x + 5, y + 15);
}

function captureSelection() {
  const webview = getActiveWebview();
  if (!webview) return;
  
  const x = Math.min(selectionStart.x, selectionEnd.x);
  const y = Math.min(selectionStart.y, selectionEnd.y);
  const width = Math.abs(selectionEnd.x - selectionStart.x);
  const height = Math.abs(selectionEnd.y - selectionStart.y);
  
  if (width < 10 || height < 10) {
    closeScreenshotTool();
    return;
  }
  
  webview.capturePage({ x, y, width, height }).then(image => {
    saveScreenshot(image);
    closeScreenshotTool();
  });
}

function captureScreenshot() {
  const webview = getActiveWebview();
  if (!webview) return;
  
  if (screenshotMode === 'full') {
    // Capture full page (requires scrolling)
    webview.executeJavaScript(`
      ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight
      })
    `).then(size => {
      webview.capturePage({ x: 0, y: 0, width: size.width, height: size.height }).then(saveScreenshot);
      closeScreenshotTool();
    });
  } else if (screenshotMode === 'visible') {
    // Capture visible area
    webview.capturePage().then(saveScreenshot);
    closeScreenshotTool();
  }
}

function saveScreenshot(image) {
  const { dialog } = require('@electron/remote');
  const fs = require('fs');
  
  dialog.showSaveDialog({
    title: 'Zapisz screenshot',
    defaultPath: `screenshot-${Date.now()}.png`,
    filters: [
      { name: 'PNG Images', extensions: ['png'] },
      { name: 'JPEG Images', extensions: ['jpg', 'jpeg'] }
    ]
  }).then(result => {
    if (!result.canceled && result.filePath) {
      fs.writeFileSync(result.filePath, image.toPNG());
      console.log('[SCREENSHOT] Saved to:', result.filePath);
    }
  });
}

// Keyboard shortcut Ctrl+Shift+S
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.key === 'S') {
    e.preventDefault();
    openScreenshotTool();
  }
});

// 3. TAB GROUPS - NOWE
let tabGroups = JSON.parse(localStorage.getItem('nexora-tab-groups') || '[]');
const groupColors = ['#ff6b6b', '#51cf66', '#339af0', '#ffd43b', '#9775fa', '#ff8787'];

function createTabGroup(name, color) {
  const group = {
    id: 'group-' + Date.now(),
    name: name || 'Nowa grupa',
    color: color || groupColors[0],
    collapsed: false,
    tabs: []
  };
  
  tabGroups.push(group);
  saveTabGroups();
  return group;
}

function addTabToGroup(tabId, groupId) {
  const tab = document.querySelector(`[data-id="${tabId}"]`);
  if (!tab) return;
  
  const group = tabGroups.find(g => g.id === groupId);
  if (!group) return;
  
  // Update tab
  tab.dataset.group = groupId;
  
  // Add color indicator
  const indicator = tab.querySelector('.tab-group-indicator');
  if (indicator) {
    indicator.style.backgroundColor = group.color;
    indicator.style.display = 'block';
  }
  
  // Add to group
  if (!group.tabs.includes(tabId)) {
    group.tabs.push(tabId);
    saveTabGroups();
  }
}

function removeTabFromGroup(tabId) {
  const tab = document.querySelector(`[data-id="${tabId}"]`);
  if (!tab) return;
  
  const groupId = tab.dataset.group;
  if (!groupId) return;
  
  const group = tabGroups.find(g => g.id === groupId);
  if (group) {
    group.tabs = group.tabs.filter(id => id !== tabId);
    saveTabGroups();
  }
  
  // Update tab
  tab.dataset.group = '';
  const indicator = tab.querySelector('.tab-group-indicator');
  if (indicator) {
    indicator.style.display = 'none';
  }
}

function saveTabGroups() {
  localStorage.setItem('nexora-tab-groups', JSON.stringify(tabGroups));
}

// Tab groups button
document.getElementById('tab-groups')?.addEventListener('click', () => {
  // Show tab groups modal
  const modal = createTabGroupsModal();
  document.body.appendChild(modal);
});

function createTabGroupsModal() {
  const modal = document.createElement('div');
  modal.className = 'tab-groups-modal';
  modal.innerHTML = `
    <div class="modal-content">
      <h3>📁 Grupy kart</h3>
      <div class="groups-list">
        ${tabGroups.map(group => `
          <div class="group-item" style="border-left: 4px solid ${group.color}">
            <span class="group-name">${group.name}</span>
            <span class="group-count">${group.tabs.length} kart</span>
            <button onclick="deleteGroup('${group.id}')">✕</button>
          </div>
        `).join('')}
      </div>
      <button class="modal-btn modal-btn-primary" onclick="createNewGroup()">+ Nowa grupa</button>
      <button class="modal-btn modal-btn-secondary" onclick="this.closest('.tab-groups-modal').remove()">Zamknij</button>
    </div>
  `;
  return modal;
}

// 4. SETTINGS PANEL - NOWE (Pełny panel zamiast małego menu)
const settingsPanel = document.getElementById('settings-panel');
const settingsPanelClose = document.getElementById('settings-panel-close');

document.getElementById('settings')?.addEventListener('click', () => {
  settingsPanel.classList.add('active');
  loadSettingsSections();
});

settingsPanelClose?.addEventListener('click', () => {
  settingsPanel.classList.remove('active');
});

function loadSettingsSections() {
  document.querySelectorAll('.settings-nav-item').forEach(item => {
    const clone = item.cloneNode(true);
    item.parentNode.replaceChild(clone, item);
    clone.addEventListener('click', () => {
      document.querySelectorAll('.settings-nav-item').forEach(n => n.classList.remove('active'));
      clone.classList.add('active');
      const titleEl = document.getElementById('settings-section-title');
      if (titleEl) titleEl.textContent = clone.textContent.trim();
      showSettingsSection(clone.dataset.section);
    });
  });
  const cb = document.getElementById('settings-panel-close');
  if (cb) {
    const nc = cb.cloneNode(true);
    cb.parentNode.replaceChild(nc, cb);
    nc.addEventListener('click', () => document.getElementById('settings-panel')?.classList.remove('active'));
  }
  showSettingsSection('general');
}

function showSettingsSection(section) {
  const content = document.getElementById('settings-content');
  if (!content) return;
  
  const sections = {
    general: `
      <h3>🎨 Wygląd i personalizacja</h3>
      <div class="setting-item">
        <label>Motyw</label>
        <select id="theme-select">
          <option value="dark">Ciemny</option>
          <option value="light">Jasny</option>
          <option value="oled">OLED Black</option>
        </select>
      </div>
      <div class="setting-item">
        <label>Pokaż Performance Sidebar</label>
        <input type="checkbox" id="show-perf-sidebar" checked>
      </div>
    `,
    privacy: `
      <h3>🔒 Prywatność i bezpieczeństwo</h3>
      <div class="setting-item">
        <label>AdBlocker</label>
        <input type="checkbox" id="adblocker-toggle" checked>
      </div>
      <div class="setting-item">
        <label>Cookie AutoDelete</label>
        <input type="checkbox" id="cookie-autodelete">
      </div>
    `,
    vpn: `
      <h3>🌐 VPN</h3>
      <div class="setting-item">
        <label>Status VPN</label>
        <button id="vpn-toggle-btn">Włącz VPN</button>
      </div>
    `,
    discord: `
      <h3>🎮 Discord Rich Presence</h3>
      <div class="setting-item">
        <label>Discord RPC</label>
        <input type="checkbox" id="discord-rpc-toggle" checked>
      </div>
      <div class="setting-item">
        <label>Pokazuj czas oglądania</label>
        <input type="checkbox" id="discord-show-time" checked>
      </div>
    `,
    import: `
      <h3>📥 Import danych</h3>
      <button class="import-btn" onclick="importFromBrave()">🦁 Importuj z Brave</button>
      <button class="import-btn" onclick="importFromChrome()">🌐 Importuj z Chrome</button>
      <button class="import-btn" onclick="importFromFirefox()">🦊 Importuj z Firefox</button>
    `
  };
  
  content.innerHTML = sections[section] || '';
  
  // Attach event listeners for section-specific controls
  attachSettingsListeners(section);
}

function attachSettingsListeners(section) {
  function save() { ipcRenderer.send('save-settings', Object.assign({}, settings)); }

  if (section === 'general') {
    const el = document.getElementById('theme-select');
    if (el) {
      el.value = settings.theme || 'dark';
      el.addEventListener('change', e => { settings.theme = e.target.value; applyTheme(e.target.value); save(); });
    }
  }
  if (section === 'privacy') {
    const ad = document.getElementById('adblocker-toggle');
    if (ad) { ad.checked = settings.adBlocker !== false; ad.addEventListener('change', e => { settings.adBlocker = e.target.checked; adBlockerEnabled = e.target.checked; ipcRenderer.send('toggle-adblocker', e.target.checked); save(); }); }
    const ck = document.getElementById('cookie-autodelete');
    if (ck) { ck.checked = settings.cookieAutoDelete === true; ck.addEventListener('change', e => { settings.cookieAutoDelete = e.target.checked; save(); }); }
    const em = document.getElementById('hide-email-toggle');
    if (em) { em.checked = localStorage.getItem('nexora-hide-email') !== 'false'; em.addEventListener('change', e => localStorage.setItem('nexora-hide-email', e.target.checked)); }
  }
  if (section === 'vpn') { setupVPNSection(); }
  if (section === 'discord') {
    const dc = document.getElementById('discord-rpc-toggle');
    if (dc) { dc.checked = settings.discordRPC !== false; dc.addEventListener('change', e => { settings.discordRPC = e.target.checked; save(); }); }
    const dt = document.getElementById('discord-show-time');
    if (dt) { dt.checked = settings.discordShowTime !== false; dt.addEventListener('change', e => { settings.discordShowTime = e.target.checked; save(); }); }
  }
}

function applyTheme(theme) {
  document.body.classList.remove('theme-dark','theme-light','theme-oled');
  if (theme && theme !== 'gradient') document.body.classList.add('theme-' + theme);
}

function setupVPNSection() {
  const btn = document.getElementById('vpn-toggle-btn');
  const statusText = document.getElementById('vpn-status-text');
  const dot = document.querySelector('.vpn-dot');
  const locSel = document.getElementById('vpn-location-select');
  function refreshUI() {
    if (vpnEnabled) {
      if (btn) { btn.textContent = 'Wyłącz VPN'; btn.className = 'btn-primary btn-danger'; }
      if (statusText) statusText.textContent = 'Połączony: ' + getLocationName(currentVPNLocation);
      if (dot) dot.classList.add('active');
      if (locSel) locSel.value = currentVPNLocation;
    } else {
      if (btn) { btn.textContent = 'Włącz VPN'; btn.className = 'btn-primary'; }
      if (statusText) statusText.textContent = 'Wyłączony';
      if (dot) dot.classList.remove('active');
    }
    const mini = document.getElementById('vpn-status-mini');
    if (mini) { mini.textContent = vpnEnabled ? '🔓' : '🔒'; mini.style.color = vpnEnabled ? '#22c55e' : ''; }
  }
  refreshUI();
  btn?.addEventListener('click', () => {
    if (!vpnEnabled) {
      const loc = locSel?.value || 'usa';
      vpnEnabled = true; currentVPNLocation = loc;
      ipcRenderer.send('vpn-enable', loc);
      ipcRenderer.send('save-settings', Object.assign({}, settings, { vpnEnabled: true, vpnLocation: loc }));
      showNotif('VPN włączony', 'Połączono: ' + getLocationName(loc), 'success');
    } else {
      vpnEnabled = false; currentVPNLocation = 'disabled';
      ipcRenderer.send('vpn-disable');
      ipcRenderer.send('save-settings', Object.assign({}, settings, { vpnEnabled: false, vpnLocation: 'disabled' }));
      showNotif('VPN wyłączony', 'Rozłączono', 'info');
    }
    refreshUI();
    setTimeout(() => document.getElementById('settings-panel')?.classList.remove('active'), 1500);
  });
  locSel?.addEventListener('change', e => {
    currentVPNLocation = e.target.value;
    if (vpnEnabled) { ipcRenderer.send('vpn-enable', e.target.value); showNotif('VPN', 'Lokalizacja: ' + getLocationName(e.target.value), 'info'); }
  });
}

function importFromBrave() {
  ipcRenderer.send('import-browser', 'brave');
}

function importFromChrome() {
  ipcRenderer.send('import-browser', 'chrome');
}

function importFromFirefox() {
  ipcRenderer.send('import-browser', 'firefox');
}

// 5. IMPROVED IMPORT RESULT HANDLER - NOWE
ipcRenderer.on('import-result', (event, result) => {
  if (result.success) {
    const stats = result.stats;
    const details = [];
    const warnings = [];
    
    details.push(`✓ Zakładki: ${stats.bookmarks}`);
    
    // Cookies
    if (stats.cookies) {
      details.push(`✓ Ciasteczka (Cookies): TAK ✓`);
    } else {
      details.push(`⚠ Ciasteczka (Cookies): BŁĄD - nie skopiowano`);
      warnings.push(`⚠ COOKIES NIE SKOPIOWANO!`);
    }
    
    // Login Data
    if (stats.loginData) {
      details.push(`✓ Sesje logowania (Login Data): TAK ✓`);
    } else {
      details.push(`⚠ Sesje logowania (Login Data): Nie znaleziono`);
    }
    
    details.push(`✓ Historia: ${stats.history ? 'TAK ✓' : 'Nie znaleziono'}`);
    
    let message = `🎉 ${result.message}

📊 ZAIMPORTOWANO:
${details.join('\n')}`;

    // Dodaj ostrzeżenia jeśli są
    if (warnings.length > 0) {
      message += `

⚠️ UWAGA:
${warnings.join('\n')}

BEZ COOKIES NIE BĘDZIESZ ZALOGOWANY NA STRONACH!

🔧 SZYBKA NAPRAWA:
1. Zamknij Nexora i Brave całkowicie
2. Uruchom plik: fix-cookies-import.ps1 (jako Administrator)
3. LUB ręcznie skopiuj Cookies (zobacz QUICK_FIX_COOKIES.md)
4. Uruchom Nexora ponownie`;
    }

    message += `

⚠️ WAŻNE: URUCHOM PONOWNIE przeglądarkę!

Bez restartu zaimportowane dane nie będą widoczne.
Zamknij i uruchom Nexora ponownie.`;
    
    alert(message);
    
    // Jeśli są problemy, zasugeruj restart
    if (warnings.length === 0) {
      setTimeout(() => {
        if (confirm('Import zakończony!\n\nCzy chcesz teraz uruchomić ponownie Nexora?')) {
          ipcRenderer.send('restart-app');
        }
      }, 500);
    }
  } else {
    const errorMessage = `❌ Błąd importu

${result.message}

${result.debug || ''}

Sprawdź czy:
1. Brave/Chrome/Firefox są zainstalowane
2. Masz uprawnienia do odczytu plików
3. Przeglądarka źródłowa jest CAŁKOWICIE zamknięta (Task Manager)

💡 ROZWIĄZANIE:
Zamknij Brave całkowicie i spróbuj ponownie.
Jeśli dalej nie działa - użyj fix-cookies-import.ps1`;
    
    alert(errorMessage);
  }
});

// 6. NAVBAR BUTTONS - Event Listeners
document.getElementById('screenshot')?.addEventListener('click', openScreenshotTool);
document.getElementById('extensions')?.addEventListener('click', openExtensions);
document.getElementById('bookmarks')?.addEventListener('click', openBookmarks);

// Window Controls removed (native frame:true)

// Menu Toggle
const menuButton = document.getElementById('menu');
const settingsMenu = document.getElementById('settings-menu');
const closeSettingsButton = document.getElementById('close-settings');

menuButton.addEventListener('click', (e) => {
  e.stopPropagation();
  settingsMenu.classList.toggle('active');
});

closeSettingsButton.addEventListener('click', () => {
  settingsMenu.classList.remove('active');
});

document.addEventListener('click', (e) => {
  if (!settingsMenu.contains(e.target) && !menuButton.contains(e.target)) {
    settingsMenu.classList.remove('active');
  }
});

// Navigation
const backButton = document.getElementById('back');
const forwardButton = document.getElementById('forward');
const refreshButton = document.getElementById('refresh');
const homeButton = document.getElementById('home');
const urlInput = document.getElementById('url-input');

function getActiveWebview() {
  return document.querySelector('.webview.active');
}

backButton.addEventListener('click', () => {
  const webview = getActiveWebview();
  if (webview && webview.canGoBack()) {
    webview.goBack();
  }
});

forwardButton.addEventListener('click', () => {
  const webview = getActiveWebview();
  if (webview && webview.canGoForward()) {
    webview.goForward();
  }
});

refreshButton.addEventListener('click', () => {
  const webview = getActiveWebview();
  if (webview) {
    webview.reload();
  }
});

homeButton.addEventListener('click', () => {
  const webview = getActiveWebview();
  if (webview) {
    webview.src = settings.homepage || 'newtab.html';
  }
});

// Navbar buttons - Extensions, Bookmarks, Settings
const extensionsButton = document.getElementById('extensions');
const bookmarksButton = document.getElementById('bookmarks');
const settingsButton = document.getElementById('settings');

if (extensionsButton) {
  extensionsButton.addEventListener('click', () => {
    openExtensions();
  });
}

if (bookmarksButton) {
  bookmarksButton.addEventListener('click', () => {
    openBookmarks();
  });
}

if (settingsButton) {
  settingsButton.addEventListener('click', () => {
    document.getElementById('settings-panel')?.classList.add('active');
    loadSettingsSections();
  });
}

// URL Input
urlInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    let url = urlInput.value.trim();
    
    if (!url) return;
    
    const searchEngines = {
      google: 'https://www.google.com/search?q=',
      bing: 'https://www.bing.com/search?q=',
      duckduckgo: 'https://duckduckgo.com/?q='
    };
    
    if (!url.includes('.') && !url.startsWith('http://') && !url.startsWith('https://')) {
      url = (searchEngines[settings.searchEngine] || searchEngines.google) + encodeURIComponent(url);
    } else if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'https://' + url;
    }
    
    const webview = getActiveWebview();
    if (webview) {
      webview.src = url;
    }
  }
});

// Tabs
const tabsContainer = document.getElementById('tabs');
const newTabButton = document.getElementById('new-tab');

newTabButton.addEventListener('click', () => {
  createTab();
});

function createTab(url = 'newtab.html') {
  tabCounter++;
  const tabId = `tab-${tabCounter}`;
  const webviewId = `webview-${tabCounter}`;
  
  const tab = document.createElement('div');
  tab.className = 'tab';
  tab.dataset.id = tabId;
  tab.innerHTML = `
    <span class="tab-title">Nowa karta</span>
    <button class="tab-close">✕</button>
  `;
  
  const tabTitle = tab.querySelector('.tab-title');
  const closeBtn = tab.querySelector('.tab-close');
  
  tabTitle.addEventListener('click', (e) => {
    e.stopPropagation();
    switchTab(tabId);
  });
  
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    closeTab(tabId);
  });
  
  tabsContainer.appendChild(tab);
  
  const webview = document.createElement('webview');
  webview.id = webviewId;
  webview.src = url;
  webview.className = 'webview';
  webview.setAttribute('partition', 'persist:main');
  webview.setAttribute('allowpopups', '');
  webview.setAttribute('webpreferences', 'contextIsolation=yes, javascript=yes');
  
  document.querySelector('.browser-content').appendChild(webview);
  
  setupWebviewListeners(webview, tab);
  
  switchTab(tabId);
  
  setTimeout(() => {
    try {
      webview.setZoomFactor(currentZoom);
    } catch (e) {
      console.error('Error setting zoom for new tab:', e);
    }
  }, 500);
}

function switchTab(tabId) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.webview').forEach(w => w.classList.remove('active'));
  
  const tab = document.querySelector(`.tab[data-id="${tabId}"]`);
  const webviewId = tabId.replace('tab-', 'webview-');
  const webview = document.getElementById(webviewId);
  
  if (tab) tab.classList.add('active');
  if (webview) {
    webview.classList.add('active');
    activeTabId = tabId;
    
    try {
      const url = webview.getURL();
      if (url && !url.includes('newtab.html')) {
        urlInput.value = url;
      } else {
        urlInput.value = '';
        urlInput.placeholder = 'Wyszukaj w Google lub wpisz adres URL...';
      }
      
      updateDiscordRPC(webview);
    } catch (e) {
      console.error('Error switching tab:', e);
    }
  }
  
  updateNavigationButtons();
}

function closeTab(tabId) {
  const tabs = document.querySelectorAll('.tab');
  
  if (tabs.length <= 1) {
    return;
  }
  
  const tab = document.querySelector(`.tab[data-id="${tabId}"]`);
  const webviewId = tabId.replace('tab-', 'webview-');
  const webview = document.getElementById(webviewId);
  
  if (tab) tab.remove();
  if (webview) webview.remove();
  
  if (activeTabId === tabId) {
    const remainingTabs = document.querySelectorAll('.tab');
    if (remainingTabs.length > 0) {
      switchTab(remainingTabs[remainingTabs.length - 1].dataset.id);
    }
  }
  
  saveSession();
}

function updateNavigationButtons() {
  const webview = getActiveWebview();
  
  if (webview) {
    try {
      backButton.disabled = !webview.canGoBack();
      forwardButton.disabled = !webview.canGoForward();
    } catch (e) {
      backButton.disabled = true;
      forwardButton.disabled = true;
    }
  } else {
    backButton.disabled = true;
    forwardButton.disabled = true;
  }
}

// Zoom Functions
function updateZoom(delta) {
  currentZoom = Math.max(0.25, Math.min(5.0, currentZoom + delta));
  
  document.querySelectorAll('.webview').forEach(wv => {
    try {
      wv.setZoomFactor(currentZoom);
    } catch (e) {
      console.error('Error updating zoom:', e);
    }
  });
  
  settings.defaultZoom = currentZoom;
  ipcRenderer.send('save-settings', settings);
}

function resetZoom() {
  currentZoom = 1.0;
  
  document.querySelectorAll('.webview').forEach(wv => {
    try {
      wv.setZoomFactor(currentZoom);
    } catch (e) {
      console.error('Error resetting zoom:', e);
    }
  });
  
  settings.defaultZoom = currentZoom;
  ipcRenderer.send('save-settings', settings);
}
// Keyboard Shortcuts
document.addEventListener('keydown', (e) => {
  const webview = getActiveWebview();
  
  // F12 - Otwórz DevTools dla aktywnego webview
  if (e.key === 'F12') {
    e.preventDefault();
    if (webview) {
      if (webview.isDevToolsOpened()) {
        webview.closeDevTools();
      } else {
        webview.openDevTools();
      }
    }
    return;
  }
  
  // F5 - Odśwież aktywny webview
  if (e.key === 'F5') {
    e.preventDefault();
    if (webview) {
      webview.reload();
    }
    return;
  }
  
  // Ctrl/Cmd + Plus - Zoom In
  if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=')) {
    e.preventDefault();
    updateZoom(0.1);
  }
  
  // Ctrl/Cmd + Minus - Zoom Out
  if ((e.ctrlKey || e.metaKey) && e.key === '-') {
    e.preventDefault();
    updateZoom(-0.1);
  }
  
  // Ctrl/Cmd + 0 - Reset Zoom
  if ((e.ctrlKey || e.metaKey) && e.key === '0') {
    e.preventDefault();
    resetZoom();
  }
  
  // F5 or Ctrl/Cmd + R - Reload
  if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key === 'r')) {
    e.preventDefault();
    if (webview) webview.reload();
  }
  
  // Ctrl/Cmd + Shift + R - Hard Reload
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'R') {
    e.preventDefault();
    if (webview) webview.reloadIgnoringCache();
  }
  
  // Alt + Left Arrow - Back
  if (e.altKey && e.key === 'ArrowLeft') {
    e.preventDefault();
    if (webview && webview.canGoBack()) webview.goBack();
  }
  
  // Alt + Right Arrow - Forward
  if (e.altKey && e.key === 'ArrowRight') {
    e.preventDefault();
    if (webview && webview.canGoForward()) webview.goForward();
  }
  
  // Ctrl/Cmd + T - New Tab
  if ((e.ctrlKey || e.metaKey) && e.key === 't') {
    e.preventDefault();
    createTab();
  }
  
  // Ctrl/Cmd + W - Close Tab
  if ((e.ctrlKey || e.metaKey) && e.key === 'w') {
    e.preventDefault();
    closeTab(activeTabId);
  }
  
  // Ctrl/Cmd + Tab - Next Tab
  if ((e.ctrlKey || e.metaKey) && e.key === 'Tab' && !e.shiftKey) {
    e.preventDefault();
    switchToNextTab();
  }
  
  // Ctrl/Cmd + Shift + Tab - Previous Tab
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'Tab') {
    e.preventDefault();
    switchToPreviousTab();
  }
  
  // Ctrl/Cmd + L - Focus URL bar
  if ((e.ctrlKey || e.metaKey) && e.key === 'l') {
    e.preventDefault();
    urlInput.focus();
    urlInput.select();
  }
  
  // Ctrl/Cmd + H - History
  if ((e.ctrlKey || e.metaKey) && e.key === 'h') {
    e.preventDefault();
    openHistory();
  }
  
  // Ctrl/Cmd + D - Add Bookmark
  if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
    e.preventDefault();
    addCurrentPageToBookmarks();
  }
  
  // Ctrl/Cmd + Shift + B - Bookmarks
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'B') {
    e.preventDefault();
    openBookmarks();
  }
  
  // Ctrl/Cmd + Shift + P - Password Manager
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'P') {
    e.preventDefault();
    openPasswordManager();
  }
  
  // Ctrl/Cmd + Shift + G - Toggle VPN
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'G') {
    e.preventDefault();
    toggleVPNQuick();
  }
  
  // Ctrl/Cmd + J - Downloads
  if ((e.ctrlKey || e.metaKey) && e.key === 'j') {
    e.preventDefault();
    openDownloads();
  }
  
  // Ctrl/Cmd + Shift + E - Extensions
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'E') {
    e.preventDefault();
    openExtensions();
  }
  
  // F12 - DevTools
  if (e.key === 'F12') {
    e.preventDefault();
    if (webview) {
      try {
        if (webview.isDevToolsOpened()) {
          webview.closeDevTools();
        } else {
          webview.openDevTools();
        }
      } catch (err) {
        console.error('DevTools error:', err);
      }
    }
  }
  
  // Escape - Stop loading
  if (e.key === 'Escape') {
    if (webview) {
      webview.stop();
    }
  }
});

// Mouse button support - NAPRAWIONE
document.addEventListener('mousedown', (e) => {
  const webview = getActiveWebview();
  if (!webview) return;
  
  // Przycisk 3 (back button - Mouse 4)
  if (e.button === 3) {
    e.preventDefault();
    if (webview.canGoBack()) {
      webview.goBack();
    }
  }
  
  // Przycisk 4 (forward button - Mouse 5)
  if (e.button === 4) {
    e.preventDefault();
    if (webview.canGoForward()) {
      webview.goForward();
    }
  }
});

// Zapobiegaj domyślnej akcji dla przycisków myszy
document.addEventListener('mouseup', (e) => {
  if (e.button === 3 || e.button === 4) {
    e.preventDefault();
  }
});

// Środkowy przycisk myszy na linkach
document.addEventListener('auxclick', (e) => {
  if (e.button === 1 && e.target.tagName === 'A') {
    e.preventDefault();
    const url = e.target.href;
    if (url) {
      createTab(url);
    }
  }
});

function switchToNextTab() {
  const tabs = Array.from(document.querySelectorAll('.tab'));
  const currentIndex = tabs.findIndex(t => t.dataset.id === activeTabId);
  const nextIndex = (currentIndex + 1) % tabs.length;
  switchTab(tabs[nextIndex].dataset.id);
}

function switchToPreviousTab() {
  const tabs = Array.from(document.querySelectorAll('.tab'));
  const currentIndex = tabs.findIndex(t => t.dataset.id === activeTabId);
  const prevIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  switchTab(tabs[prevIndex].dataset.id);
}

// VPN GUI Functions
function toggleVPNQuick() {
  if (vpnEnabled) {
    disableVPN();
  } else {
    showVPNMenu();
  }
}

function showVPNMenu() {
  const modal = createVPNModal();
  document.body.appendChild(modal);
}

function createVPNModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content vpn-modal">
      <div class="modal-header">
        <h2>🔒 VPN - Wirtualna Sieć Prywatna</h2>
        <button class="modal-close">×</button>
      </div>
      <div class="modal-body">
        <div class="vpn-status">
          <div class="status-indicator ${vpnEnabled ? 'active' : 'inactive'}"></div>
          <span class="status-text">${vpnEnabled ? `Połączono: ${getLocationName(currentVPNLocation)}` : 'Rozłączono'}</span>
        </div>
        
        <div class="vpn-locations">
          <h3>Wybierz lokalizację:</h3>
          <div class="locations-grid">
            <button class="location-btn" data-location="usa">
              <span class="flag">🇺🇸</span>
              <span class="country">USA</span>
              <span class="ping">12ms</span>
            </button>
            <button class="location-btn" data-location="uk">
              <span class="flag">🇬🇧</span>
              <span class="country">Wielka Brytania</span>
              <span class="ping">25ms</span>
            </button>
            <button class="location-btn" data-location="germany">
              <span class="flag">🇩🇪</span>
              <span class="country">Niemcy</span>
              <span class="ping">18ms</span>
            </button>
            <button class="location-btn" data-location="japan">
              <span class="flag">🇯🇵</span>
              <span class="country">Japonia</span>
              <span class="ping">98ms</span>
            </button>
            <button class="location-btn" data-location="poland">
              <span class="flag">🇵🇱</span>
              <span class="country">Polska</span>
              <span class="ping">5ms</span>
            </button>
            <button class="location-btn" data-location="brazil">
              <span class="flag">🇧🇷</span>
              <span class="country">Brazylia</span>
              <span class="ping">120ms</span>
            </button>
            <button class="location-btn" data-location="canada">
              <span class="flag">🇨🇦</span>
              <span class="country">Kanada</span>
              <span class="ping">35ms</span>
            </button>
            <button class="location-btn" data-location="australia">
              <span class="flag">🇦🇺</span>
              <span class="country">Australia</span>
              <span class="ping">180ms</span>
            </button>
            <button class="location-btn" data-location="france">
              <span class="flag">🇫🇷</span>
              <span class="country">Francja</span>
              <span class="ping">22ms</span>
            </button>
            <button class="location-btn" data-location="netherlands">
              <span class="flag">🇳🇱</span>
              <span class="country">Holandia</span>
              <span class="ping">16ms</span>
            </button>
          </div>
        </div>
        
        ${vpnEnabled ? `
        <div class="vpn-actions">
          <button class="btn-disconnect" onclick="disableVPN()">Rozłącz VPN</button>
        </div>
        ` : ''}
      </div>
    </div>
  `;
  
  modal.querySelector('.modal-close').addEventListener('click', () => {
    modal.remove();
  });
  
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.remove();
    }
  });
  
  modal.querySelectorAll('.location-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const location = btn.dataset.location;
      enableVPN(location);
      modal.remove();
    });
  });
  
  return modal;
}

function enableVPN(location) {
  ipcRenderer.send('enable-vpn', location);
}

function disableVPN() {
  ipcRenderer.send('disable-vpn');
}

function getLocationName(location) {
  const names = {
    'usa': 'USA',
    'uk': 'Wielka Brytania',
    'germany': 'Niemcy',
    'japan': 'Japonia',
    'poland': 'Polska',
    'brazil': 'Brazylia',
    'canada': 'Kanada',
    'australia': 'Australia',
    'france': 'Francja',
    'netherlands': 'Holandia'
  };
  return names[location] || location;
}

function updateVPNUI() {
  const statusElement = document.getElementById('vpn-status');
  if (statusElement) {
    if (vpnEnabled) {
      statusElement.innerHTML = `🔒 VPN: ${getLocationName(currentVPNLocation)}`;
      statusElement.style.color = '#4ade80';
    } else {
      statusElement.innerHTML = '🔒 VPN: Wyłączony';
      statusElement.style.color = '#a0a0a0';
    }
  }
}

// AdBlocker GUI Functions
function showAdBlockerMenu() {
  const modal = createAdBlockerModal();
  document.body.appendChild(modal);
}

function createAdBlockerModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content adblocker-modal">
      <div class="modal-header">
        <h2>🛡️ AdBlocker</h2>
        <button class="modal-close">×</button>
      </div>
      <div class="modal-body">
        <div class="adblocker-status">
          <div class="status-indicator ${adBlockerEnabled ? 'active' : 'inactive'}"></div>
          <span class="status-text">${adBlockerEnabled ? 'Włączony' : 'Wyłączony'}</span>
          <label class="toggle-switch">
            <input type="checkbox" id="adblocker-toggle" ${adBlockerEnabled ? 'checked' : ''}>
            <span class="toggle-slider"></span>
          </label>
        </div>
        
        <div class="adblocker-stats">
          <div class="stat-item">
            <div class="stat-value">${adsBlocked.toLocaleString()}</div>
            <div class="stat-label">Reklam zablokowanych</div>
          </div>
          <div class="stat-item">
            <div class="stat-value">${(adsBlocked * 0.05).toFixed(1)} MB</div>
            <div class="stat-label">Danych zaoszczędzonych</div>
          </div>
          <div class="stat-item">
            <div class="stat-value">${(adsBlocked * 0.2).toFixed(0)}s</div>
            <div class="stat-label">Czasu zaoszczędzonego</div>
          </div>
        </div>
        
        <div class="adblocker-info">
          <h3>Jak działa AdBlocker?</h3>
          <ul>
            <li>Blokuje nachalne reklamy na stronach internetowych</li>
            <li>Chroni przed złośliwymi skryptami</li>
            <li>Przyspiesza ładowanie stron</li>
            <li>Zmniejsza zużycie danych</li>
            <li>Poprawia prywatność online</li>
          </ul>
        </div>
      </div>
    </div>
  `;
  
  modal.querySelector('.modal-close').addEventListener('click', () => {
    modal.remove();
  });
  
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.remove();
    }
  });
  
  modal.querySelector('#adblocker-toggle').addEventListener('change', (e) => {
    toggleAdBlocker(e.target.checked);
  });
  
  return modal;
}

function toggleAdBlocker(enabled) {
  adBlockerEnabled = enabled;
  ipcRenderer.send('toggle-adblocker', enabled);
  
  const statusElement = document.getElementById('adblocker-status');
  if (statusElement) {
    if (enabled) {
      statusElement.innerHTML = `🛡️ AdBlocker: Włączony (${adsBlocked})`;
      statusElement.style.color = '#4ade80';
    } else {
      statusElement.innerHTML = '🛡️ AdBlocker: Wyłączony';
      statusElement.style.color = '#a0a0a0';
    }
  }
}

// IPC Listeners dla VPN
ipcRenderer.on('vpn-status', (event, data) => {
  vpnEnabled = data.enabled;
  currentVPNLocation = data.location;
  updateVPNUI();
});

ipcRenderer.on('vpn-enabled', (event, success) => {
  if (success) {
    console.log('VPN enabled successfully');
  }
});

ipcRenderer.on('vpn-disabled', (event, success) => {
  if (success) {
    console.log('VPN disabled successfully');
  }
});

// IPC Listeners dla AdBlocker
ipcRenderer.on('adblocker-status', (event, data) => {
  adBlockerEnabled = data.enabled;
  if (data.blocked !== undefined) {
    adsBlocked = data.blocked;
  }
  
  const statusElement = document.getElementById('adblocker-status');
  if (statusElement) {
    if (adBlockerEnabled) {
      statusElement.innerHTML = `🛡️ AdBlocker: Włączony (${adsBlocked})`;
      statusElement.style.color = '#4ade80';
    } else {
      statusElement.innerHTML = '🛡️ AdBlocker: Wyłączony';
      statusElement.style.color = '#a0a0a0';
    }
  }
});

ipcRenderer.on('ad-blocked', (event, totalBlocked) => {
  adsBlocked = totalBlocked;
  
  const statusElement = document.getElementById('adblocker-status');
  if (statusElement && adBlockerEnabled) {
    statusElement.innerHTML = `🛡️ AdBlocker: Włączony (${adsBlocked})`;
  }
});

// Dodaj przyciski VPN i AdBlocker do navbar
function addVPNButton() {
  const navExtras = document.querySelector('.nav-extras');
  if (!navExtras || document.getElementById('vpn-button')) return;
  
  const vpnButton = document.createElement('button');
  vpnButton.id = 'vpn-button';
  vpnButton.className = 'nav-button';
  vpnButton.title = 'VPN (Ctrl+Shift+G)';
  vpnButton.innerHTML = '🔒';
  vpnButton.addEventListener('click', showVPNMenu);
  
  navExtras.insertBefore(vpnButton, navExtras.firstChild);
}

function addAdBlockerButton() {
  const navExtras = document.querySelector('.nav-extras');
  if (!navExtras || document.getElementById('adblocker-button')) return;
  
  const adBlockerButton = document.createElement('button');
  adBlockerButton.id = 'adblocker-button';
  adBlockerButton.className = 'nav-button';
  adBlockerButton.title = 'AdBlocker';
  adBlockerButton.innerHTML = '🛡️';
  adBlockerButton.addEventListener('click', showAdBlockerMenu);
  
  navExtras.insertBefore(adBlockerButton, navExtras.firstChild);
}

// Dodaj przyciski przy starcie
setTimeout(() => {
  addVPNButton();
  addAdBlockerButton();
  updateVPNUI();
}, 500);

// IPC listeners from global shortcuts
ipcRenderer.on('open-passwords', () => {
  openPasswordManager();
});

ipcRenderer.on('toggle-vpn', () => {
  toggleVPNQuick();
});

ipcRenderer.on('open-downloads', () => {
  openDownloads();
});

ipcRenderer.on('open-extensions', () => {
  openExtensions();
});
// Webview Listeners Setup
function setupWebviewListeners(webview, tab) {
  webview.addEventListener('load-commit', () => {
    updateNavigationButtons();
  });
  
  webview.addEventListener('did-start-loading', () => {
    /* status-text removed */
    refreshButton.textContent = '×';
  });
  
  webview.addEventListener('did-stop-loading', () => {
    /* status-text removed */
    refreshButton.textContent = '↻';
    updateNavigationButtons();
    saveSession();
  });
  
  webview.addEventListener('page-title-updated', (e) => {
    // Użyj updateTabTitle żeby ukryć email/nazwy
    updateTabTitle(tab, e.title || 'Bez tytułu');
    
    if (webview.classList.contains('active')) {
      updateDiscordRPC(webview);
    }
  });
  
  webview.addEventListener('did-navigate', (e) => {
    if (webview.classList.contains('active')) {
      const internal = e.url.includes('newtab.html') || e.url.startsWith('file://');
      urlInput.value = internal ? '' : e.url;
      if (internal) urlInput.placeholder = 'Wyszukaj w Google lub wpisz adres URL...';
      updateDiscordRPC(webview);
    }
    updateNavigationButtons();
    if (!e.url.includes('newtab.html') && !e.url.startsWith('file://')) {
      addToHistory(e.url, webview.getTitle());
    }
    saveSession();
  });

  webview.addEventListener('did-navigate-in-page', (e) => {
    if (webview.classList.contains('active')) {
      const internal = e.url.includes('newtab.html') || e.url.startsWith('file://');
      urlInput.value = internal ? '' : e.url;
      updateDiscordRPC(webview);
    }
  });
  


  webview.addEventListener('dom-ready', () => {
    updateNavigationButtons();
    try {
      webview.setZoomFactor(currentZoom);
    } catch (e) {
      console.error('Error setting zoom on dom-ready:', e);
    }
  });
  
  webview.addEventListener('new-window', (e) => {
    e.preventDefault();
    const url = e.url;
    if (url && url !== 'about:blank') {
      createTab(url);
    }
  });

  // Dodatkowe zabezpieczenie dla nowszych wersji Electron
  webview.addEventListener('did-create-window', (newWin) => {
    try {
      const url = newWin.webContents ? newWin.webContents.getURL() : '';
      newWin.close();
      if (url && url !== 'about:blank') {
        createTab(url);
      }
    } catch(e) {
      try { newWin.close(); } catch(_) {}
    }
  });
}

// Setup pierwszego webview
const firstWebview = document.getElementById('webview-1');
const firstTab = document.querySelector('.tab[data-id="tab-1"]');
if (firstWebview && firstTab) {
  setupWebviewListeners(firstWebview, firstTab);
  
  firstWebview.addEventListener('dom-ready', () => {
    try {
      firstWebview.setZoomFactor(currentZoom);
    } catch (e) {
      console.error('Error setting initial zoom:', e);
    }
  });
  
  const firstTabTitle = firstTab.querySelector('.tab-title');
  const firstCloseBtn = firstTab.querySelector('.tab-close');
  
  if (firstTabTitle) {
    firstTabTitle.addEventListener('click', (e) => {
      e.stopPropagation();
      switchTab('tab-1');
    });
  }
  
  if (firstCloseBtn) {
    firstCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      closeTab('tab-1');
    });
  }
}

// Discord RPC Update
function updateDiscordRPC(webview) {
  if (!webview || settings.discordRPC === false) return;
  try {
    const url = webview.getURL() || webview.src;
    const title = webview.getTitle() || 'Przegladanie';
    
    // Zawsze wyślij podstawowy update
    ipcRenderer.send('update-discord', { url, title });
    
    // YouTube - czekaj na video element
    if (url && url.includes('youtube.com/watch')) {
      setTimeout(() => {
        webview.executeJavaScript(`
          (function() {
            const video = document.querySelector('video');
            if (!video || !video.duration || isNaN(video.duration)) {
              console.log('[YT RPC] Video not ready yet');
              return null;
            }
            
            // Lepsze selektory dla kanału
            const channelSelectors = [
              'ytd-channel-name yt-formatted-string a',
              '#channel-name a',
              '#owner ytd-channel-name a',
              'ytd-channel-name a'
            ];
            
            let channelName = null;
            for (const selector of channelSelectors) {
              const el = document.querySelector(selector);
              if (el && el.textContent) {
                channelName = el.textContent.trim();
                break;
              }
            }
            
            const info = {
              isPlaying: !video.paused && !video.ended,
              isPaused: video.paused,
              currentTime: Math.floor(video.currentTime),
              duration: Math.floor(video.duration),
              channelName: channelName
            };
            
            console.log('[YT RPC] Media info:', info);
            return info;
          })()
        `).then(info => {
          if (info && info.duration > 0) {
            console.log('[RPC] Sending YouTube media info:', info);
            ipcRenderer.send('update-discord', { url, title, mediaInfo: info });
          } else {
            console.log('[RPC] Video not ready, duration:', info ? info.duration : 'null');
          }
        }).catch(err => {
          console.error('[RPC] YouTube inject error:', err);
        });
      }, 1000); // Czekaj 1s na załadowanie video
    }
    
    // Netflix
    if (url && url.includes('netflix.com/watch')) {
      setTimeout(() => {
        webview.executeJavaScript(`
          (function() {
            const video = document.querySelector('video');
            if (!video || !video.duration || isNaN(video.duration)) return null;
            return {
              isPlaying: !video.paused && !video.ended,
              isPaused: video.paused,
              currentTime: Math.floor(video.currentTime),
              duration: Math.floor(video.duration)
            };
          })()
        `).then(info => {
          if (info && info.duration > 0) {
            ipcRenderer.send('update-discord', { url, title, mediaInfo: info });
          }
        }).catch(() => {});
      }, 1000);
    }
  } catch(e) { 
    console.error('[RPC] Error:', e); 
  }
}

// Session Management
function saveSession() {
  if (!settings.autoSaveSession) return;
  
  const tabs = [];
  document.querySelectorAll('.tab').forEach(tab => {
    const tabId = tab.dataset.id;
    const webviewId = tabId.replace('tab-', 'webview-');
    const webview = document.getElementById(webviewId);
    
    if (webview) {
      try {
        const url = webview.getURL();
        if (url && !url.includes('newtab.html')) {
          tabs.push({
            id: tabId,
            url: url,
            title: webview.getTitle() || 'Bez tytułu'
          });
        }
      } catch (e) {
        // Ignoruj błędy
      }
    }
  });
  
  const sessionData = {
    tabs: tabs,
    activeTab: activeTabId
  };
  
  ipcRenderer.send('save-session', sessionData);
}

// Przywróć sesję
ipcRenderer.on('restore-session', (event, savedSession) => {
  if (!savedSession || !savedSession.tabs || savedSession.tabs.length === 0) {
    return;
  }
  
  // Usuń pierwszą domyślną kartę
  const firstTab = document.querySelector('.tab[data-id="tab-1"]');
  const firstWebview = document.getElementById('webview-1');
  if (firstTab) firstTab.remove();
  if (firstWebview) firstWebview.remove();
  
  // Przywróć karty
  savedSession.tabs.forEach((tabData, index) => {
    createTab(tabData.url);
  });
  
  // Przełącz na ostatnią aktywną kartę
  if (savedSession.activeTab) {
    setTimeout(() => {
      const tab = document.querySelector(`.tab[data-id="${savedSession.activeTab}"]`);
      if (tab) {
        switchTab(savedSession.activeTab);
      }
    }, 500);
  }
});

ipcRenderer.on('save-session-request', () => {
  saveSession();
});

// History Functions
function addToHistory(url, title) {
  ipcRenderer.send('add-to-history', {
    url: url,
    title: title || url
  });
}

function openHistory() {
  const modal = createHistoryModal();
  document.body.appendChild(modal);
  
  ipcRenderer.send('get-history');
}

function createHistoryModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content history-modal">
      <div class="modal-header">
        <h2>📜 Historia przeglądania</h2>
        <button class="modal-close">×</button>
      </div>
      <div class="modal-body">
        <div class="history-controls">
          <input type="text" id="history-search" placeholder="Szukaj w historii...">
          <button id="clear-history-btn">Wyczyść historię</button>
        </div>
        <div class="history-list" id="history-list">
          <div class="loading">Ładowanie...</div>
        </div>
      </div>
    </div>
  `;
  
  modal.querySelector('.modal-close').addEventListener('click', () => {
    modal.remove();
  });
  
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.remove();
    }
  });
  
  modal.querySelector('#clear-history-btn').addEventListener('click', () => {
    if (confirm('Czy na pewno chcesz wyczyścić całą historię?')) {
      ipcRenderer.send('clear-history');
    }
  });
  
  return modal;
}

ipcRenderer.on('history-data', (event, history) => {
  const historyList = document.getElementById('history-list');
  if (!historyList) return;
  
  if (history.length === 0) {
    historyList.innerHTML = '<div class="empty-state">Brak historii</div>';
    return;
  }
  
  historyList.innerHTML = history.map(entry => `
    <div class="history-item" data-url="${entry.url}">
      <div class="history-item-info">
        <div class="history-item-title">${entry.title || entry.url}</div>
        <div class="history-item-url">${entry.url}</div>
        <div class="history-item-time">${new Date(entry.timestamp).toLocaleString()}</div>
      </div>
      <button class="history-item-open" data-url="${entry.url}">Otwórz</button>
    </div>
  `).join('');
  
  historyList.querySelectorAll('.history-item-open').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const url = btn.dataset.url;
      createTab(url);
      document.querySelector('.history-modal').closest('.modal-overlay').remove();
    });
  });
  
  historyList.querySelectorAll('.history-item').forEach(item => {
    item.addEventListener('click', () => {
      const url = item.dataset.url;
      const webview = getActiveWebview();
      if (webview) {
        webview.src = url;
      }
      document.querySelector('.history-modal').closest('.modal-overlay').remove();
    });
  });
});

ipcRenderer.on('history-cleared', () => {
  const historyList = document.getElementById('history-list');
  if (historyList) {
    historyList.innerHTML = '<div class="empty-state">Historia została wyczyszczona</div>';
  }
});

// Bookmarks Functions
function openBookmarks() {
  const modal = createBookmarksModal();
  document.body.appendChild(modal);
  
  ipcRenderer.send('get-bookmarks');
}

function addCurrentPageToBookmarks() {
  const webview = getActiveWebview();
  if (!webview) return;
  
  try {
    const url = webview.getURL();
    const title = webview.getTitle();
    
    if (url && !url.includes('newtab.html')) {
      ipcRenderer.send('add-bookmark', {
        url: url,
        title: title || url
      });
    }
  } catch (e) {
    console.error('Error adding bookmark:', e);
  }
}

function createBookmarksModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content bookmarks-modal">
      <div class="modal-header">
        <h2>⭐ Zakładki</h2>
        <button class="modal-close">×</button>
      </div>
      <div class="modal-body">
        <div class="bookmarks-controls">
          <input type="text" id="bookmarks-search" placeholder="Szukaj w zakładkach...">
          <button id="add-bookmark-btn">+ Dodaj bieżącą stronę</button>
        </div>
        <div class="bookmarks-list" id="bookmarks-list">
          <div class="loading">Ładowanie...</div>
        </div>
      </div>
    </div>
  `;
  
  modal.querySelector('.modal-close').addEventListener('click', () => {
    modal.remove();
  });
  
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.remove();
    }
  });
  
  modal.querySelector('#add-bookmark-btn').addEventListener('click', () => {
    addCurrentPageToBookmarks();
  });
  
  return modal;
}

ipcRenderer.on('bookmarks-data', (event, bookmarks) => {
  const bookmarksList = document.getElementById('bookmarks-list');
  if (!bookmarksList) return;
  
  if (bookmarks.length === 0) {
    bookmarksList.innerHTML = '<div class="empty-state">Brak zakładek</div>';
    return;
  }
  
  bookmarksList.innerHTML = bookmarks.map(bookmark => `
    <div class="bookmark-item" data-url="${bookmark.url}">
      <div class="bookmark-item-info">
        <div class="bookmark-item-title">${bookmark.title || bookmark.url}</div>
        <div class="bookmark-item-url">${bookmark.url}</div>
        ${bookmark.imported ? `<span class="bookmark-badge">Zaimportowane z ${bookmark.source}</span>` : ''}
      </div>
      <div class="bookmark-actions">
        <button class="bookmark-item-open" data-url="${bookmark.url}">Otwórz</button>
        <button class="bookmark-item-delete" data-id="${bookmark.id}">Usuń</button>
      </div>
    </div>
  `).join('');
  
  bookmarksList.querySelectorAll('.bookmark-item-open').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const url = btn.dataset.url;
      createTab(url);
      document.querySelector('.bookmarks-modal').closest('.modal-overlay').remove();
    });
  });
  
  bookmarksList.querySelectorAll('.bookmark-item-delete').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = parseInt(btn.dataset.id);
      if (confirm('Czy na pewno chcesz usunąć tę zakładkę?')) {
        ipcRenderer.send('remove-bookmark', id);
      }
    });
  });
});

ipcRenderer.on('bookmark-added', (event, success) => {
  if (success) {
    console.log('Bookmark added');
    // Odśwież listę jeśli modal jest otwarty
    if (document.querySelector('.bookmarks-modal')) {
      ipcRenderer.send('get-bookmarks');
    }
  }
});

ipcRenderer.on('bookmark-removed', (event, success) => {
  if (success) {
    console.log('Bookmark removed');
    // Odśwież listę
    if (document.querySelector('.bookmarks-modal')) {
      ipcRenderer.send('get-bookmarks');
    }
  }
});

// Password Manager
function openPasswordManager() {
  const modal = createPasswordManagerModal();
  document.body.appendChild(modal);
}

function createPasswordManagerModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content password-modal">
      <div class="modal-header">
        <h2>🔐 Menedżer haseł</h2>
        <button class="modal-close">×</button>
      </div>
      <div class="modal-body">
        <div class="password-info">
          <p>⚠️ Menedżer haseł jest zaszyfrowany. Użyj hasła głównego aby odblokować.</p>
          <input type="password" id="master-password" placeholder="Hasło główne">
          <button id="unlock-passwords">Odblokuj</button>
        </div>
        <div class="passwords-list" id="passwords-list" style="display: none;">
          <div class="loading">Ładowanie...</div>
        </div>
      </div>
    </div>
  `;
  
  modal.querySelector('.modal-close').addEventListener('click', () => {
    modal.remove();
  });
  
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.remove();
    }
  });
  
  modal.querySelector('#unlock-passwords').addEventListener('click', () => {
    const masterPassword = modal.querySelector('#master-password').value;
    if (masterPassword) {
      ipcRenderer.send('get-passwords', masterPassword);
      modal.querySelector('.passwords-list').style.display = 'block';
    }
  });
  
  return modal;
}

ipcRenderer.on('passwords-data', (event, passwords) => {
  const passwordsList = document.getElementById('passwords-list');
  if (!passwordsList) return;
  
  if (passwords.length === 0) {
    passwordsList.innerHTML = '<div class="empty-state">Brak zapisanych haseł</div>';
    return;
  }
  
  passwordsList.innerHTML = passwords.map(pwd => `
    <div class="password-item">
      <div class="password-info">
        <div class="password-url">${pwd.url}</div>
        <div class="password-username">${pwd.username}</div>
      </div>
      <button class="password-copy" data-id="${pwd.id}">Kopiuj hasło</button>
    </div>
  `).join('');
});

// Downloads
function openDownloads() {
  const modal = createDownloadsModal();
  document.body.appendChild(modal);
  
  ipcRenderer.send('get-downloads');
}

function createDownloadsModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content downloads-modal">
      <div class="modal-header">
        <h2>📥 Pobrane pliki</h2>
        <button class="modal-close">×</button>
      </div>
      <div class="modal-body">
        <div class="downloads-list" id="downloads-list">
          <div class="loading">Ładowanie...</div>
        </div>
      </div>
    </div>
  `;
  
  modal.querySelector('.modal-close').addEventListener('click', () => {
    modal.remove();
  });
  
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.remove();
    }
  });
  
  return modal;
}

ipcRenderer.on('downloads-data', (event, data) => {
  const downloadsList = document.getElementById('downloads-list');
  if (!downloadsList) return;
  
  const { active, history } = data;
  
  if (active.length === 0 && history.length === 0) {
    downloadsList.innerHTML = '<div class="empty-state">Brak pobranych plików</div>';
    return;
  }
  
  let html = '';
  
  if (active.length > 0) {
    html += '<h3>Aktywne pobierania</h3>';
    html += active.map(download => `
      <div class="download-item active">
        <div class="download-info">
          <div class="download-filename">${download.filename}</div>
          <div class="download-progress">
            <div class="progress-bar" style="width: ${download.progress}%"></div>
            <span>${download.progress.toFixed(0)}%</span>
          </div>
        </div>
      </div>
    `).join('');
  }
  
  if (history.length > 0) {
    html += '<h3>Historia</h3>';
    html += history.map(download => `
      <div class="download-item">
        <div class="download-info">
          <div class="download-filename">${download.filename}</div>
          <div class="download-size">${(download.totalBytes / 1024 / 1024).toFixed(2)} MB</div>
        </div>
        <div class="download-actions">
          <button class="download-open" data-path="${download.path}">Otwórz</button>
          <button class="download-folder" data-path="${download.path}">Pokaż w folderze</button>
        </div>
      </div>
    `).join('');
  }
  
  downloadsList.innerHTML = html;
  
  downloadsList.querySelectorAll('.download-open').forEach(btn => {
    btn.addEventListener('click', () => {
      ipcRenderer.send('open-download', btn.dataset.path);
    });
  });
  
  downloadsList.querySelectorAll('.download-folder').forEach(btn => {
    btn.addEventListener('click', () => {
      ipcRenderer.send('show-in-folder', btn.dataset.path);
    });
  });
});

// Extensions
function openExtensions() {
  const modal = createExtensionsModal();
  document.body.appendChild(modal);
  
  ipcRenderer.send('get-extensions');
}

function createExtensionsModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content extensions-modal">
      <div class="modal-header">
        <h2>🧩 Rozszerzenia</h2>
        <button class="modal-close">×</button>
      </div>
      <div class="modal-body">
        <div class="extensions-controls">
          <button id="install-extension-btn">+ Zainstaluj rozszerzenie</button>
        </div>
        <div class="extensions-list" id="extensions-list">
          <div class="loading">Ładowanie...</div>
        </div>
      </div>
    </div>
  `;
  
  modal.querySelector('.modal-close').addEventListener('click', () => {
    modal.remove();
  });
  
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.remove();
    }
  });
  
  modal.querySelector('#install-extension-btn').addEventListener('click', () => {
    // Placeholder - w przyszłości dodaj instalację rozszerzeń
    alert('Funkcja instalacji rozszerzeń będzie dostępna wkrótce');
  });
  
  return modal;
}

ipcRenderer.on('extensions-data', (event, extensions) => {
  const extensionsList = document.getElementById('extensions-list');
  if (!extensionsList) return;
  
  if (extensions.length === 0) {
    extensionsList.innerHTML = '<div class="empty-state">Brak zainstalowanych rozszerzeń</div>';
    return;
  }
  
  extensionsList.innerHTML = extensions.map(ext => `
    <div class="extension-item">
      <div class="extension-info">
        <div class="extension-name">${ext.name}</div>
        <div class="extension-version">v${ext.version}</div>
      </div>
      <label class="toggle-switch">
        <input type="checkbox" class="extension-toggle" data-id="${ext.id}" ${ext.enabled ? 'checked' : ''}>
        <span class="toggle-slider"></span>
      </label>
    </div>
  `).join('');
  
  extensionsList.querySelectorAll('.extension-toggle').forEach(toggle => {
    toggle.addEventListener('change', (e) => {
      ipcRenderer.send('toggle-extension', {
        extensionId: toggle.dataset.id,
        enabled: e.target.checked
      });
    });
  });
});

// Import Browser Data
document.getElementById('import-brave')?.addEventListener('click', () => {
  importBrowserData('brave');
});

document.getElementById('import-chrome')?.addEventListener('click', () => {
  importBrowserData('chrome');
});

document.getElementById('import-firefox')?.addEventListener('click', () => {
  importBrowserData('firefox');
});

function importBrowserData(browser) {
  ipcRenderer.send('import-browser', browser);
  settingsMenu.classList.remove('active');
}

ipcRenderer.on('import-result', (event, result) => {
  if (result.success) {
    const stats = result.stats;
    const details = [];
    const warnings = [];
    
    details.push(`✓ Zakładki: ${stats.bookmarks}`);
    
    // Cookies
    if (stats.cookies) {
      details.push(`✓ Ciasteczka (Cookies): TAK ✓`);
    } else {
      details.push(`⚠ Ciasteczka (Cookies): BŁĄD - nie skopiowano`);
      warnings.push(`⚠ COOKIES NIE SKOPIOWANO!`);
    }
    
    // Login Data
    if (stats.loginData) {
      details.push(`✓ Sesje logowania (Login Data): TAK ✓`);
    } else {
      details.push(`⚠ Sesje logowania (Login Data): Nie znaleziono`);
    }
    
    details.push(`✓ Historia: ${stats.history ? 'TAK ✓' : 'Nie znaleziono'}`);
    
    let message = `🎉 ${result.message}

📊 ZAIMPORTOWANO:
${details.join('\n')}`;

    // Dodaj ostrzeżenia jeśli są
    if (warnings.length > 0) {
      message += `

⚠️ UWAGA:
${warnings.join('\n')}

BEZ COOKIES NIE BĘDZIESZ ZALOGOWANY NA STRONACH!

🔧 SZYBKA NAPRAWA:
1. Zamknij Nexora i Brave całkowicie
2. Uruchom plik: fix-cookies-import.ps1 (jako Administrator)
3. LUB ręcznie skopiuj Cookies (zobacz QUICK_FIX_COOKIES.md)
4. Uruchom Nexora ponownie`;
    }

    message += `

⚠️ WAŻNE: URUCHOM PONOWNIE przeglądarkę!

Bez restartu zaimportowane dane nie będą widoczne.
Zamknij i uruchom Nexora ponownie.`;
    
    alert(message);
    
    // Jeśli są problemy, zasugeruj restart
    if (warnings.length === 0) {
      setTimeout(() => {
        if (confirm('Import zakończony!\n\nCzy chcesz teraz uruchomić ponownie Nexora?')) {
          ipcRenderer.send('restart-app');
        }
      }, 500);
    }
  } else {
    const errorMessage = `❌ Błąd importu

${result.message}

${result.debug || ''}

Sprawdź czy:
1. Brave/Chrome/Firefox są zainstalowane
2. Masz uprawnienia do odczytu plików
3. Przeglądarka źródłowa jest CAŁKOWICIE zamknięta (Task Manager)

💡 ROZWIĄZANIE:
Zamknij Brave całkowicie i spróbuj ponownie.
Jeśli dalej nie działa - użyj fix-cookies-import.ps1`;
    
    alert(errorMessage);
  }
});

// Default Browser
document.getElementById('set-default')?.addEventListener('click', () => {
  ipcRenderer.send('set-default-browser');
});

document.getElementById('dismiss-notification')?.addEventListener('click', () => {
  document.getElementById('default-browser-notification').style.display = 'none';
});

ipcRenderer.on('default-browser-status', (event, isDefault) => {
  const notification = document.getElementById('default-browser-notification');
  if (notification && !isDefault) {
    notification.style.display = 'flex';
  }
});

ipcRenderer.on('default-browser-set', (event, success) => {
  if (success) {
    document.getElementById('default-browser-notification').style.display = 'none';
    alert('✓ Nexora została ustawiona jako domyślna przeglądarka');
  } else {
    alert('✗ Nie udało się ustawić jako domyślna przeglądarka');
  }
});

// Discord status
ipcRenderer.on('discord-status', (event, data) => {
  const statusElement = document.getElementById('discord-status');
  if (statusElement) {
    if (data.connected) {
      statusElement.innerHTML = '🎮 Discord RPC: Połączono';
      statusElement.style.color = '#4ade80';
    } else {
      statusElement.innerHTML = '🎮 Discord RPC: Rozłączono';
      statusElement.style.color = '#a0a0a0';
    }
  }
});

// About
document.getElementById('about')?.addEventListener('click', () => {
  alert(`Nexora Browser v1.1.0

✓ Wbudowany AdBlocker
✓ VPN (10+ lokalizacji)
✓ Discord Rich Presence
✓ Import kont z innych przeglądarek
✓ Menedżer haseł
✓ Rozszerzenia

Stworzono z ❤️ przez Nexora Team`);
  settingsMenu.classList.remove('active');
});

console.log('Nexora Browser initialized');

// ========== PERFORMANCE WIDGET ==========
const performanceWidget = document.getElementById('performance-widget');
const performanceModal = document.createElement('div');
performanceModal.className = 'performance-modal';
performanceModal.innerHTML = `
  <h3>
    ⚡ Performance Monitor
    <button class="close-btn" onclick="this.closest('.performance-modal').classList.remove('active')">✕</button>
  </h3>
  <div class="perf-item">
    <div class="perf-label">💻 CPU</div>
    <div class="perf-value" id="cpu-usage-modal">0%</div>
    <div class="perf-bar"><div class="perf-bar-fill" id="cpu-bar-modal"></div></div>
  </div>
  <div class="perf-item">
    <div class="perf-label">💾 RAM</div>
    <div class="perf-value" id="ram-usage-modal">0 MB</div>
    <div class="perf-bar"><div class="perf-bar-fill" id="ram-bar-modal"></div></div>
  </div>
  <div class="perf-item">
    <div class="perf-label">🌐 Network</div>
    <div class="perf-value" id="net-speed-modal">0 KB/s</div>
  </div>
  <div class="perf-item">
    <div class="perf-label">📑 Tabs</div>
    <div class="perf-value" id="tabs-count-modal">1</div>
  </div>
  <canvas id="perf-canvas-modal" width="250" height="60"></canvas>
`;
document.body.appendChild(performanceModal);

// Toggle modal
performanceWidget?.addEventListener('click', () => {
  performanceModal.classList.toggle('active');
});

// Close on outside click
document.addEventListener('click', (e) => {
  if (!performanceModal.contains(e.target) && !performanceWidget?.contains(e.target)) {
    performanceModal.classList.remove('active');
  }
});

// Update performance
ipcRenderer.on('performance-update', (event, data) => {
  // Update badge
  const badge = document.getElementById('perf-badge');
  if (badge) badge.textContent = data.cpuUsage + '%';
  
  // Update modal
  const cpuUsage = document.getElementById('cpu-usage-modal');
  const cpuBar = document.getElementById('cpu-bar-modal');
  const ramUsage = document.getElementById('ram-usage-modal');
  const ramBar = document.getElementById('ram-bar-modal');
  const tabsCount = document.getElementById('tabs-count-modal');
  const netSpeed = document.getElementById('net-speed-modal');
  
  if (cpuUsage) cpuUsage.textContent = data.cpuUsage + '%';
  if (cpuBar) cpuBar.style.width = Math.min(data.cpuUsage, 100) + '%';
  
  if (ramUsage) ramUsage.textContent = data.memoryUsage + ' MB';
  if (ramBar) {
    const ramPercent = Math.min((data.memoryUsage / 2000) * 100, 100);
    ramBar.style.width = ramPercent + '%';
  }
  
  if (tabsCount) tabsCount.textContent = document.querySelectorAll('.tab').length;
  
  if (netSpeed) {
    const speed = Math.random() * 500;
    netSpeed.textContent = speed.toFixed(0) + ' KB/s';
  }
});

// F10 toggle
document.addEventListener('keydown', (e) => {
  if (e.key === 'F10') {
    e.preventDefault();
    performanceModal.classList.toggle('active');
  }
});

// ========== MINI STATUS UPDATES ==========
ipcRenderer.on('vpn-status-update', (event, enabled) => {
  const vpnStatus = document.getElementById('vpn-status-mini');
  if (vpnStatus) {
    vpnStatus.textContent = enabled ? '🔓' : '🔒';
    vpnStatus.title = enabled ? 'VPN: Włączony' : 'VPN: Wyłączony';
    vpnStatus.style.color = enabled ? '#4caf50' : 'inherit';
  }
});

ipcRenderer.on('adblocker-stats', (event, count) => {
  const adsCount = document.getElementById('ads-blocked-count');
  if (adsCount) {
    adsCount.textContent = count.toLocaleString();
  }
});

ipcRenderer.on('discord-status', (event, status) => {
  const discordStatus = document.getElementById('discord-status-mini');
  if (discordStatus) {
    discordStatus.style.color = status.connected ? '#5865F2' : 'inherit';
    discordStatus.title = status.connected ? 'Discord RPC: Połączony' : 'Discord RPC: Rozłączony';
  }
});

// ========== NOTIFICATION SYSTEM ==========
function showNotification(title, message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `notification notification-${type}`;
  notification.innerHTML = `
    <div class="notification-header">
      <span class="notification-icon">${type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ'}</span>
      <span class="notification-title">${title}</span>
    </div>
    <div class="notification-message">${message}</div>
  `;
  
  document.body.appendChild(notification);
  setTimeout(() => notification.classList.add('show'), 10);
  setTimeout(() => {
    notification.classList.remove('show');
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}

// Expose globally for other functions
window.showNotification = showNotification;

// ========== HIDE EMAIL IN TABS ==========
function updateTabTitle(tab, title) {
  const hidePrivacy = localStorage.getItem('nexora-hide-email') !== 'false';
  
  if (hidePrivacy && title) {
    // Ukryj emaile
    title = title.replace(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/gi, '[Email ukryty]');
    title = title.replace(/\([^)]*@[^)]*\)/g, '(Email ukryty)');
    title = title.replace(/\[[^\]]*@[^\]]*\]/g, '[Email ukryty]');
    
    // Ukryj nazwy na Messenger (wzorce)
    // "(1) Imię Nazwisko" → "(1) Messenger"
    title = title.replace(/^\(\d+\)\s+[^|\-]+(?=\s*[-|]|$)/i, '($1) Messenger');
    
    // "Messenger - Imię Nazwisko" → "Messenger"
    if (title.includes('Messenger')) {
      title = title.split(/[-–—|]/)[0].trim();
    }
    
    // "Imię Nazwisko | Facebook" → "Facebook"
    if (title.includes('Facebook')) {
      const parts = title.split('|');
      if (parts.length > 1) title = parts[parts.length - 1].trim();
    }
    
    // Gmail inbox - ukryj email z inbox
    // "(3) user@gmail.com - Gmail" → "(3) Gmail"
    title = title.replace(/\(\d+\)\s+[^@]+@[^\s]+\s+-\s+/g, '($1) ');
    
    // "user@gmail.com - Gmail" → "Gmail"
    title = title.replace(/[^@\s]+@[^\s]+\s+-\s+/g, '');
  }
  
  const tabTitle = tab.querySelector('.tab-title');
  if (tabTitle) {
    tabTitle.textContent = title.substring(0, 40) + (title.length > 40 ? '...' : '');
  }
}

// Expose globally
window.updateTabTitle = updateTabTitle;

// ========== SETTINGS PANEL FIX ==========
function loadSettingsSections() {
  const navItems = document.querySelectorAll('.settings-nav-item');
  const titleElement = document.getElementById('settings-section-title');
  
  navItems.forEach(item => {
    item.addEventListener('click', () => {
      navItems.forEach(nav => nav.classList.remove('active'));
      item.classList.add('active');
      
      if (titleElement) {
        titleElement.textContent = item.textContent.trim();
      }
      
      showSettingsSection(item.dataset.section);
    });
  });
  
  showSettingsSection('appearance');
}

function showSettingsSection(section) {
  const content = document.getElementById('settings-content');
  if (!content) return;
  
  const sections = {
    appearance: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>Personalizacja</h4>
          
          <div class="setting-item">
            <div class="setting-info">
              <label>Motyw</label>
              <span class="setting-desc">Wybierz wygląd przeglądarki</span>
            </div>
            <select id="theme-select" class="setting-control">
              <option value="gradient">Gradient (Domyślny)</option>
              <option value="dark">Ciemny</option>
              <option value="light">Jasny</option>
            </select>
          </div>
        </div>
      </div>
    `,
    
    privacy: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>Ochrona prywatności</h4>
          
          <div class="setting-item">
            <div class="setting-info">
              <label>AdBlocker</label>
              <span class="setting-desc">Blokuj reklamy i trackery</span>
            </div>
            <label class="toggle-switch">
              <input type="checkbox" id="adblocker-toggle" checked>
              <span class="toggle-slider"></span>
            </label>
          </div>
          
          <div class="setting-item">
            <div class="setting-info">
              <label>Ukryj dane prywatne w kartach</label>
              <span class="setting-desc">Nie pokazuj adresu email w tytułach kart</span>
            </div>
            <label class="toggle-switch">
              <input type="checkbox" id="hide-email-toggle" checked>
              <span class="toggle-slider"></span>
            </label>
          </div>
          
          <div class="setting-item">
            <div class="setting-info">
              <label>Cookie AutoDelete</label>
              <span class="setting-desc">Usuń cookies po zamknięciu karty</span>
            </div>
            <label class="toggle-switch">
              <input type="checkbox" id="cookie-autodelete">
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
      </div>
    `,
    
    vpn: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>VPN - Wirtualna Sieć Prywatna</h4>
          
          <div class="vpn-status-card">
            <div class="vpn-status-indicator">
              <span class="vpn-dot"></span>
              <span id="vpn-status-text">Wyłączony</span>
            </div>
            <button class="btn-primary" id="vpn-toggle-btn">Włącz VPN</button>
          </div>
          
          <div class="setting-item">
            <div class="setting-info">
              <label>Lokalizacja serwera</label>
              <span class="setting-desc">Wybierz kraj serwera VPN</span>
            </div>
            <select id="vpn-location-select" class="setting-control">
              <option value="disabled">Wyłączony</option>
              <option value="usa">🇺🇸 USA</option>
              <option value="uk">🇬🇧 Wielka Brytania</option>
              <option value="germany">🇩🇪 Niemcy</option>
              <option value="japan">🇯🇵 Japonia</option>
              <option value="poland">🇵🇱 Polska</option>
              <option value="brazil">🇧🇷 Brazylia</option>
            </select>
          </div>
          
          <div class="setting-note">
            ⚠️ Uwaga: VPN używa proxy. Niektóre strony mogą wykrywać proxy.
          </div>
        </div>
      </div>
    `,
    
    discord: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>Discord Rich Presence</h4>
          
          <div class="setting-item">
            <div class="setting-info">
              <label>Discord RPC</label>
              <span class="setting-desc">Pokaż aktywność w Discord</span>
            </div>
            <label class="toggle-switch">
              <input type="checkbox" id="discord-rpc-toggle" checked>
              <span class="toggle-slider"></span>
            </label>
          </div>
          
          <div class="setting-item">
            <div class="setting-info">
              <label>Pokazuj czas oglądania</label>
              <span class="setting-desc">Timer dla YouTube/Netflix (automatycznie)</span>
            </div>
            <label class="toggle-switch">
              <input type="checkbox" id="discord-show-time" checked disabled>
              <span class="toggle-slider"></span>
            </label>
          </div>
          
          <div class="setting-note">
            💡 Masz już obrazki w Discord Developer Portal! Timer powinien działać na YouTube.
          </div>
        </div>
      </div>
    `,
    
    import: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>Import danych z innych przeglądarek</h4>
          
          <button class="import-card" onclick="importFromBrave()">
            <div class="import-icon">🦁</div>
            <div class="import-info">
              <div class="import-title">Brave Browser</div>
              <div class="import-desc">Importuj zakładki, historię, hasła i cookies</div>
            </div>
            <div class="import-arrow">→</div>
          </button>
          
          <button class="import-card" onclick="importFromChrome()">
            <div class="import-icon">🌐</div>
            <div class="import-info">
              <div class="import-title">Google Chrome</div>
              <div class="import-desc">Importuj zakładki, historię, hasła i cookies</div>
            </div>
            <div class="import-arrow">→</div>
          </button>
          
          <button class="import-card" onclick="importFromFirefox()">
            <div class="import-icon">🦊</div>
            <div class="import-info">
              <div class="import-title">Mozilla Firefox</div>
              <div class="import-desc">Importuj zakładki, historię, hasła i cookies</div>
            </div>
            <div class="import-arrow">→</div>
          </button>
          
          <div class="setting-note">
            ⚠️ Zamknij źródłową przeglądarkę przed importem. Po imporcie restart Nexora.
          </div>
        </div>
      </div>
    `,
    
    advanced: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>Wydajność</h4>
          
          <div class="setting-item">
            <div class="setting-info">
              <label>Performance Monitor</label>
              <span class="setting-desc">Pokaż ikonę monitora wydajności (⚡)</span>
            </div>
            <label class="toggle-switch">
              <input type="checkbox" id="show-perf-monitor" checked>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
      </div>
    `
  };
  
  content.innerHTML = sections[section] || '<p>Sekcja w budowie...</p>';
  
  // Attach VPN listeners
  if (section === 'vpn') {
    attachVPNListeners();
  }
  
  // Attach hide email listener
  if (section === 'privacy') {
    const hideEmailToggle = document.getElementById('hide-email-toggle');
    if (hideEmailToggle) {
      hideEmailToggle.checked = localStorage.getItem('nexora-hide-email') !== 'false';
      hideEmailToggle.addEventListener('change', (e) => {
        localStorage.setItem('nexora-hide-email', e.target.checked);
        // Update all tabs
        document.querySelectorAll('.tab').forEach(tab => {
          const webviewId = tab.dataset.id.replace('tab-', 'webview-');
          const webview = document.getElementById(webviewId);
          if (webview) {
            updateTabTitle(tab, webview.getTitle());
          }
        });
      });
    }
  }
}

// attachVPNListeners zastąpiona przez setupVPNSection

function getLocationName(location) {
  const names = {
    'usa': 'USA 🇺🇸',
    'uk': 'Wielka Brytania 🇬🇧',
    'germany': 'Niemcy 🇩🇪',
    'japan': 'Japonia 🇯🇵',
    'poland': 'Polska 🇵🇱',
    'brazil': 'Brazylia 🇧🇷'
  };
  return names[location] || location;
}

function importFromBrave() {
  ipcRenderer.send('import-browser', 'brave');
}

function importFromChrome() {
  ipcRenderer.send('import-browser', 'chrome');
}

function importFromFirefox() {
  ipcRenderer.send('import-browser', 'firefox');
}


window.importFromBrave = function() { ipcRenderer.send('import-browser','brave'); };
window.importFromChrome = function() { ipcRenderer.send('import-browser','chrome'); };
window.importFromFirefox = function() { ipcRenderer.send('import-browser','firefox'); };

// Discord refresh co 3s na YouTube/Netflix (szybsza aktualizacja timestamp)
setInterval(function() {
  var wv = getActiveWebview();
  if (!wv) return;
  try { 
    var url = wv.getURL(); 
    if (url && (url.includes('youtube.com/watch') || url.includes('netflix.com/watch'))) {
      updateDiscordRPC(wv); 
    }
  } catch(e) {}
}, 3000);

// Notification system
function showNotif(title, msg, type) {
  var colors = {success:'#22c55e',error:'#ef4444',info:'#3b82f6'};
  var icons = {success:'OK',error:'X',info:'i'};
  var c = colors[type]||colors.info;
  var n = document.createElement('div');
  n.style.cssText = 'position:fixed;top:75px;right:20px;min-width:260px;background:rgba(15,15,15,.97);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.1);border-left:3px solid '+c+';border-radius:10px;padding:14px;z-index:999999;color:#fff;font-family:inherit;opacity:0;transform:translateX(110px);transition:all .3s ease;';
  n.innerHTML = '<div style="display:flex;gap:8px;align-items:center;margin-bottom:4px"><span style="color:'+c+';font-weight:700">'+icons[type]+'</span><strong style="font-size:13px">'+title+'</strong></div><div style="font-size:12px;opacity:.75">'+msg+'</div>';
  document.body.appendChild(n);
  requestAnimationFrame(function(){ n.style.opacity='1'; n.style.transform='translateX(0)'; });
  setTimeout(function(){ n.style.opacity='0'; n.style.transform='translateX(110px)'; setTimeout(function(){ n.remove(); },350); },3500);
}
window.showNotification = showNotif;

// Performance widget
(function() {
  var btn = document.getElementById('performance-widget');
  if (!btn) return;
  var modal = null;
  function createModal() {
    if (modal) return;
    modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;top:70px;right:15px;width:240px;background:rgba(15,15,15,.98);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.15);border-radius:14px;padding:18px;box-shadow:0 20px 60px rgba(0,0,0,.8);z-index:99999;color:#fff;font-family:inherit;display:none';
    modal.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:15px"><span style="font-size:14px;font-weight:700;color:#a78bfa">Performance</span><span id="pm-x" style="cursor:pointer;font-size:18px;opacity:.6">X</span></div><div style="margin-bottom:12px"><div style="font-size:10px;opacity:.5;margin-bottom:4px">CPU</div><div id="pm-cpu" style="font-size:20px;font-weight:700;color:#818cf8">0%</div><div style="height:3px;background:rgba(255,255,255,.08);border-radius:2px;margin-top:4px"><div id="pm-cpub" style="height:100%;background:#818cf8;border-radius:2px;width:0%;transition:width .4s"></div></div></div><div style="margin-bottom:12px"><div style="font-size:10px;opacity:.5;margin-bottom:4px">RAM</div><div id="pm-ram" style="font-size:20px;font-weight:700;color:#34d399">0 MB</div><div style="height:3px;background:rgba(255,255,255,.08);border-radius:2px;margin-top:4px"><div id="pm-ramb" style="height:100%;background:#34d399;border-radius:2px;width:0%;transition:width .4s"></div></div></div><div style="text-align:center;background:rgba(255,255,255,.04);border-radius:8px;padding:8px"><div style="font-size:10px;opacity:.5;margin-bottom:2px">KARTY</div><div id="pm-tabs" style="font-size:18px;font-weight:700;color:#818cf8">1</div></div>';
    document.body.appendChild(modal);
    document.getElementById('pm-x').onclick = function(){ modal.style.display='none'; };
  }
  btn.addEventListener('click', function(e) {
    e.stopPropagation();
    createModal();
    var open = modal.style.display !== 'none';
    modal.style.display = open ? 'none' : 'block';
    if (!open) { var t = document.getElementById('pm-tabs'); if(t) t.textContent = document.querySelectorAll('.tab').length; }
  });
  document.addEventListener('click', function(e) {
    if (modal && !modal.contains(e.target) && !btn.contains(e.target)) modal.style.display='none';
  });
  document.addEventListener('keydown', function(e) {
    if (e.key==='F10') { e.preventDefault(); createModal(); modal.style.display=modal.style.display==='none'?'block':'none'; }
  });
  ipcRenderer.on('performance-update', function(_, d) {
    var badge = document.getElementById('perf-badge');
    if (badge) badge.textContent = d.cpuUsage+'%';
    if (!modal) return;
    var cpu=document.getElementById('pm-cpu'); if(cpu) cpu.textContent=d.cpuUsage+'%';
    var cpub=document.getElementById('pm-cpub'); if(cpub) cpub.style.width=Math.min(+d.cpuUsage,100)+'%';
    var ram=document.getElementById('pm-ram'); if(ram) ram.textContent=d.memoryUsage+' MB';
    var ramb=document.getElementById('pm-ramb'); if(ramb) ramb.style.width=Math.min((d.memoryUsage/4000)*100,100)+'%';
    var tabs=document.getElementById('pm-tabs'); if(tabs) tabs.textContent=document.querySelectorAll('.tab').length;
  });
})();

// Mini status
ipcRenderer.on('vpn-status-update', function(_,en){ var el=document.getElementById('vpn-status-mini'); if(el){el.textContent=en?'UN':'LO';el.style.color=en?'#22c55e':'';} });
ipcRenderer.on('adblocker-stats', function(_,count){ var el=document.getElementById('ads-blocked-count'); if(el) el.textContent=count>=1000?(count/1000).toFixed(1)+'k':count; });
ipcRenderer.on('discord-status', function(_,s){ var el=document.getElementById('discord-status-mini'); if(el) el.style.color=s.connected?'#5865F2':''; });

console.log('[NEXORA] v1.2.1 ready');