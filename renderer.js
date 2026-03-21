const { ipcRenderer, shell } = require('electron');

let tabCounter = 1;
let activeTabId = 'tab-1';
let currentZoom = 0.9;
let sessionData = { tabs: [], activeTab: null };
let vpnEnabled = false;
let currentVPNLocation = 'disabled';
let adBlockerEnabled = true;
let adsBlocked = 0;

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

ipcRenderer.send('get-settings');
ipcRenderer.on('settings-data', (event, data) => {
  settings = { ...settings, ...data };
  currentZoom = settings.defaultZoom || 0.9;
  vpnEnabled = settings.vpnEnabled || false;
  currentVPNLocation = settings.vpnLocation || 'disabled';
  document.querySelectorAll('.webview').forEach(wv => {
    try { wv.setZoomFactor(currentZoom); } catch(e) {}
  });
  updateVPNUI();
});

// ─────────────────────────────────────────────
// SCREENSHOT TOOL
// ─────────────────────────────────────────────
const screenshotOverlay = document.getElementById('screenshot-overlay');
let screenshotMode = 'selection';
let isSelecting = false;
let selectionStart = { x: 0, y: 0 };
let selectionEnd = { x: 0, y: 0 };

function openScreenshotTool() {
  if (screenshotOverlay) screenshotOverlay.style.display = 'block';
  screenshotMode = 'selection';
  document.querySelectorAll('.screenshot-btn').forEach(btn => btn.classList.remove('active'));
  document.getElementById('screenshot-selection')?.classList.add('active');
}

function closeScreenshotTool() {
  if (screenshotOverlay) screenshotOverlay.style.display = 'none';
  isSelecting = false;
}

document.getElementById('screenshot-full')?.addEventListener('click', () => { screenshotMode = 'full'; captureScreenshot(); });
document.getElementById('screenshot-visible')?.addEventListener('click', () => { screenshotMode = 'visible'; captureScreenshot(); });
document.getElementById('screenshot-selection')?.addEventListener('click', () => {
  screenshotMode = 'selection';
  document.querySelectorAll('.screenshot-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('screenshot-selection')?.classList.add('active');
});
document.getElementById('screenshot-cancel')?.addEventListener('click', closeScreenshotTool);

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

screenshotCanvas?.addEventListener('mouseup', () => {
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
  screenshotCtx.strokeStyle = '#667eea';
  screenshotCtx.lineWidth = 2;
  screenshotCtx.strokeRect(x, y, width, height);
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
  if (width < 10 || height < 10) { closeScreenshotTool(); return; }
  webview.capturePage({ x, y, width, height }).then(image => { saveScreenshot(image); closeScreenshotTool(); });
}

function captureScreenshot() {
  const webview = getActiveWebview();
  if (!webview) return;
  if (screenshotMode === 'full') {
    webview.executeJavaScript('({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })').then(size => {
      webview.capturePage({ x: 0, y: 0, width: size.width, height: size.height }).then(saveScreenshot);
      closeScreenshotTool();
    });
  } else {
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
    filters: [{ name: 'PNG Images', extensions: ['png'] }, { name: 'JPEG Images', extensions: ['jpg'] }]
  }).then(result => {
    if (!result.canceled && result.filePath) fs.writeFileSync(result.filePath, image.toPNG());
  });
}

// ─────────────────────────────────────────────
// TAB GROUPS
// ─────────────────────────────────────────────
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
  tab.dataset.group = groupId;
  const indicator = tab.querySelector('.tab-group-indicator');
  if (indicator) { indicator.style.backgroundColor = group.color; indicator.style.display = 'block'; }
  if (!group.tabs.includes(tabId)) { group.tabs.push(tabId); saveTabGroups(); }
}

function removeTabFromGroup(tabId) {
  const tab = document.querySelector(`[data-id="${tabId}"]`);
  if (!tab) return;
  const groupId = tab.dataset.group;
  if (!groupId) return;
  const group = tabGroups.find(g => g.id === groupId);
  if (group) { group.tabs = group.tabs.filter(id => id !== tabId); saveTabGroups(); }
  tab.dataset.group = '';
  const indicator = tab.querySelector('.tab-group-indicator');
  if (indicator) indicator.style.display = 'none';
}

function saveTabGroups() {
  localStorage.setItem('nexora-tab-groups', JSON.stringify(tabGroups));
}

function deleteGroup(groupId) {
  tabGroups = tabGroups.filter(g => g.id !== groupId);
  saveTabGroups();
  document.querySelector('.tab-groups-modal')?.closest('.modal-overlay')?.remove();
}
window.deleteGroup = deleteGroup;

function createNewGroup() {
  const name = prompt('Nazwa grupy:');
  if (name) {
    createTabGroup(name, groupColors[tabGroups.length % groupColors.length]);
    document.querySelector('.tab-groups-modal')?.closest('.modal-overlay')?.remove();
  }
}
window.createNewGroup = createNewGroup;

document.getElementById('tab-groups')?.addEventListener('click', () => {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content tab-groups-modal">
      <div class="modal-header"><h2>📁 Grupy kart</h2><button class="modal-close">×</button></div>
      <div class="modal-body">
        <div class="groups-list">
          ${tabGroups.length === 0 ? '<div class="empty-state">Brak grup</div>' : tabGroups.map(group => `
            <div class="group-item" style="border-left:4px solid ${group.color};padding:10px;margin-bottom:8px;background:rgba(255,255,255,.04);border-radius:8px;display:flex;justify-content:space-between;align-items:center">
              <span class="group-name" style="font-weight:600">${group.name}</span>
              <span class="group-count" style="opacity:.5;font-size:12px">${group.tabs.length} kart</span>
              <button onclick="deleteGroup('${group.id}')" style="background:none;border:none;color:#ef4444;cursor:pointer;font-size:16px">✕</button>
            </div>`).join('')}
        </div>
        <button class="modal-btn modal-btn-primary" onclick="createNewGroup()" style="margin-top:12px;width:100%;padding:10px;background:#6366f1;color:#fff;border:none;border-radius:8px;cursor:pointer">+ Nowa grupa</button>
      </div>
    </div>`;
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  document.body.appendChild(modal);
});

// ─────────────────────────────────────────────
// SETTINGS PANEL
// ─────────────────────────────────────────────
document.getElementById('settings')?.addEventListener('click', () => {
  document.getElementById('settings-panel')?.classList.add('active');
  loadSettingsSections();
});

document.getElementById('settings-panel-close')?.addEventListener('click', () => {
  document.getElementById('settings-panel')?.classList.remove('active');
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
  showSettingsSection('appearance');
}

function showSettingsSection(section) {
  const content = document.getElementById('settings-content');
  if (!content) return;
  const sections = {
    general: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>🎨 Wygląd i personalizacja</h4>
          <div class="setting-item">
            <div class="setting-info"><label>Motyw</label><span class="setting-desc">Wybierz wygląd przeglądarki</span></div>
            <select id="theme-select" class="setting-control">
              <option value="gradient">Gradient (Domyślny)</option>
              <option value="dark">Ciemny</option>
              <option value="light">Jasny</option>
              <option value="oled">OLED Black</option>
            </select>
          </div>
          <div class="setting-item">
            <div class="setting-info"><label>Pokaż Performance Monitor</label><span class="setting-desc">Ikona ⚡ w pasku nawigacji</span></div>
            <label class="toggle-switch">
              <input type="checkbox" id="show-perf-monitor" ${localStorage.getItem('nexora-show-perf') !== 'false' ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
      </div>`,

    appearance: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>🎨 Wygląd i personalizacja</h4>
          <div class="setting-item">
            <div class="setting-info"><label>Motyw</label><span class="setting-desc">Wybierz wygląd przeglądarki</span></div>
            <select id="theme-select" class="setting-control">
              <option value="gradient">Gradient (Domyślny)</option>
              <option value="dark">Ciemny</option>
              <option value="light">Jasny</option>
              <option value="oled">OLED Black</option>
            </select>
          </div>
        </div>
      </div>`,

    privacy: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>🔒 Ochrona prywatności</h4>
          <div class="setting-item">
            <div class="setting-info"><label>AdBlocker</label><span class="setting-desc">Blokuj reklamy i trackery</span></div>
            <label class="toggle-switch">
              <input type="checkbox" id="adblocker-toggle" ${adBlockerEnabled ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
          <div class="setting-item">
            <div class="setting-info"><label>Ukryj dane prywatne w kartach</label><span class="setting-desc">Nie pokazuj adresu email w tytułach kart</span></div>
            <label class="toggle-switch">
              <input type="checkbox" id="hide-email-toggle" ${localStorage.getItem('nexora-hide-email') !== 'false' ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
          <div class="setting-item">
            <div class="setting-info"><label>Cookie AutoDelete</label><span class="setting-desc">Usuń cookies po zamknięciu karty</span></div>
            <label class="toggle-switch">
              <input type="checkbox" id="cookie-autodelete" ${settings.cookieAutoDelete ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>
      </div>`,

    vpn: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>🌐 VPN - Wirtualna Sieć Prywatna</h4>
          <div class="vpn-status-card" style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:rgba(255,255,255,.04);border-radius:10px;margin-bottom:14px">
            <div class="vpn-status-indicator" style="display:flex;align-items:center;gap:8px">
              <span class="vpn-dot" style="width:8px;height:8px;border-radius:50%;background:${vpnEnabled ? '#22c55e' : '#6b7280'}"></span>
              <span id="vpn-status-text">${vpnEnabled ? 'Połączono: ' + getLocationName(currentVPNLocation) : 'Wyłączony'}</span>
            </div>
            <button class="btn-primary" id="vpn-toggle-btn" style="padding:8px 16px;background:${vpnEnabled ? '#ef4444' : '#6366f1'};color:#fff;border:none;border-radius:8px;cursor:pointer">${vpnEnabled ? 'Wyłącz VPN' : 'Włącz VPN'}</button>
          </div>
          <div class="setting-item">
            <div class="setting-info"><label>Lokalizacja serwera</label><span class="setting-desc">Wybierz kraj serwera VPN</span></div>
            <select id="vpn-location-select" class="setting-control">
              <option value="usa" ${currentVPNLocation==='usa'?'selected':''}>🇺🇸 USA</option>
              <option value="uk" ${currentVPNLocation==='uk'?'selected':''}>🇬🇧 Wielka Brytania</option>
              <option value="germany" ${currentVPNLocation==='germany'?'selected':''}>🇩🇪 Niemcy</option>
              <option value="japan" ${currentVPNLocation==='japan'?'selected':''}>🇯🇵 Japonia</option>
              <option value="poland" ${currentVPNLocation==='poland'?'selected':''}>🇵🇱 Polska</option>
              <option value="brazil" ${currentVPNLocation==='brazil'?'selected':''}>🇧🇷 Brazylia</option>
              <option value="canada" ${currentVPNLocation==='canada'?'selected':''}>🇨🇦 Kanada</option>
              <option value="australia" ${currentVPNLocation==='australia'?'selected':''}>🇦🇺 Australia</option>
              <option value="france" ${currentVPNLocation==='france'?'selected':''}>🇫🇷 Francja</option>
              <option value="netherlands" ${currentVPNLocation==='netherlands'?'selected':''}>🇳🇱 Holandia</option>
            </select>
          </div>
          <div class="setting-note" style="margin-top:10px;font-size:12px;opacity:.5">⚠️ VPN używa proxy. Niektóre strony mogą wykrywać proxy.</div>
        </div>
      </div>`,

    discord: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>🎮 Discord Rich Presence</h4>
          <div class="setting-item">
            <div class="setting-info"><label>Discord RPC</label><span class="setting-desc">Pokaż aktywność w Discord</span></div>
            <label class="toggle-switch">
              <input type="checkbox" id="discord-rpc-toggle" ${settings.discordRPC !== false ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
          <div class="setting-item">
            <div class="setting-info"><label>Pokazuj czas oglądania</label><span class="setting-desc">Timer dla YouTube/Netflix (automatycznie)</span></div>
            <label class="toggle-switch">
              <input type="checkbox" id="discord-show-time" ${settings.discordShowTime !== false ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
          <div class="setting-note" style="margin-top:10px;font-size:12px;opacity:.5">💡 Timer działa automatycznie na YouTube i Netflix gdy wideo jest odtwarzane.</div>
        </div>
      </div>`,

    import: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>📥 Import danych z innych przeglądarek</h4>
          <button class="import-card" onclick="importFromBrave()" style="width:100%;display:flex;align-items:center;gap:14px;padding:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:10px;color:#fff;cursor:pointer;margin-bottom:10px;text-align:left">
            <span style="font-size:24px">🦁</span>
            <div><div style="font-weight:600">Brave Browser</div><div style="font-size:12px;opacity:.5">Importuj zakładki, historię, hasła i cookies</div></div>
            <span style="margin-left:auto;opacity:.4">→</span>
          </button>
          <button class="import-card" onclick="importFromChrome()" style="width:100%;display:flex;align-items:center;gap:14px;padding:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:10px;color:#fff;cursor:pointer;margin-bottom:10px;text-align:left">
            <span style="font-size:24px">🌐</span>
            <div><div style="font-weight:600">Google Chrome</div><div style="font-size:12px;opacity:.5">Importuj zakładki, historię, hasła i cookies</div></div>
            <span style="margin-left:auto;opacity:.4">→</span>
          </button>
          <button class="import-card" onclick="importFromFirefox()" style="width:100%;display:flex;align-items:center;gap:14px;padding:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:10px;color:#fff;cursor:pointer;margin-bottom:10px;text-align:left">
            <span style="font-size:24px">🦊</span>
            <div><div style="font-weight:600">Mozilla Firefox</div><div style="font-size:12px;opacity:.5">Importuj zakładki, historię, hasła i cookies</div></div>
            <span style="margin-left:auto;opacity:.4">→</span>
          </button>
          <div class="setting-note" style="margin-top:10px;font-size:12px;opacity:.5">⚠️ Zamknij źródłową przeglądarkę przed importem. Po imporcie zrestartuj Nexora.</div>
        </div>
      </div>`,

    advanced: `
      <div class="settings-section">
        <div class="setting-group">
          <h4>⚙️ Wydajność i zaawansowane</h4>
          <div class="setting-item">
            <div class="setting-info"><label>Performance Monitor</label><span class="setting-desc">Pokaż ikonę monitora wydajności (⚡)</span></div>
            <label class="toggle-switch">
              <input type="checkbox" id="show-perf-monitor" ${localStorage.getItem('nexora-show-perf') !== 'false' ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
          <div class="setting-item">
            <div class="setting-info"><label>Auto-zapis sesji</label><span class="setting-desc">Zapamiętaj otwarte karty po zamknięciu</span></div>
            <label class="toggle-switch">
              <input type="checkbox" id="auto-save-session" ${settings.autoSaveSession !== false ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>
          <div class="setting-item">
            <div class="setting-info"><label>Domyślna wyszukiwarka</label><span class="setting-desc">Wyszukiwarka używana w pasku adresu</span></div>
            <select id="search-engine-select" class="setting-control">
              <option value="google" ${settings.searchEngine==='google'?'selected':''}>Google</option>
              <option value="bing" ${settings.searchEngine==='bing'?'selected':''}>Bing</option>
              <option value="duckduckgo" ${settings.searchEngine==='duckduckgo'?'selected':''}>DuckDuckGo</option>
            </select>
          </div>
          <div style="margin-top:16px;padding-top:16px;border-top:1px solid rgba(255,255,255,.08)">
            <button onclick="ipcRenderer.send('restart-app')" style="padding:10px 20px;background:rgba(239,68,68,.15);border:1px solid rgba(239,68,68,.3);color:#ef4444;border-radius:8px;cursor:pointer;width:100%">🔄 Uruchom ponownie Nexora</button>
          </div>
        </div>
      </div>`
  };
  content.innerHTML = sections[section] || '<p style="opacity:.5;padding:20px">Sekcja w budowie...</p>';
  attachSettingsListeners(section);
}

function attachSettingsListeners(section) {
  function save() { ipcRenderer.send('save-settings', Object.assign({}, settings)); }

  if (section === 'general' || section === 'appearance') {
    const el = document.getElementById('theme-select');
    if (el) { el.value = settings.theme || 'gradient'; el.addEventListener('change', e => { settings.theme = e.target.value; applyTheme(e.target.value); save(); }); }
    const pm = document.getElementById('show-perf-monitor');
    if (pm) { pm.addEventListener('change', e => { localStorage.setItem('nexora-show-perf', e.target.checked); const w = document.getElementById('performance-widget'); if (w) w.style.display = e.target.checked ? '' : 'none'; }); }
  }

  if (section === 'privacy') {
    const ad = document.getElementById('adblocker-toggle');
    if (ad) { ad.addEventListener('change', e => { settings.adBlocker = e.target.checked; adBlockerEnabled = e.target.checked; ipcRenderer.send('toggle-adblocker', e.target.checked); save(); }); }
    const em = document.getElementById('hide-email-toggle');
    if (em) { em.addEventListener('change', e => { localStorage.setItem('nexora-hide-email', e.target.checked); }); }
    const ck = document.getElementById('cookie-autodelete');
    if (ck) { ck.addEventListener('change', e => { settings.cookieAutoDelete = e.target.checked; save(); }); }
  }

  if (section === 'vpn') { setupVPNSection(); }

  if (section === 'discord') {
    const dc = document.getElementById('discord-rpc-toggle');
    if (dc) { dc.addEventListener('change', e => { settings.discordRPC = e.target.checked; save(); }); }
    const dt = document.getElementById('discord-show-time');
    if (dt) { dt.addEventListener('change', e => { settings.discordShowTime = e.target.checked; save(); }); }
  }

  if (section === 'advanced') {
    const pm = document.getElementById('show-perf-monitor');
    if (pm) { pm.addEventListener('change', e => { localStorage.setItem('nexora-show-perf', e.target.checked); const w = document.getElementById('performance-widget'); if (w) w.style.display = e.target.checked ? '' : 'none'; }); }
    const as = document.getElementById('auto-save-session');
    if (as) { as.addEventListener('change', e => { settings.autoSaveSession = e.target.checked; save(); }); }
    const se = document.getElementById('search-engine-select');
    if (se) { se.addEventListener('change', e => { settings.searchEngine = e.target.value; save(); }); }
  }
}

function applyTheme(theme) {
  document.body.classList.remove('theme-dark', 'theme-light', 'theme-oled');
  if (theme && theme !== 'gradient') document.body.classList.add('theme-' + theme);
}

function setupVPNSection() {
  const btn = document.getElementById('vpn-toggle-btn');
  const locSel = document.getElementById('vpn-location-select');
  if (locSel && currentVPNLocation !== 'disabled') locSel.value = currentVPNLocation;
  btn?.addEventListener('click', () => {
    if (!vpnEnabled) {
      const loc = locSel?.value || 'usa';
      vpnEnabled = true; currentVPNLocation = loc;
      ipcRenderer.send('enable-vpn', loc);
      showNotif('VPN włączony', 'Połączono: ' + getLocationName(loc), 'success');
    } else {
      vpnEnabled = false; currentVPNLocation = 'disabled';
      ipcRenderer.send('disable-vpn');
      showNotif('VPN wyłączony', 'Rozłączono', 'info');
    }
    ipcRenderer.send('save-settings', Object.assign({}, settings, { vpnEnabled, vpnLocation: currentVPNLocation }));
    setTimeout(() => document.getElementById('settings-panel')?.classList.remove('active'), 1500);
  });
  locSel?.addEventListener('change', e => {
    currentVPNLocation = e.target.value;
    if (vpnEnabled) { ipcRenderer.send('enable-vpn', e.target.value); showNotif('VPN', 'Lokalizacja: ' + getLocationName(e.target.value), 'info'); }
  });
}

window.importFromBrave = function() { ipcRenderer.send('import-browser', 'brave'); };
window.importFromChrome = function() { ipcRenderer.send('import-browser', 'chrome'); };
window.importFromFirefox = function() { ipcRenderer.send('import-browser', 'firefox'); };

ipcRenderer.on('import-result', (event, result) => {
  if (result.success) {
    const s = result.stats;
    let msg = `🎉 ${result.message}\n\nZakładki: ${s.bookmarks}\nCookies: ${s.cookies ? 'TAK ✓' : 'BŁĄD'}\nLogin Data: ${s.loginData ? 'TAK ✓' : 'Nie znaleziono'}\nHistoria: ${s.history ? 'TAK ✓' : 'Nie znaleziono'}`;
    alert(msg);
    if (s.cookies && confirm('Import zakończony! Uruchomić ponownie Nexora?')) ipcRenderer.send('restart-app');
  } else {
    alert(`❌ Błąd importu\n\n${result.message}\n${result.debug || ''}`);
  }
});

// ─────────────────────────────────────────────
// NAVBAR BUTTONS
// ─────────────────────────────────────────────
document.getElementById('screenshot')?.addEventListener('click', openScreenshotTool);
document.getElementById('extensions')?.addEventListener('click', openExtensions);
document.getElementById('bookmarks')?.addEventListener('click', openBookmarks);

const menuButton = document.getElementById('menu');
const settingsMenu = document.getElementById('settings-menu');
const closeSettingsButton = document.getElementById('close-settings');

menuButton?.addEventListener('click', (e) => { e.stopPropagation(); settingsMenu?.classList.toggle('active'); });
closeSettingsButton?.addEventListener('click', () => settingsMenu?.classList.remove('active'));
document.addEventListener('click', (e) => {
  if (settingsMenu && menuButton && !settingsMenu.contains(e.target) && !menuButton.contains(e.target)) {
    settingsMenu.classList.remove('active');
  }
});

// ─────────────────────────────────────────────
// NAWIGACJA
// ─────────────────────────────────────────────
const backButton = document.getElementById('back');
const forwardButton = document.getElementById('forward');
const refreshButton = document.getElementById('refresh');
const homeButton = document.getElementById('home');
const urlInput = document.getElementById('url-input');

function getActiveWebview() {
  return document.querySelector('.webview.active');
}

backButton?.addEventListener('click', () => { const wv = getActiveWebview(); if (wv && wv.canGoBack()) wv.goBack(); });
forwardButton?.addEventListener('click', () => { const wv = getActiveWebview(); if (wv && wv.canGoForward()) wv.goForward(); });
refreshButton?.addEventListener('click', () => { const wv = getActiveWebview(); if (wv) wv.reload(); });
homeButton?.addEventListener('click', () => { const wv = getActiveWebview(); if (wv) wv.src = settings.homepage || 'newtab.html'; });

document.getElementById('settings')?.addEventListener('click', () => {
  document.getElementById('settings-panel')?.classList.add('active');
  loadSettingsSections();
});

urlInput?.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    let url = urlInput.value.trim();
    if (!url) return;
    const searchEngines = { google: 'https://www.google.com/search?q=', bing: 'https://www.bing.com/search?q=', duckduckgo: 'https://duckduckgo.com/?q=' };
    if (!url.includes('.') && !url.startsWith('http://') && !url.startsWith('https://')) {
      url = (searchEngines[settings.searchEngine] || searchEngines.google) + encodeURIComponent(url);
    } else if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'https://' + url;
    }
    const wv = getActiveWebview();
    if (wv) wv.src = url;
  }
});

// ─────────────────────────────────────────────
// TABS
// ─────────────────────────────────────────────
const tabsContainer = document.getElementById('tabs');
const newTabButton = document.getElementById('new-tab');
newTabButton?.addEventListener('click', () => createTab());

// Historia zamkniętych kart — Ctrl+Shift+T
let closedTabsHistory = [];

function createTab(url = 'newtab.html') {
  tabCounter++;
  const tabId = `tab-${tabCounter}`;
  const webviewId = `webview-${tabCounter}`;
  
  const tab = document.createElement('div');
  tab.className = 'tab';
  tab.dataset.id = tabId;
  tab.innerHTML = `<span class="tab-title">Nowa karta</span><button class="tab-close">✕</button>`;
  
  tab.querySelector('.tab-title').addEventListener('click', (e) => { e.stopPropagation(); switchTab(tabId); });
  tab.querySelector('.tab-close').addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); closeTab(tabId); });
  tabsContainer?.appendChild(tab);
  
  const webview = document.createElement('webview');
  webview.id = webviewId;
  webview.src = url;
  webview.className = 'webview';
  webview.setAttribute('partition', 'persist:main');
  webview.setAttribute('allowpopups', '');
  webview.setAttribute('webpreferences', 'javascript=yes, images=yes, plugins=yes, webgl=yes, webaudio=yes');
  // POPRAWKA: Ustaw User-Agent Chrome żeby YouTube/Instagram/TikTok/ChatGPT działały
  webview.setAttribute('useragent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36');
  
  document.querySelector('.browser-content')?.appendChild(webview);
  setupWebviewListeners(webview, tab);
  switchTab(tabId);
  
  setTimeout(() => { try { webview.setZoomFactor(currentZoom); } catch(e) {} }, 500);
  return webview;
}

function switchTab(tabId) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.webview').forEach(w => w.classList.remove('active'));
  
  const tab = document.querySelector(`.tab[data-id="${tabId}"]`);
  const webview = document.getElementById(tabId.replace('tab-', 'webview-'));
  
  if (tab) tab.classList.add('active');
  if (webview) {
    webview.classList.add('active');
    activeTabId = tabId;
    try {
      const url = webview.getURL();
      urlInput.value = (url && !url.includes('newtab.html')) ? url : '';
      if (!url || url.includes('newtab.html')) urlInput.placeholder = 'Wyszukaj w Google lub wpisz adres URL...';
      updateDiscordRPC(webview);
    } catch(e) {}
  }
  updateNavigationButtons();
}

function closeTab(tabId) {
  const tabs = document.querySelectorAll('.tab');
  if (tabs.length <= 1) return;
  
  const tab = document.querySelector(`.tab[data-id="${tabId}"]`);
  const webview = document.getElementById(tabId.replace('tab-', 'webview-'));
  
  // Zapisz do historii zamkniętych kart
  if (webview) {
    try {
      const url = webview.getURL();
      const title = webview.getTitle() || 'Bez tytułu';
      if (url && !url.includes('newtab.html') && !url.startsWith('file://')) {
        closedTabsHistory.push({ url, title });
        if (closedTabsHistory.length > 20) closedTabsHistory.shift();
      }
    } catch(e) {}
  }
  
  if (tab) tab.remove();
  if (webview) webview.remove();
  
  if (activeTabId === tabId) {
    const remaining = document.querySelectorAll('.tab');
    if (remaining.length > 0) switchTab(remaining[remaining.length - 1].dataset.id);
  }
  saveSession();
}

function updateNavigationButtons() {
  const wv = getActiveWebview();
  if (wv) {
    try { backButton.disabled = !wv.canGoBack(); forwardButton.disabled = !wv.canGoForward(); } catch(e) {}
  } else {
    if (backButton) backButton.disabled = true;
    if (forwardButton) forwardButton.disabled = true;
  }
}

function switchToNextTab() {
  const tabs = Array.from(document.querySelectorAll('.tab'));
  const idx = tabs.findIndex(t => t.dataset.id === activeTabId);
  switchTab(tabs[(idx + 1) % tabs.length].dataset.id);
}

function switchToPreviousTab() {
  const tabs = Array.from(document.querySelectorAll('.tab'));
  const idx = tabs.findIndex(t => t.dataset.id === activeTabId);
  switchTab(tabs[(idx - 1 + tabs.length) % tabs.length].dataset.id);
}

// ─────────────────────────────────────────────
// ZOOM
// ─────────────────────────────────────────────
function updateZoom(delta) {
  currentZoom = Math.max(0.25, Math.min(5.0, currentZoom + delta));
  document.querySelectorAll('.webview').forEach(wv => { try { wv.setZoomFactor(currentZoom); } catch(e) {} });
  settings.defaultZoom = currentZoom;
  ipcRenderer.send('save-settings', settings);
}

function resetZoom() {
  currentZoom = 1.0;
  document.querySelectorAll('.webview').forEach(wv => { try { wv.setZoomFactor(currentZoom); } catch(e) {} });
  settings.defaultZoom = currentZoom;
  ipcRenderer.send('save-settings', settings);
}

// ─────────────────────────────────────────────
// SKRÓTY KLAWISZOWE — PEŁNY ZESTAW CHROMIUM
// ─────────────────────────────────────────────
document.addEventListener('keydown', (e) => {
  const wv = getActiveWebview();
  const ctrl = e.ctrlKey || e.metaKey;
  const noInput = document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA' && !document.activeElement.isContentEditable;

  // ── Odświeżanie ──
  // F5 lub Ctrl+R — odśwież (tak jak Chrome)
  if (e.key === 'F5' || (ctrl && !e.shiftKey && e.key.toLowerCase() === 'r')) {
    e.preventDefault(); if (wv) wv.reload(); return;
  }
  // Shift+F5 lub Ctrl+Shift+R — hard reload (bez cache)
  if ((e.shiftKey && e.key === 'F5') || (ctrl && e.shiftKey && e.key.toLowerCase() === 'r')) {
    e.preventDefault(); if (wv) wv.reloadIgnoringCache(); return;
  }

  // ── Nawigacja ──
  // Escape — stop
  if (e.key === 'Escape') { if (wv) wv.stop(); return; }
  // Alt+Left — wstecz
  if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); if (wv && wv.canGoBack()) wv.goBack(); return; }
  // Alt+Right — dalej
  if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); if (wv && wv.canGoForward()) wv.goForward(); return; }
  // Backspace — wstecz (gdy nie w inpucie)
  if (e.key === 'Backspace' && noInput) { e.preventDefault(); if (wv && wv.canGoBack()) wv.goBack(); return; }

  // ── Karty ──
  // Ctrl+T — nowa karta
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === 't') { e.preventDefault(); createTab(); return; }
  // Ctrl+N lub Ctrl+Shift+N — nowa karta
  if (ctrl && (e.key.toLowerCase() === 'n')) { e.preventDefault(); createTab(); return; }
  // Ctrl+W lub Ctrl+F4 — zamknij kartę
  if (ctrl && (e.key.toLowerCase() === 'w' || e.key === 'F4')) { e.preventDefault(); closeTab(activeTabId); return; }
  // Ctrl+Shift+T — przywróć zamkniętą kartę (jak Chrome!)
  if (ctrl && e.shiftKey && e.key.toLowerCase() === 't') {
    e.preventDefault();
    if (closedTabsHistory.length > 0) {
      const last = closedTabsHistory.pop();
      createTab(last.url);
    }
    return;
  }
  // Ctrl+Tab — następna karta
  if (ctrl && !e.shiftKey && e.key === 'Tab') { e.preventDefault(); switchToNextTab(); return; }
  // Ctrl+Shift+Tab — poprzednia karta
  if (ctrl && e.shiftKey && e.key === 'Tab') { e.preventDefault(); switchToPreviousTab(); return; }
  // Ctrl+1-8 — karta numer N
  if (ctrl && e.key >= '1' && e.key <= '8') {
    e.preventDefault();
    const tabs = Array.from(document.querySelectorAll('.tab'));
    const t = tabs[parseInt(e.key) - 1];
    if (t) switchTab(t.dataset.id);
    return;
  }
  // Ctrl+9 — ostatnia karta
  if (ctrl && e.key === '9') {
    e.preventDefault();
    const tabs = Array.from(document.querySelectorAll('.tab'));
    if (tabs.length > 0) switchTab(tabs[tabs.length - 1].dataset.id);
    return;
  }

  // ── Pasek adresu ──
  // Ctrl+L / F6 / Alt+D
  if ((ctrl && e.key.toLowerCase() === 'l') || e.key === 'F6' || (e.altKey && e.key.toLowerCase() === 'd')) {
    e.preventDefault(); urlInput?.focus(); urlInput?.select(); return;
  }

  // ── Zoom ──
  if (ctrl && (e.key === '+' || e.key === '=')) { e.preventDefault(); updateZoom(0.1); return; }
  if (ctrl && e.key === '-') { e.preventDefault(); updateZoom(-0.1); return; }
  if (ctrl && e.key === '0') { e.preventDefault(); resetZoom(); return; }

  // ── DevTools ──
  // F12 lub Ctrl+Shift+I
  if (e.key === 'F12' || (ctrl && e.shiftKey && e.key.toLowerCase() === 'i')) {
    e.preventDefault();
    if (wv) { try { wv.isDevToolsOpened() ? wv.closeDevTools() : wv.openDevTools(); } catch(err) {} }
    return;
  }
  // Ctrl+Shift+J — DevTools Console
  if (ctrl && e.shiftKey && e.key.toLowerCase() === 'j') {
    e.preventDefault();
    if (wv) { try { if (!wv.isDevToolsOpened()) wv.openDevTools(); } catch(err) {} }
    return;
  }

  // ── Pozostałe ──
  // Ctrl+H — historia
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === 'h') { e.preventDefault(); openHistory(); return; }
  // Ctrl+D — dodaj zakładkę
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === 'd') { e.preventDefault(); addCurrentPageToBookmarks(); return; }
  // Ctrl+Shift+B — zakładki
  if (ctrl && e.shiftKey && e.key.toLowerCase() === 'b') { e.preventDefault(); openBookmarks(); return; }
  // Ctrl+J — pobrane
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === 'j') { e.preventDefault(); openDownloads(); return; }
  // Ctrl+Shift+S — screenshot
  if (ctrl && e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); openScreenshotTool(); return; }
  // Ctrl+Shift+P — hasła
  if (ctrl && e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); openPasswordManager(); return; }
  // Ctrl+Shift+G — VPN
  if (ctrl && e.shiftKey && e.key.toLowerCase() === 'g') { e.preventDefault(); toggleVPNQuick(); return; }
  // Ctrl+Shift+E — rozszerzenia
  if (ctrl && e.shiftKey && e.key.toLowerCase() === 'e') { e.preventDefault(); openExtensions(); return; }
  // F10 — performance monitor
  if (e.key === 'F10') { e.preventDefault(); perfMonitor.toggle(); return; }
}, true); // useCapture=true — przechwytuje przed webview

// ─────────────────────────────────────────────
// MOUSE4 (wstecz) / MOUSE5 (dalej)
// useCapture=true żeby przechwycić zanim dotrze do webview
// ─────────────────────────────────────────────
document.addEventListener('mousedown', (e) => {
  if (e.button === 3) { // Mouse4 = wstecz
    e.preventDefault();
    e.stopPropagation();
    const wv = getActiveWebview();
    if (wv && wv.canGoBack()) wv.goBack();
  } else if (e.button === 4) { // Mouse5 = dalej
    e.preventDefault();
    e.stopPropagation();
    const wv = getActiveWebview();
    if (wv && wv.canGoForward()) wv.goForward();
  }
}, true); // useCapture=true — WAŻNE!

document.addEventListener('mouseup', (e) => {
  if (e.button === 3 || e.button === 4) { e.preventDefault(); e.stopPropagation(); }
}, true);

// IPC: Mouse4/Mouse5 gdy focus był w webview (przechwycone przez main process)
ipcRenderer.on('mouse-navigate', (event, direction) => {
  const wv = getActiveWebview();
  if (!wv) return;
  if (direction === 'back' && wv.canGoBack()) wv.goBack();
  if (direction === 'forward' && wv.canGoForward()) wv.goForward();
});

// ─────────────────────────────────────────────
// VPN
// ─────────────────────────────────────────────
function toggleVPNQuick() {
  if (vpnEnabled) disableVPN(); else showVPNMenu();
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
      <div class="modal-header"><h2>🔒 VPN</h2><button class="modal-close">×</button></div>
      <div class="modal-body">
        <div class="vpn-status">
          <div class="status-indicator ${vpnEnabled ? 'active' : 'inactive'}"></div>
          <span>${vpnEnabled ? 'Połączono: ' + getLocationName(currentVPNLocation) : 'Rozłączono'}</span>
        </div>
        <div class="vpn-locations">
          <h3>Wybierz lokalizację:</h3>
          <div class="locations-grid">
            ${[['usa','🇺🇸','USA','12ms'],['uk','🇬🇧','Wielka Brytania','25ms'],['germany','🇩🇪','Niemcy','18ms'],
               ['japan','🇯🇵','Japonia','98ms'],['poland','🇵🇱','Polska','5ms'],['brazil','🇧🇷','Brazylia','120ms'],
               ['canada','🇨🇦','Kanada','35ms'],['australia','🇦🇺','Australia','180ms'],
               ['france','🇫🇷','Francja','22ms'],['netherlands','🇳🇱','Holandia','16ms']].map(([loc, flag, name, ping]) =>
              `<button class="location-btn" data-location="${loc}">
                <span class="flag">${flag}</span><span class="country">${name}</span><span class="ping">${ping}</span>
              </button>`).join('')}
          </div>
        </div>
        ${vpnEnabled ? '<button class="btn-disconnect" onclick="disableVPN()">Rozłącz VPN</button>' : ''}
      </div>
    </div>`;
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  modal.querySelectorAll('.location-btn').forEach(btn => {
    btn.addEventListener('click', () => { enableVPN(btn.dataset.location); modal.remove(); });
  });
  return modal;
}

function enableVPN(location) { ipcRenderer.send('enable-vpn', location); }
function disableVPN() { ipcRenderer.send('disable-vpn'); }

function getLocationName(location) {
  const names = { usa:'USA', uk:'Wielka Brytania', germany:'Niemcy', japan:'Japonia', poland:'Polska', brazil:'Brazylia', canada:'Kanada', australia:'Australia', france:'Francja', netherlands:'Holandia' };
  return names[location] || location;
}

function updateVPNUI() {
  const el = document.getElementById('vpn-status');
  if (el) { el.innerHTML = vpnEnabled ? `🔒 VPN: ${getLocationName(currentVPNLocation)}` : '🔒 VPN: Wyłączony'; el.style.color = vpnEnabled ? '#4ade80' : '#a0a0a0'; }
}

ipcRenderer.on('vpn-status', (event, data) => { vpnEnabled = data.enabled; currentVPNLocation = data.location; updateVPNUI(); });
ipcRenderer.on('vpn-enabled', () => {});
ipcRenderer.on('vpn-disabled', () => {});

// ─────────────────────────────────────────────
// ADBLOCKER
// ─────────────────────────────────────────────
function showAdBlockerMenu() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content adblocker-modal">
      <div class="modal-header"><h2>🛡️ AdBlocker</h2><button class="modal-close">×</button></div>
      <div class="modal-body">
        <div class="adblocker-status">
          <div class="status-indicator ${adBlockerEnabled ? 'active' : 'inactive'}"></div>
          <span>${adBlockerEnabled ? 'Włączony' : 'Wyłączony'}</span>
          <label class="toggle-switch"><input type="checkbox" id="adblocker-toggle" ${adBlockerEnabled ? 'checked' : ''}><span class="toggle-slider"></span></label>
        </div>
        <div class="adblocker-stats">
          <div class="stat-item"><div class="stat-value">${adsBlocked.toLocaleString()}</div><div class="stat-label">Reklam zablokowanych</div></div>
        </div>
      </div>
    </div>`;
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  modal.querySelector('#adblocker-toggle').addEventListener('change', e => { toggleAdBlocker(e.target.checked); });
  document.body.appendChild(modal);
}

function toggleAdBlocker(enabled) {
  adBlockerEnabled = enabled;
  ipcRenderer.send('toggle-adblocker', enabled);
  const el = document.getElementById('adblocker-status');
  if (el) { el.innerHTML = enabled ? `🛡️ AdBlocker: Włączony (${adsBlocked})` : '🛡️ AdBlocker: Wyłączony'; el.style.color = enabled ? '#4ade80' : '#a0a0a0'; }
}

ipcRenderer.on('adblocker-status', (event, data) => {
  adBlockerEnabled = data.enabled;
  if (data.blocked !== undefined) adsBlocked = data.blocked;
  const el = document.getElementById('adblocker-status');
  if (el) { el.innerHTML = adBlockerEnabled ? `🛡️ AdBlocker: Włączony (${adsBlocked})` : '🛡️ AdBlocker: Wyłączony'; el.style.color = adBlockerEnabled ? '#4ade80' : '#a0a0a0'; }
});

ipcRenderer.on('ad-blocked', (event, total) => {
  adsBlocked = total;
  const el = document.getElementById('adblocker-status');
  if (el && adBlockerEnabled) el.innerHTML = `🛡️ AdBlocker: Włączony (${adsBlocked})`;
});

function addVPNButton() {
  const navExtras = document.querySelector('.nav-extras');
  if (!navExtras || document.getElementById('vpn-button')) return;
  const btn = document.createElement('button');
  btn.id = 'vpn-button'; btn.className = 'nav-button'; btn.title = 'VPN (Ctrl+Shift+G)'; btn.innerHTML = '🔒';
  btn.addEventListener('click', showVPNMenu);
  navExtras.insertBefore(btn, navExtras.firstChild);
}

function addAdBlockerButton() {
  const navExtras = document.querySelector('.nav-extras');
  if (!navExtras || document.getElementById('adblocker-button')) return;
  const btn = document.createElement('button');
  btn.id = 'adblocker-button'; btn.className = 'nav-button'; btn.title = 'AdBlocker'; btn.innerHTML = '🛡️';
  btn.addEventListener('click', showAdBlockerMenu);
  navExtras.insertBefore(btn, navExtras.firstChild);
}

setTimeout(() => { addVPNButton(); addAdBlockerButton(); updateVPNUI(); }, 500);

ipcRenderer.on('open-passwords', () => openPasswordManager());
ipcRenderer.on('toggle-vpn', () => toggleVPNQuick());
ipcRenderer.on('open-downloads', () => openDownloads());
ipcRenderer.on('open-extensions', () => openExtensions());

// ─────────────────────────────────────────────
// WEBVIEW LISTENERS
// ─────────────────────────────────────────────
function setupWebviewListeners(webview, tab) {
  webview.addEventListener('load-commit', () => updateNavigationButtons());
  
  webview.addEventListener('did-start-loading', () => {
    if (refreshButton) refreshButton.textContent = '×';
  });
  
  webview.addEventListener('did-stop-loading', () => {
    if (refreshButton) refreshButton.textContent = '↻';
    updateNavigationButtons();
    saveSession();
  });
  
  webview.addEventListener('page-title-updated', (e) => {
    updateTabTitle(tab, e.title || 'Bez tytułu');
    if (webview.classList.contains('active')) updateDiscordRPC(webview);
  });
  
  webview.addEventListener('did-navigate', (e) => {
    if (webview.classList.contains('active')) {
      const internal = e.url.includes('newtab.html') || e.url.startsWith('file://');
      urlInput.value = internal ? '' : e.url;
      if (internal) urlInput.placeholder = 'Wyszukaj w Google lub wpisz adres URL...';
      updateDiscordRPC(webview);
    }
    updateNavigationButtons();
    if (!e.url.includes('newtab.html') && !e.url.startsWith('file://')) addToHistory(e.url, webview.getTitle());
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
    try { webview.setZoomFactor(currentZoom); } catch(e) {}
  });
  
  webview.addEventListener('new-window', (e) => {
    e.preventDefault();
    if (e.url && e.url !== 'about:blank') createTab(e.url);
  });

  webview.addEventListener('did-create-window', (newWin, details) => {
    try {
      const url = details?.url || '';
      newWin.close();
      if (url && url !== 'about:blank') createTab(url);
    } catch(e) { try { newWin.close(); } catch(_) {} }
  });
}

ipcRenderer.on('open-in-new-tab', (event, url) => {
  if (url && url !== 'about:blank') createTab(url);
});

// ─────────────────────────────────────────────
// SETUP PIERWSZEGO WEBVIEW
// ─────────────────────────────────────────────
const firstWebview = document.getElementById('webview-1');
const firstTab = document.querySelector('.tab[data-id="tab-1"]');

if (firstWebview && firstTab) {
  // POPRAWKA: Ustaw User-Agent Chrome na pierwszym webview
  firstWebview.setAttribute('useragent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36');
  
  setupWebviewListeners(firstWebview, firstTab);
  firstWebview.addEventListener('dom-ready', () => {
    try { firstWebview.setZoomFactor(currentZoom); } catch(e) {}
  });
  
  firstTab.querySelector('.tab-title')?.addEventListener('click', (e) => { e.stopPropagation(); switchTab('tab-1'); });
  firstTab.querySelector('.tab-close')?.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); closeTab('tab-1'); });
}

// ─────────────────────────────────────────────
// DISCORD RPC
// ─────────────────────────────────────────────
let _discordMediaInterval = null;

function updateDiscordRPC(webview) {
  if (!webview || settings.discordRPC === false) return;
  try {
    const url = webview.getURL() || webview.src;
    const title = webview.getTitle() || 'Przeglądanie';
    ipcRenderer.send('update-discord', { url, title });

    if (url && (url.includes('youtube.com/watch') || url.includes('netflix.com/watch') || url.includes('spotify.com') || url.includes('twitch.tv'))) {
      startDiscordMediaRefresh(webview);
      setTimeout(() => {
        webview.executeJavaScript(`(function(){const v=document.querySelector('video');if(!v||!v.duration||isNaN(v.duration))return null;let ch=null;for(const s of ['ytd-channel-name yt-formatted-string a','#channel-name a','#owner ytd-channel-name a']){const el=document.querySelector(s);if(el){ch=el.textContent.trim();break;}}return{isPlaying:!v.paused&&!v.ended,isPaused:v.paused,currentTime:Math.floor(v.currentTime),duration:Math.floor(v.duration),channelName:ch};})()`)
          .then(info => { if (info && info.duration > 0) ipcRenderer.send('update-discord', { url, title, mediaInfo: info }); })
          .catch(() => {});
      }, 1000);
    } else {
      stopDiscordMediaRefresh();
    }
  } catch(e) {}
}

function startDiscordMediaRefresh(webview) {
  if (_discordMediaInterval) return;
  _discordMediaInterval = setInterval(() => {
    if (!webview) { stopDiscordMediaRefresh(); return; }
    try {
      const url = webview.getURL();
      if (url && (url.includes('youtube.com/watch') || url.includes('netflix.com/watch') || url.includes('spotify.com') || url.includes('twitch.tv'))) {
        updateDiscordRPC(webview);
      } else {
        stopDiscordMediaRefresh();
      }
    } catch(e) { stopDiscordMediaRefresh(); }
  }, 5000);
}

function stopDiscordMediaRefresh() {
  if (_discordMediaInterval) { clearInterval(_discordMediaInterval); _discordMediaInterval = null; }
}

// ─────────────────────────────────────────────
// SESSION
// ─────────────────────────────────────────────
function saveSession() {
  if (!settings.autoSaveSession) return;
  const tabs = [];
  document.querySelectorAll('.tab').forEach(tab => {
    const wv = document.getElementById(tab.dataset.id.replace('tab-', 'webview-'));
    if (wv) {
      try {
        const url = wv.getURL();
        if (url && !url.includes('newtab.html')) tabs.push({ id: tab.dataset.id, url, title: wv.getTitle() || 'Bez tytułu' });
      } catch(e) {}
    }
  });
  ipcRenderer.send('save-session', { tabs, activeTab: activeTabId });
}

ipcRenderer.on('restore-session', (event, saved) => {
  if (!saved || !saved.tabs || saved.tabs.length === 0) return;
  const ft = document.querySelector('.tab[data-id="tab-1"]');
  const fw = document.getElementById('webview-1');
  if (ft) ft.remove(); if (fw) fw.remove();
  saved.tabs.forEach(t => createTab(t.url));
  if (saved.activeTab) setTimeout(() => { const t = document.querySelector(`.tab[data-id="${saved.activeTab}"]`); if (t) switchTab(saved.activeTab); }, 500);
});

ipcRenderer.on('save-session-request', () => saveSession());

// ─────────────────────────────────────────────
// HISTORY
// ─────────────────────────────────────────────
function addToHistory(url, title) { ipcRenderer.send('add-to-history', { url, title: title || url }); }

function openHistory() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content history-modal">
      <div class="modal-header"><h2>📜 Historia przeglądania</h2><button class="modal-close">×</button></div>
      <div class="modal-body">
        <div class="history-controls">
          <input type="text" id="history-search" placeholder="Szukaj w historii...">
          <button id="clear-history-btn">Wyczyść historię</button>
        </div>
        <div class="history-list" id="history-list"><div class="loading">Ładowanie...</div></div>
      </div>
    </div>`;
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  modal.querySelector('#clear-history-btn').addEventListener('click', () => { if (confirm('Wyczyścić historię?')) ipcRenderer.send('clear-history'); });
  document.body.appendChild(modal);
  ipcRenderer.send('get-history');
}

ipcRenderer.on('history-data', (event, history) => {
  const list = document.getElementById('history-list');
  if (!list) return;
  if (history.length === 0) { list.innerHTML = '<div class="empty-state">Brak historii</div>'; return; }
  list.innerHTML = history.map(e => `<div class="history-item" data-url="${e.url}"><div class="history-item-info"><div class="history-item-title">${e.title||e.url}</div><div class="history-item-url">${e.url}</div><div class="history-item-time">${new Date(e.timestamp).toLocaleString()}</div></div><button class="history-item-open" data-url="${e.url}">Otwórz</button></div>`).join('');
  list.querySelectorAll('.history-item-open').forEach(btn => btn.addEventListener('click', (ev) => { ev.stopPropagation(); createTab(btn.dataset.url); modal.remove(); }));
  list.querySelectorAll('.history-item').forEach(item => item.addEventListener('click', () => { const wv = getActiveWebview(); if (wv) wv.src = item.dataset.url; modal.remove(); }));
});

ipcRenderer.on('history-cleared', () => {
  const list = document.getElementById('history-list');
  if (list) list.innerHTML = '<div class="empty-state">Historia wyczyszczona</div>';
});

// ─────────────────────────────────────────────
// BOOKMARKS
// ─────────────────────────────────────────────
function openBookmarks() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content bookmarks-modal">
      <div class="modal-header"><h2>⭐ Zakładki</h2><button class="modal-close">×</button></div>
      <div class="modal-body">
        <button id="add-bookmark-btn">+ Dodaj bieżącą stronę</button>
        <div class="bookmarks-list" id="bookmarks-list"><div class="loading">Ładowanie...</div></div>
      </div>
    </div>`;
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  modal.querySelector('#add-bookmark-btn').addEventListener('click', addCurrentPageToBookmarks);
  document.body.appendChild(modal);
  ipcRenderer.send('get-bookmarks');
}

function addCurrentPageToBookmarks() {
  const wv = getActiveWebview();
  if (!wv) return;
  try {
    const url = wv.getURL();
    const title = wv.getTitle();
    if (url && !url.includes('newtab.html')) ipcRenderer.send('add-bookmark', { url, title: title || url });
  } catch(e) {}
}

ipcRenderer.on('bookmarks-data', (event, bookmarks) => {
  const list = document.getElementById('bookmarks-list');
  if (!list) return;
  if (bookmarks.length === 0) { list.innerHTML = '<div class="empty-state">Brak zakładek</div>'; return; }
  list.innerHTML = bookmarks.map(b => `<div class="bookmark-item"><div class="bookmark-item-info"><div class="bookmark-item-title">${b.title||b.url}</div><div class="bookmark-item-url">${b.url}</div></div><div class="bookmark-actions"><button class="bookmark-item-open" data-url="${b.url}">Otwórz</button><button class="bookmark-item-delete" data-id="${b.id}">Usuń</button></div></div>`).join('');
  list.querySelectorAll('.bookmark-item-open').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); createTab(btn.dataset.url); document.querySelector('.bookmarks-modal')?.closest('.modal-overlay')?.remove(); }));
  list.querySelectorAll('.bookmark-item-delete').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); if (confirm('Usunąć zakładkę?')) ipcRenderer.send('remove-bookmark', parseInt(btn.dataset.id)); }));
});

ipcRenderer.on('bookmark-added', (event, success) => { if (success && document.querySelector('.bookmarks-modal')) ipcRenderer.send('get-bookmarks'); });
ipcRenderer.on('bookmark-removed', (event, success) => { if (success && document.querySelector('.bookmarks-modal')) ipcRenderer.send('get-bookmarks'); });

// ─────────────────────────────────────────────
// PASSWORD MANAGER
// ─────────────────────────────────────────────
function openPasswordManager() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content password-modal">
      <div class="modal-header"><h2>🔐 Menedżer haseł</h2><button class="modal-close">×</button></div>
      <div class="modal-body">
        <input type="password" id="master-password" placeholder="Hasło główne">
        <button id="unlock-passwords">Odblokuj</button>
        <div class="passwords-list" id="passwords-list" style="display:none"></div>
      </div>
    </div>`;
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  modal.querySelector('#unlock-passwords').addEventListener('click', () => {
    const mp = modal.querySelector('#master-password').value;
    if (mp) { ipcRenderer.send('get-passwords', mp); modal.querySelector('.passwords-list').style.display = 'block'; }
  });
  document.body.appendChild(modal);
}

ipcRenderer.on('passwords-data', (event, passwords) => {
  const list = document.getElementById('passwords-list');
  if (!list) return;
  if (passwords.length === 0) { list.innerHTML = '<div class="empty-state">Brak zapisanych haseł</div>'; return; }
  list.innerHTML = passwords.map(p => `<div class="password-item"><div><div class="password-url">${p.url}</div><div class="password-username">${p.username}</div></div><button class="password-copy" data-id="${p.id}">Kopiuj</button></div>`).join('');
});

// ─────────────────────────────────────────────
// DOWNLOADS
// ─────────────────────────────────────────────
function openDownloads() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content downloads-modal">
      <div class="modal-header"><h2>📥 Pobrane pliki</h2><button class="modal-close">×</button></div>
      <div class="modal-body"><div class="downloads-list" id="downloads-list"><div class="loading">Ładowanie...</div></div></div>
    </div>`;
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  document.body.appendChild(modal);
  ipcRenderer.send('get-downloads');
}

ipcRenderer.on('downloads-data', (event, data) => {
  const list = document.getElementById('downloads-list');
  if (!list) return;
  const { active, history } = data;
  if (active.length === 0 && history.length === 0) { list.innerHTML = '<div class="empty-state">Brak pobranych plików</div>'; return; }
  let html = '';
  if (active.length > 0) {
    html += '<h3>Aktywne</h3>' + active.map(d => `<div class="download-item active"><div>${d.filename}</div><div class="progress-bar" style="width:${d.progress}%"></div></div>`).join('');
  }
  if (history.length > 0) {
    html += '<h3>Historia</h3>' + history.map(d => `<div class="download-item"><div>${d.filename}</div><div class="download-actions"><button class="download-open" data-path="${d.path}">Otwórz</button><button class="download-folder" data-path="${d.path}">Pokaż</button></div></div>`).join('');
  }
  list.innerHTML = html;
  list.querySelectorAll('.download-open').forEach(btn => btn.addEventListener('click', () => ipcRenderer.send('open-download', btn.dataset.path)));
  list.querySelectorAll('.download-folder').forEach(btn => btn.addEventListener('click', () => ipcRenderer.send('show-in-folder', btn.dataset.path)));
});

// ─────────────────────────────────────────────
// EXTENSIONS
// ─────────────────────────────────────────────
function openExtensions() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-content extensions-modal">
      <div class="modal-header"><h2>🧩 Rozszerzenia</h2><button class="modal-close">×</button></div>
      <div class="modal-body">
        <button id="install-extension-btn">+ Zainstaluj rozszerzenie</button>
        <div class="extensions-list" id="extensions-list"><div class="loading">Ładowanie...</div></div>
      </div>
    </div>`;
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
  modal.querySelector('#install-extension-btn').addEventListener('click', () => alert('Funkcja instalacji rozszerzeń będzie dostępna wkrótce'));
  document.body.appendChild(modal);
  ipcRenderer.send('get-extensions');
}

ipcRenderer.on('extensions-data', (event, extensions) => {
  const list = document.getElementById('extensions-list');
  if (!list) return;
  if (extensions.length === 0) { list.innerHTML = '<div class="empty-state">Brak zainstalowanych rozszerzeń</div>'; return; }
  list.innerHTML = extensions.map(ext => `<div class="extension-item"><div>${ext.name} v${ext.version}</div><label class="toggle-switch"><input type="checkbox" class="extension-toggle" data-id="${ext.id}" ${ext.enabled ? 'checked' : ''}><span class="toggle-slider"></span></label></div>`).join('');
  list.querySelectorAll('.extension-toggle').forEach(toggle => toggle.addEventListener('change', e => ipcRenderer.send('toggle-extension', { extensionId: toggle.dataset.id, enabled: e.target.checked })));
});

// ─────────────────────────────────────────────
// IMPORT
// ─────────────────────────────────────────────
document.getElementById('import-brave')?.addEventListener('click', () => { ipcRenderer.send('import-browser', 'brave'); settingsMenu?.classList.remove('active'); });
document.getElementById('import-chrome')?.addEventListener('click', () => { ipcRenderer.send('import-browser', 'chrome'); settingsMenu?.classList.remove('active'); });
document.getElementById('import-firefox')?.addEventListener('click', () => { ipcRenderer.send('import-browser', 'firefox'); settingsMenu?.classList.remove('active'); });

// ─────────────────────────────────────────────
// DEFAULT BROWSER
// ─────────────────────────────────────────────
document.getElementById('set-default')?.addEventListener('click', () => ipcRenderer.send('set-default-browser'));
document.getElementById('dismiss-notification')?.addEventListener('click', () => { document.getElementById('default-browser-notification').style.display = 'none'; });
ipcRenderer.on('default-browser-status', (event, isDefault) => {
  const n = document.getElementById('default-browser-notification');
  if (n && !isDefault) n.style.display = 'flex';
});
ipcRenderer.on('default-browser-set', (event, success) => {
  if (success) { document.getElementById('default-browser-notification').style.display = 'none'; alert('✓ Nexora ustawiona jako domyślna przeglądarka'); }
  else alert('✗ Nie udało się ustawić jako domyślna przeglądarka');
});

// ─────────────────────────────────────────────
// DISCORD STATUS
// ─────────────────────────────────────────────
ipcRenderer.on('discord-status', (event, data) => {
  const el = document.getElementById('discord-status');
  if (el) { el.innerHTML = data.connected ? '🎮 Discord RPC: Połączono' : '🎮 Discord RPC: Rozłączono'; el.style.color = data.connected ? '#4ade80' : '#a0a0a0'; }
});

// ─────────────────────────────────────────────
// ABOUT
// ─────────────────────────────────────────────
document.getElementById('about')?.addEventListener('click', () => {
  alert('Nexora Browser v1.2.0\n\n✓ Wbudowany AdBlocker\n✓ VPN (10+ lokalizacji)\n✓ Discord Rich Presence\n✓ Import kont\n✓ Menedżer haseł\n✓ Skróty klawiszowe jak Chrome');
  settingsMenu?.classList.remove('active');
});

// ─────────────────────────────────────────────
// TAB TITLE (prywatność)
// ─────────────────────────────────────────────
function updateTabTitle(tab, title) {
  const hide = localStorage.getItem('nexora-hide-email') !== 'false';
  if (hide && title) {
    title = title.replace(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/gi, '[Email ukryty]');
    if (title.includes('| Messenger')) title = 'Messenger';
    if (title.includes('| Facebook')) { const parts = title.split('|'); title = parts[parts.length - 1].trim(); }
    title = title.replace(/\(\d+\)\s+[^@]+@[^\s]+\s+-\s+/g, '');
  }
  const titleEl = tab.querySelector('.tab-title');
  if (titleEl) titleEl.textContent = title.substring(0, 40) + (title.length > 40 ? '...' : '');
}

window.updateTabTitle = updateTabTitle;

// ─────────────────────────────────────────────
// PERFORMANCE MONITOR — JEDNO OKIENKO
// POPRAWKA: usunięto stary performanceModal który tworzył drugie okno.
// Jest tylko jeden obiekt perfMonitor z metodami show/hide/toggle.
// ─────────────────────────────────────────────
const perfMonitor = (function() {
  let modal = null;
  let visible = false;

  function build() {
    if (modal) return;
    modal = document.createElement('div');
    modal.id = 'perf-monitor-modal';
    modal.style.cssText = [
      'position:fixed', 'top:70px', 'right:15px', 'width:240px',
      'background:rgba(12,12,12,.98)', 'backdrop-filter:blur(20px)',
      'border:1px solid rgba(255,255,255,.13)', 'border-radius:14px',
      'padding:18px', 'box-shadow:0 20px 60px rgba(0,0,0,.8)',
      'z-index:99999', 'color:#fff', 'font-family:inherit', 'display:none',
      'user-select:none'
    ].join(';');
    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
        <span style="font-size:13px;font-weight:700;color:#a78bfa;letter-spacing:.5px">⚡ Performance</span>
        <span id="pm-close" style="cursor:pointer;font-size:18px;line-height:1;opacity:.5;padding:2px 6px">×</span>
      </div>
      <div style="margin-bottom:11px">
        <div style="display:flex;justify-content:space-between;margin-bottom:3px">
          <span style="font-size:10px;opacity:.5;text-transform:uppercase;letter-spacing:.5px">CPU</span>
          <span id="pm-cpu" style="font-size:12px;font-weight:700;color:#818cf8">0%</span>
        </div>
        <div style="height:3px;background:rgba(255,255,255,.07);border-radius:2px">
          <div id="pm-cpub" style="height:100%;background:linear-gradient(90deg,#6366f1,#818cf8);border-radius:2px;width:0%;transition:width .5s ease"></div>
        </div>
      </div>
      <div style="margin-bottom:11px">
        <div style="display:flex;justify-content:space-between;margin-bottom:3px">
          <span style="font-size:10px;opacity:.5;text-transform:uppercase;letter-spacing:.5px">RAM</span>
          <span id="pm-ram" style="font-size:12px;font-weight:700;color:#34d399">0 MB</span>
        </div>
        <div style="height:3px;background:rgba(255,255,255,.07);border-radius:2px">
          <div id="pm-ramb" style="height:100%;background:linear-gradient(90deg,#059669,#34d399);border-radius:2px;width:0%;transition:width .5s ease"></div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
        <div style="background:rgba(255,255,255,.04);border-radius:8px;padding:8px;text-align:center">
          <div style="font-size:9px;opacity:.4;margin-bottom:2px;text-transform:uppercase">Karty</div>
          <div id="pm-tabs" style="font-size:16px;font-weight:700;color:#818cf8">1</div>
        </div>
        <div style="background:rgba(255,255,255,.04);border-radius:8px;padding:8px;text-align:center">
          <div style="font-size:9px;opacity:.4;margin-bottom:2px;text-transform:uppercase">Sieć</div>
          <div id="pm-net" style="font-size:11px;font-weight:700;color:#f59e0b">—</div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    document.getElementById('pm-close').addEventListener('click', () => hide());
    // Kliknięcie poza modalem
    document.addEventListener('mousedown', (e) => {
      const btn = document.getElementById('performance-widget');
      if (visible && modal && !modal.contains(e.target) && (!btn || !btn.contains(e.target))) {
        hide();
      }
    }, true);
  }

  function show() {
    build();
    modal.style.display = 'block';
    visible = true;
    // Odśwież licznik kart
    const tabs = document.getElementById('pm-tabs');
    if (tabs) tabs.textContent = document.querySelectorAll('.tab').length;
  }

  function hide() {
    if (modal) modal.style.display = 'none';
    visible = false;
  }

  function toggle() {
    if (visible) hide(); else show();
  }

  // Aktualizuj dane z main process
  ipcRenderer.on('performance-update', (event, d) => {
    // Badge w pasku
    const badge = document.getElementById('perf-badge');
    if (badge) badge.textContent = d.cpuUsage + '%';

    if (!modal || !visible) return;

    const cpu = document.getElementById('pm-cpu');
    const cpub = document.getElementById('pm-cpub');
    const ram = document.getElementById('pm-ram');
    const ramb = document.getElementById('pm-ramb');
    const tabs = document.getElementById('pm-tabs');

    if (cpu) cpu.textContent = d.cpuUsage + '%';
    if (cpub) cpub.style.width = Math.min(parseFloat(d.cpuUsage) || 0, 100) + '%';

    // POPRAWKA: RAM - d.memoryUsage jest już w MB (naprawione w main.js przez await)
    // Sprawdzamy czy to liczba a nie NaN
    const memMB = (d.memoryUsage && !isNaN(d.memoryUsage)) ? d.memoryUsage : 0;
    if (ram) ram.textContent = memMB + ' MB';
    if (ramb) ramb.style.width = Math.min((memMB / 4000) * 100, 100) + '%';

    if (tabs) tabs.textContent = document.querySelectorAll('.tab').length;
  });

  return { show, hide, toggle };
})();

// Przycisk performance widget w pasku
const performanceWidgetBtn = document.getElementById('performance-widget');
performanceWidgetBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  perfMonitor.toggle();
});

// F10 skrót (dodatkowy — główny jest w keydown powyżej)
// już obsługiwany w keydown, tu tylko dla pewności
ipcRenderer.on('open-performance', () => perfMonitor.toggle());

// ─────────────────────────────────────────────
// NOTIFICATIONS
// ─────────────────────────────────────────────
function showNotif(title, msg, type) {
  const colors = { success: '#22c55e', error: '#ef4444', info: '#3b82f6' };
  const icons = { success: '✓', error: '✕', info: 'ℹ' };
  const c = colors[type] || colors.info;
  const n = document.createElement('div');
  n.style.cssText = `position:fixed;top:75px;right:20px;min-width:260px;background:rgba(15,15,15,.97);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.1);border-left:3px solid ${c};border-radius:10px;padding:14px;z-index:999999;color:#fff;font-family:inherit;opacity:0;transform:translateX(110px);transition:all .3s ease;`;
  n.innerHTML = `<div style="display:flex;gap:8px;align-items:center;margin-bottom:4px"><span style="color:${c};font-weight:700">${icons[type]}</span><strong style="font-size:13px">${title}</strong></div><div style="font-size:12px;opacity:.75">${msg}</div>`;
  document.body.appendChild(n);
  requestAnimationFrame(() => { n.style.opacity = '1'; n.style.transform = 'translateX(0)'; });
  setTimeout(() => { n.style.opacity = '0'; n.style.transform = 'translateX(110px)'; setTimeout(() => n.remove(), 350); }, 3500);
}

window.showNotification = showNotif;

// Mini status updates
ipcRenderer.on('vpn-status-update', (_, en) => { const el = document.getElementById('vpn-status-mini'); if (el) { el.textContent = en ? '🔓' : '🔒'; el.style.color = en ? '#22c55e' : ''; } });
ipcRenderer.on('adblocker-stats', (_, count) => { const el = document.getElementById('ads-blocked-count'); if (el) el.textContent = count >= 1000 ? (count / 1000).toFixed(1) + 'k' : count; });

console.log('[NEXORA] v1.2.1 — skróty Chromium, Mouse4/5, RAM fix, single perf monitor');

// ─────────────────────────────────────────────
// PRZYCISKI OKNA (frame: false)
// ─────────────────────────────────────────────
document.getElementById('win-minimize')?.addEventListener('click', () => ipcRenderer.send('window-minimize'));
document.getElementById('win-maximize')?.addEventListener('click', () => ipcRenderer.send('window-maximize'));
document.getElementById('win-close')?.addEventListener('click', () => ipcRenderer.send('window-close'));

ipcRenderer.on('window-maximized', () => {
  const btn = document.getElementById('win-maximize');
  if (btn) btn.innerHTML = '&#10752;'; // ⧠ restore icon
});
ipcRenderer.on('window-unmaximized', () => {
  const btn = document.getElementById('win-maximize');
  if (btn) btn.innerHTML = '&#9744;'; // □ maximize icon
});