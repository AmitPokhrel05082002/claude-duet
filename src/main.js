// Duet: two Claude accounts at the same time.
// One window with claude.ai for each account side by side (each in its own
// isolated browser session, so both stay signed in), a tray menu, usage meters,
// and launchers for Claude Code, VS Code and Claude Desktop per account.
const {
  app, BrowserWindow, WebContentsView, Tray, Menu, ipcMain, shell, dialog,
  Notification, nativeImage, session, clipboard,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { Config } = require('./config');
const { UsageWatcher, summary, highest } = require('./usage');
const launchers = require('./launchers');
const inject = require('./inject');

const IDS = ['a', 'b'];
const TEST = process.env.DUET_TEST === '1';
const HOME_URL = (TEST && process.env.DUET_HOME_URL) || 'https://claude.ai/new';
const TOP_H = 46;    // global toolbar
const HEAD_H = 34;   // per-account header above each pane
const GAP = 2;
const ALLOWED_HOSTS = [
  /(^|\.)claude\.ai$/, /(^|\.)claude\.com$/, /(^|\.)anthropic\.com$/,
  /^accounts\.google\.com$/, /^accounts\.youtube\.com$/, /^appleid\.apple\.com$/,
  /(^|\.)stripe\.com$/, /(^|\.)stripe\.network$/,
];
const ALLOWED_PERMISSIONS = new Set(['clipboard-sanitized-write', 'clipboard-read', 'media', 'notifications', 'fullscreen']);

let config, win, tray, usage;
const views = {};
const paneInfo = { a: {}, b: {} };
let overlayOpen = false;
let focusedPane = 'a';
let quitting = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
  app.whenReady().then(start);
}

function asset(name) {
  return path.join(__dirname, '..', 'assets', name);
}

function chromeUserAgent() {
  // claude.ai and Google sign-in treat the default Electron user agent as an
  // unknown browser; present the matching Chrome version instead.
  const os = process.platform === 'win32'
    ? 'Windows NT 10.0; Win64; x64'
    : process.platform === 'darwin' ? 'Macintosh; Intel Mac OS X 10_15_7' : 'X11; Linux x86_64';
  return `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;
}

function hostAllowed(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return u.protocol === 'about:' || u.protocol === 'blob:' || u.protocol === 'data:';
    return ALLOWED_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

function openExternal(url) {
  if (/^https?:\/\//i.test(url) || /^mailto:/i.test(url)) shell.openExternal(url);
}

function start() {
  app.setAppUserModelId('dev.duet.twoaccounts');
  config = new Config(app.getPath('userData'));
  launchers.setDataDir(app.getPath('userData'));
  buildAppMenu();
  createWindow();
  createTray();
  usage = new UsageWatcher(() => config.get().accounts, onUsage);
  usage.start();
  if (TEST) global.__duet = { views, handoff, broadcast, setLayout, paneRects, config };
  if (config.get().openAtLogin !== undefined) {
    app.setLoginItemSettings({ openAtLogin: !!config.get().openAtLogin, args: ['--hidden'] });
  }
}

// ---------- window and panes ----------

function createWindow() {
  const c = config.get();
  win = new BrowserWindow({
    width: c.window.width,
    height: c.window.height,
    x: c.window.x,
    y: c.window.y,
    minWidth: 720,
    minHeight: 480,
    title: 'Duet',
    icon: asset('icon.png'),
    backgroundColor: '#1f1e1d',
    autoHideMenuBar: true,
    show: !process.argv.includes('--hidden'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  if (c.window.maximized) win.maximize();

  for (const id of IDS) createPane(id);

  win.on('resize', layoutPanes);
  win.on('maximize', layoutPanes);
  win.on('unmaximize', layoutPanes);
  win.on('close', (e) => {
    saveWindowState();
    if (!quitting && config.get().closeToTray) {
      e.preventDefault();
      win.hide();
      if (!config.get().trayHintShown) {
        notify('Duet is still running', 'Both accounts stay signed in. Open Duet again from the tray icon.');
        config.update({ trayHintShown: true });
      }
    }
  });
  win.webContents.on('did-finish-load', () => { layoutPanes(); pushState(); });
}

function createPane(id) {
  const ses = session.fromPartition(`persist:duet-${id}`);
  ses.setUserAgent(chromeUserAgent());
  ses.setPermissionRequestHandler((wc, permission, cb, details) => {
    cb(ALLOWED_PERMISSIONS.has(permission) && hostAllowed(details.requestingUrl || wc.getURL()));
  });
  ses.setPermissionCheckHandler((wc, permission, origin) => ALLOWED_PERMISSIONS.has(permission) && hostAllowed(origin));

  const view = new WebContentsView({
    webPreferences: { session: ses, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
  });
  view.setBackgroundColor('#262624');
  const wc = view.webContents;
  views[id] = view;
  win.contentView.addChildView(view);

  wc.setWindowOpenHandler(({ url }) => {
    if (hostAllowed(url)) {
      // Sign-in pop-ups (Google, Apple) must share this account's session.
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520, height: 720, autoHideMenuBar: true, parent: win,
          webPreferences: { session: ses, sandbox: true, contextIsolation: true },
        },
      };
    }
    openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (!hostAllowed(url)) { e.preventDefault(); openExternal(url); }
  });
  wc.on('focus', () => { focusedPane = id; });
  const update = () => {
    paneInfo[id] = { url: wc.getURL(), title: wc.getTitle(), loading: wc.isLoading(), canGoBack: wc.navigationHistory.canGoBack() };
    pushState();
  };
  wc.on('did-start-loading', update);
  wc.on('did-stop-loading', update);
  wc.on('page-title-updated', update);
  wc.on('did-navigate-in-page', update);
  wc.on('context-menu', (_e, params) => showContextMenu(wc, params, id));
  wc.on('before-input-event', (e, input) => handleShortcut(e, input, id));
  wc.on('render-process-gone', () => setTimeout(() => wc.reload(), 1000));

  wc.loadURL(HOME_URL).catch(() => {});
}

function paneRects() {
  const [w, h] = win.getContentSize();
  const layout = config.get().layout;
  const bodyY = TOP_H;
  const bodyH = Math.max(0, h - TOP_H);
  const rects = {};
  const full = (y, height) => ({ header: { x: 0, y, width: w, height: HEAD_H }, view: { x: 0, y: y + HEAD_H, width: w, height: Math.max(0, height - HEAD_H) } });
  const hidden = { header: null, view: null };
  if (layout === 'a' || layout === 'b') {
    rects[layout] = full(bodyY, bodyH);
    rects[layout === 'a' ? 'b' : 'a'] = hidden;
  } else if (layout === 'stacked') {
    const top = Math.floor((bodyH - GAP) / 2);
    rects.a = full(bodyY, top);
    rects.b = full(bodyY + top + GAP, bodyH - top - GAP);
  } else {
    const left = Math.floor((w - GAP) / 2);
    rects.a = { header: { x: 0, y: bodyY, width: left, height: HEAD_H }, view: { x: 0, y: bodyY + HEAD_H, width: left, height: bodyH - HEAD_H } };
    rects.b = { header: { x: left + GAP, y: bodyY, width: w - left - GAP, height: HEAD_H }, view: { x: left + GAP, y: bodyY + HEAD_H, width: w - left - GAP, height: bodyH - HEAD_H } };
  }
  return rects;
}

function layoutPanes() {
  if (!win || win.isDestroyed()) return;
  const rects = paneRects();
  for (const id of IDS) {
    const r = rects[id];
    const visible = !!r.view && !overlayOpen;
    views[id].setVisible(visible);
    if (r.view) views[id].setBounds(r.view);
  }
  win.webContents.send('rects', rects);
}

function setLayout(layout) {
  if (!['split', 'stacked', 'a', 'b'].includes(layout)) return;
  config.update({ layout });
  layoutPanes();
  pushState();
}

function showWindow(layout) {
  if (!win) return;
  if (layout) setLayout(layout);
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function saveWindowState() {
  if (!win || win.isDestroyed()) return;
  const maximized = win.isMaximized();
  const b = maximized ? config.get().window : win.getBounds();
  config.update({ window: { ...b, maximized } });
}

// ---------- state for the toolbar ----------

function state() {
  const c = config.get();
  const accounts = {};
  for (const id of IDS) {
    const a = c.accounts[id];
    accounts[id] = {
      name: a.name, color: a.color, claudeConfigDir: a.claudeConfigDir, shareWithDefault: a.shareWithDefault,
      usesDefaultDir: launchers.isDefaultDir(a.claudeConfigDir),
      usage: usage ? usage.readings[id] || null : null,
      usageText: summary(usage ? usage.readings[id] : null),
      page: paneInfo[id],
    };
  }
  return {
    layout: c.layout, accounts, usageAlertPct: c.usageAlertPct, autoSendBroadcast: c.autoSendBroadcast,
    closeToTray: c.closeToTray, openAtLogin: !!c.openAtLogin, recentFolders: c.recentFolders,
    vercel: c.vercel, deployFolders: c.deployFolders,
    hasDesktop: !!launchers.claudeDesktopPath(), platform: process.platform, version: app.getVersion(),
  };
}

function pushState() {
  if (win && !win.isDestroyed()) win.webContents.send('state', state());
}

function toast(text, kind = 'info') {
  if (win && !win.isDestroyed()) win.webContents.send('toast', { text, kind });
}

function notify(title, body, onClick) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: asset('icon.png') });
  if (onClick) n.on('click', onClick);
  n.show();
}

// ---------- usage ----------

function onUsage(id, reading, prev) {
  pushState();
  rebuildTray();
  const limit = config.get().usageAlertPct;
  const now = highest(reading);
  const before = highest(prev);
  if (now !== null && now >= limit && (before === null || before < limit)) {
    const other = id === 'a' ? 'b' : 'a';
    const otherAcct = config.account(other);
    const otherText = summary(usage.readings[other]);
    notify(
      `${config.account(id).name} is at ${now}% of its limit`,
      `${otherAcct.name}: ${otherText}. Click to switch to ${otherAcct.name}.`,
      () => showWindow(other),
    );
  }
}

// ---------- pane actions ----------

async function waitForComposer(wc, timeoutMs = 20000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      if (!wc.isLoading() && await wc.executeJavaScript(inject.COMPOSER_READY)) return true;
    } catch { /* page still changing */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function fill(id, text, send) {
  const wc = views[id].webContents;
  if (!(await waitForComposer(wc, 8000))) return false;
  const ok = await wc.executeJavaScript(inject.fillComposer(text)).catch(() => false);
  if (ok && send) {
    await new Promise((r) => setTimeout(r, 350));
    const clicked = await wc.executeJavaScript(inject.CLICK_SEND).catch(() => false);
    if (!clicked) {
      wc.focus();
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
      wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
    }
  }
  return ok;
}

async function handoff(from, to) {
  const src = views[from].webContents;
  const fromName = config.account(from).name;
  const toName = config.account(to).name;
  let conv;
  try {
    conv = await src.executeJavaScript(inject.EXTRACT_CONVERSATION);
  } catch (e) {
    toast(`Could not read the conversation in ${fromName}: ${e.message}`, 'error');
    return;
  }
  if (!conv || !conv.transcript || conv.transcript.length < 20) {
    toast(`Open a conversation in ${fromName} first, then hand it off.`, 'error');
    return;
  }
  const prompt = inject.handoffPrompt(conv);
  clipboard.writeText(prompt);
  if (config.get().layout === from) setLayout(to);
  toast(`Moving "${conv.title || 'conversation'}" to ${toName}…`);
  const dst = views[to].webContents;
  await dst.loadURL(HOME_URL).catch(() => {});
  const ok = await waitForComposer(dst) && await dst.executeJavaScript(inject.fillComposer(prompt)).catch(() => false);
  if (ok) {
    dst.focus();
    toast(`Conversation placed in ${toName}'s message box. Check it and press Enter to continue there.`, 'ok');
  } else {
    toast(`Conversation copied. Click ${toName}'s message box and press Ctrl+V.`, 'ok');
  }
}

async function broadcast(text, targets, send) {
  text = String(text || '').trim();
  if (!text) return;
  const ids = targets.filter((t) => IDS.includes(t));
  const results = await Promise.all(ids.map((id) => fill(id, text, send)));
  const failed = ids.filter((_, i) => !results[i]).map((id) => config.account(id).name);
  if (failed.length) {
    clipboard.writeText(text);
    toast(`Couldn't find the message box in ${failed.join(' and ')}. The text is on your clipboard.`, 'error');
  } else {
    toast(send ? 'Sent.' : 'Placed in the message box. Press Enter in each pane to send.', 'ok');
  }
}

function paneAction(id, action) {
  const wc = views[id] && views[id].webContents;
  if (!wc) return;
  const other = id === 'a' ? 'b' : 'a';
  switch (action) {
    case 'new': wc.loadURL(HOME_URL).catch(() => {}); break;
    case 'reload': wc.reload(); break;
    case 'back': if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); break;
    case 'recents': wc.loadURL('https://claude.ai/recents').catch(() => {}); break;
    case 'usage': wc.loadURL('https://claude.ai/settings/usage').catch(() => {}); break;
    case 'handoff': handoff(id, other); break;
    case 'code': launch('code', id); break;
    case 'deploy': Menu.buildFromTemplate(deployMenu(id)).popup({ window: win }); break;
    case 'more': showMoreMenu(id); break;
    case 'focus': setLayout(config.get().layout === id ? 'split' : id); break;
    case 'copy-link': clipboard.writeText(wc.getURL()); toast('Link copied.'); break;
    case 'open-browser': openExternal(wc.getURL()); break;
    case 'signout':
      dialog.showMessageBox(win, {
        type: 'warning', buttons: ['Cancel', 'Sign out'], defaultId: 0, cancelId: 0,
        message: `Sign ${config.account(id).name} out of claude.ai in Duet?`,
        detail: 'This clears the cookies and storage of this pane only. Claude Code and the other pane are not affected.',
      }).then(async ({ response }) => {
        if (response !== 1) return;
        await wc.session.clearStorageData();
        wc.loadURL(HOME_URL).catch(() => {});
      });
      break;
    default: break;
  }
}

function showMoreMenu(id) {
  const a = config.account(id);
  const recent = config.get().recentFolders.slice(0, 4).map((f) => ({ label: `Claude Code in ${f}`, click: () => launch('code', id, f) }));
  Menu.buildFromTemplate([
    { label: 'Open Claude Code in folder…', click: () => launch('code', id) },
    ...recent,
    { label: 'Open VS Code in folder…', click: () => launch('vscode', id) },
    { label: 'Open Claude Desktop', enabled: !!launchers.claudeDesktopPath(), click: () => launch('desktop', id) },
    { label: 'Sign in to Claude Code…', click: () => launch('signin', id) },
    { label: 'Deploy to Vercel', submenu: deployMenu(id) },
    { type: 'separator' },
    { label: 'Usage page on claude.ai', click: () => paneAction(id, 'usage') },
    { label: 'Refresh usage meters', click: () => usage.refreshAll() },
    { label: 'Reload pane', click: () => paneAction(id, 'reload') },
    { label: 'Copy link to this chat', click: () => paneAction(id, 'copy-link') },
    { label: 'Open in your browser', click: () => paneAction(id, 'open-browser') },
    { type: 'separator' },
    { label: `Sign ${a.name} out of claude.ai…`, click: () => paneAction(id, 'signout') },
  ]).popup({ window: win });
}

// Ctrl+Shift+D: deploy the last project again (or pick a folder the first time).
function redeployLast(id) {
  const last = config.get().deployFolders[0];
  launch('deploy', id, last);
}

// The Vercel menu for an account (⋯ menu, tray and the header's Deploy button).
function deployMenu(id) {
  const c = config.get();
  const separate = c.vercel.separateAccounts;
  const whose = separate ? `${config.account(id).name}'s Vercel login` : 'Vercel login, shared by both accounts';
  const target = c.vercel.production ? 'production' : 'preview';
  const folderName = (f) => path.basename(f) || f;
  const item = (f) => {
    const project = launchers.vercelProject(f);
    const linked = project ? `Vercel project "${project.name || folderName(f)}"` : 'not set up on Vercel yet';
    return { label: `${project ? 'Redeploy' : 'Deploy'} ${folderName(f)}   (${linked}, ${f})`, click: () => launch('deploy', id, f) };
  };
  const [last, ...older] = c.deployFolders.slice(0, 6);
  const items = [];
  if (last) {
    const project = launchers.vercelProject(last);
    items.push(
      { label: `${project ? 'Redeploy' : 'Deploy'} ${folderName(last)} to ${target}`, accelerator: 'CmdOrCtrl+Shift+D', click: () => launch('deploy', id, last) },
      { type: 'separator' },
    );
  }
  if (older.length) {
    items.push({ label: 'Your other projects', enabled: false }, ...older.map(item), { type: 'separator' });
  }
  return [
    ...items,
    { label: `Deploy ${last ? 'another' : 'a'} folder to Vercel (${target})…`, click: () => launch('deploy', id) },
    { type: 'separator' },
    { label: `Sign in to Vercel… (${whose})`, click: () => launch('vercel-login', id) },
    { label: 'Sign out of Vercel', click: () => launch('vercel-logout', id) },
  ];
}

// ---------- launchers ----------

async function pickFolder(id, title, defaultPath) {
  const r = await dialog.showOpenDialog(win && win.isVisible() ? win : undefined, {
    title: title || `Open Claude Code as ${config.account(id).name} in…`,
    properties: ['openDirectory'],
    defaultPath: defaultPath || config.get().recentFolders[0],
  });
  return r.canceled ? null : r.filePaths[0];
}

async function launch(kind, id, folder) {
  const acct = config.account(id);
  try {
    if (kind === 'code') {
      if (folder === undefined) folder = await pickFolder(id);
      if (folder === null) return;
      if (folder) config.addRecentFolder(folder);
      const notes = launchers.openClaudeCode(id, acct, folder);
      toast(`Claude Code is opening as ${acct.name}.${notes.length ? ' ' + notes.join(' ') : ''}`, 'ok');
      // Usage can be read once Claude Code has signed in; check again soon.
      setTimeout(() => usage.refresh(id, true), 90 * 1000);
    } else if (kind === 'signin') {
      launchers.openClaudeCode(id, acct, null);
      toast(`A terminal opened with Claude Code as ${acct.name}. If it asks, sign in with ${acct.name}'s account. Usage meters start working after that.`, 'ok');
      setTimeout(() => usage.refresh(id, true), 120 * 1000);
    } else if (kind === 'vscode') {
      if (folder === undefined) folder = await pickFolder(id);
      if (folder === null) return;
      launchers.openVSCode(id, acct, folder, app.getPath('userData'));
      toast(`VS Code is opening as ${acct.name}.`, 'ok');
    } else if (kind === 'deploy' || kind === 'vercel-login' || kind === 'vercel-logout') {
      const v = config.get().vercel;
      const opts = {
        production: v.production,
        configDir: launchers.vercelConfigDir(id, app.getPath('userData'), v.separateAccounts),
        label: acct.name,
      };
      if (kind === 'deploy') {
        if (folder === undefined) {
          const c = config.get();
          folder = await pickFolder(id, 'Choose the website folder to deploy to Vercel', c.deployFolders[0] || c.recentFolders[0]);
        }
        if (!folder) return;
        if (!fs.existsSync(folder)) {
          config.removeDeployFolder(folder);
          rebuildTray();
          toast(`The folder ${folder} no longer exists, so it was removed from your Vercel projects.`, 'error');
          return;
        }
        const project = launchers.vercelProject(folder);
        config.addDeployFolder(folder);
        rebuildTray();
        launchers.openVercel(id, 'deploy', { ...opts, folder });
        toast(project
          ? `Redeploying ${path.basename(folder)} to Vercel project "${project.name || path.basename(folder)}" (${opts.production ? 'production' : 'preview'}) in a new terminal.`
          : `Deploying ${path.basename(folder)} to Vercel in a new terminal. The first time, Vercel asks you to sign in and set up the project.`, 'ok');
      } else {
        launchers.openVercel(id, kind === 'vercel-login' ? 'login' : 'logout', opts);
        toast(kind === 'vercel-login' ? 'A terminal opened to sign in to Vercel.' : 'A terminal opened to sign out of Vercel.', 'ok');
      }
    } else if (kind === 'desktop') {
      launchers.openClaudeDesktop(id, acct, app.getPath('userData'));
      toast(`Claude Desktop is opening for ${acct.name}. Sign in there once with that account.`, 'ok');
    }
  } catch (e) {
    toast(e.message, 'error');
    if (!win.isVisible()) notify('Duet', e.message);
  }
}

// ---------- menus, tray, shortcuts ----------

function showContextMenu(wc, p, id) {
  const items = [];
  for (const s of p.dictionarySuggestions || []) items.push({ label: s, click: () => wc.replaceMisspelling(s) });
  if (p.misspelledWord) {
    items.push({ label: 'Add to dictionary', click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) });
    items.push({ type: 'separator' });
  }
  if (p.linkURL) {
    items.push({ label: 'Open link in browser', click: () => openExternal(p.linkURL) });
    items.push({ label: 'Copy link', click: () => clipboard.writeText(p.linkURL) });
    items.push({ type: 'separator' });
  }
  if (p.isEditable) items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' });
  else if (p.selectionText) items.push({ role: 'copy' });
  const other = id === 'a' ? 'b' : 'a';
  if (p.selectionText) {
    items.push({
      label: `Ask ${config.account(other).name} about this`,
      click: () => fill(other, `${p.selectionText.trim()}\n\n`, false),
    });
  }
  items.push({ type: 'separator' }, { label: 'Back', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() }, { label: 'Reload', click: () => wc.reload() });
  Menu.buildFromTemplate(items).popup({ window: win });
}

function zoom(delta) {
  const wc = views[focusedPane].webContents;
  wc.setZoomLevel(delta === 0 ? 0 : wc.getZoomLevel() + delta);
}

function handleShortcut(e, input, id) {
  if (input.type !== 'keyDown' || !(input.control || input.meta)) return;
  const k = input.key.toLowerCase();
  const other = id === 'a' ? 'b' : 'a';
  const map = {
    '1': () => setLayout('a'), '2': () => setLayout('b'), '3': () => setLayout('split'), '4': () => setLayout('stacked'),
    'tab': () => { views[other].webContents.focus(); },
  };
  if (input.shift && k === 'h') { e.preventDefault(); handoff(id, other); return; }
  if (input.shift && k === 'o') { e.preventDefault(); paneAction(id, 'new'); return; }
  if (input.shift && k === 'd') { e.preventDefault(); redeployLast(id); return; }
  if (map[k]) { e.preventDefault(); map[k](); }
}

function buildAppMenu() {
  const isMac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [{ label: 'Settings', accelerator: 'CmdOrCtrl+,', click: () => win.webContents.send('open-settings') }, { label: 'Redeploy last Vercel project', accelerator: 'CmdOrCtrl+Shift+D', click: () => redeployLast(focusedPane) }, { type: 'separator' }, { label: 'Quit Duet', accelerator: 'CmdOrCtrl+Q', click: quit }] },
    { role: 'editMenu' },
    {
      label: 'View', submenu: [
        { label: 'Side by side', accelerator: 'CmdOrCtrl+3', click: () => setLayout('split') },
        { label: 'Stacked', accelerator: 'CmdOrCtrl+4', click: () => setLayout('stacked') },
        { label: 'Only account A', accelerator: 'CmdOrCtrl+1', click: () => setLayout('a') },
        { label: 'Only account B', accelerator: 'CmdOrCtrl+2', click: () => setLayout('b') },
        { type: 'separator' },
        { label: 'Zoom in', accelerator: 'CmdOrCtrl+=', click: () => zoom(0.5) },
        { label: 'Zoom out', accelerator: 'CmdOrCtrl+-', click: () => zoom(-0.5) },
        { label: 'Actual size', accelerator: 'CmdOrCtrl+0', click: () => zoom(0) },
        { type: 'separator' },
        { label: 'Reload pane', accelerator: 'CmdOrCtrl+R', click: () => views[focusedPane].webContents.reload() },
        { label: 'Developer tools (pane)', accelerator: 'CmdOrCtrl+Shift+I', click: () => views[focusedPane].webContents.openDevTools({ mode: 'detach' }) },
      ],
    },
  ]));
}

function createTray() {
  const img = nativeImage.createFromPath(asset(process.platform === 'darwin' ? 'tray.png' : 'tray.png'));
  tray = new Tray(img.resize({ width: process.platform === 'win32' ? 16 : 18 }));
  tray.on('click', () => (win.isVisible() && win.isFocused() ? win.hide() : showWindow()));
  rebuildTray();
}

function rebuildTray() {
  if (!tray) return;
  const c = config.get();
  const accountMenu = (id) => {
    const a = c.accounts[id];
    const recent = c.recentFolders.slice(0, 4).map((f) => ({ label: `Claude Code in ${f}`, click: () => launch('code', id, f) }));
    return {
      label: `${a.name}  —  ${summary(usage && usage.readings[id])}`,
      submenu: [
        { label: `Chat as ${a.name}`, click: () => showWindow(id) },
        { type: 'separator' },
        { label: 'Open Claude Code in folder…', click: () => launch('code', id) },
        ...recent,
        { label: 'Open VS Code in folder…', click: () => launch('vscode', id) },
        { label: 'Open Claude Desktop', enabled: !!launchers.claudeDesktopPath(), click: () => launch('desktop', id) },
        { type: 'separator' },
        { label: 'Sign in to Claude Code…', click: () => launch('signin', id) },
        { label: 'Deploy to Vercel', submenu: deployMenu(id) },
        { label: 'Refresh usage', click: () => usage.refresh(id) },
      ],
    };
  };
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show Duet (side by side)', click: () => showWindow('split') },
    { type: 'separator' },
    accountMenu('a'),
    accountMenu('b'),
    { type: 'separator' },
    { label: 'Settings…', click: () => { showWindow(); win.webContents.send('open-settings'); } },
    { label: 'Open data folder', click: () => shell.openPath(app.getPath('userData')) },
    { type: 'separator' },
    { label: 'Quit Duet', click: quit },
  ]));
  tray.setToolTip(['Duet', ...IDS.map((id) => `${c.accounts[id].name}: ${summary(usage && usage.readings[id])}`)].join('\n'));
}

function quit() {
  quitting = true;
  saveWindowState();
  app.quit();
}

app.on('before-quit', () => { quitting = true; if (usage) usage.stop(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => showWindow());

// ---------- IPC from the toolbar ----------

ipcMain.handle('state', () => state());
ipcMain.handle('layout', (_e, layout) => setLayout(layout));
ipcMain.handle('pane', (_e, id, action) => paneAction(id, action));
ipcMain.handle('broadcast', (_e, text, targets, send) => broadcast(text, targets, send));
ipcMain.handle('launch', (_e, kind, id, folder) => launch(kind, id, folder));
ipcMain.handle('refresh-usage', () => usage.refreshAll());
ipcMain.handle('overlay', (_e, open) => { overlayOpen = !!open; layoutPanes(); });
ipcMain.handle('pick-dir', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('save-settings', (_e, s) => {
  const accounts = {};
  for (const id of IDS) {
    const a = s.accounts && s.accounts[id];
    if (!a) continue;
    accounts[id] = {
      name: String(a.name || '').trim().slice(0, 40) || config.account(id).name,
      color: /^#[0-9a-f]{6}$/i.test(a.color) ? a.color : config.account(id).color,
      claudeConfigDir: String(a.claudeConfigDir || '').trim() || config.account(id).claudeConfigDir,
      shareWithDefault: !!a.shareWithDefault,
    };
  }
  const pct = Number(s.usageAlertPct);
  config.update({
    accounts,
    usageAlertPct: pct >= 50 && pct <= 100 ? Math.round(pct) : config.get().usageAlertPct,
    autoSendBroadcast: !!s.autoSendBroadcast,
    closeToTray: !!s.closeToTray,
    openAtLogin: !!s.openAtLogin,
    vercel: { separateAccounts: !!s.vercelSeparate, production: s.vercelTarget !== 'preview' },
  });
  app.setLoginItemSettings({ openAtLogin: !!s.openAtLogin, args: ['--hidden'] });
  rebuildTray();
  pushState();
  usage.refreshAll();
  return state();
});
