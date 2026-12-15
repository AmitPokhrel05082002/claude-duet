/* global duet */
const $ = (s, el = document) => el.querySelector(s);
let S = null;          // last state from the main process
let rects = null;      // where each pane's header goes
const heads = {};

function pctClass(p) { return p >= 90 ? 'bad' : p >= 70 ? 'warn' : ''; }
function resetIn(iso) {
  if (!iso) return '';
  const ms = new Date(iso) - Date.now();
  if (!(ms > 0)) return 'resetting';
  const h = Math.floor(ms / 3600000), m = Math.round((ms % 3600000) / 60000);
  return h >= 24 ? `resets in ${Math.floor(h / 24)}d ${h % 24}h` : h ? `resets in ${h}h ${m}m` : `resets in ${m}m`;
}

function makeHead(id) {
  const el = $('#head-tpl').content.firstElementChild.cloneNode(true);
  el.dataset.id = id;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    duet.pane(id, b.dataset.act);
  });
  $('#heads').appendChild(el);
  return el;
}

function renderHeads() {
  if (!S) return;
  for (const id of ['a', 'b']) {
    const el = heads[id] || (heads[id] = makeHead(id));
    const a = S.accounts[id];
    const other = S.accounts[id === 'a' ? 'b' : 'a'];
    el.style.setProperty('--c', a.color);
    el.style.setProperty('--c2', other.color);
    $('.name', el).textContent = a.name;
    $('.handoff', el).textContent = `Move to ${other.name} ▸`;
    $('.focus', el).textContent = S.layout === id ? '◫' : '⤢';
    $('.focus', el).title = S.layout === id ? 'Show both accounts' : 'Show only this account';
    const page = a.page || {};
    const t = (page.title || '').replace(/\s*[-|]\s*Claude\s*$/i, '');
    $('.title', el).textContent = page.loading ? 'Loading…' : (t && t !== 'Claude' ? t : '');
    $('[data-act="back"]', el).disabled = !page.canGoBack;

    const u = a.usage;
    const meter = $('.meter', el);
    meter.classList.toggle('has-usage', !!(u && u.status === 'ok'));
    $('.usage-text', el).textContent = a.usageText;
    const tip = [];
    for (const [cls, key, label] of [['five', 'fiveHour', '5-hour'], ['seven', 'sevenDay', '7-day']]) {
      const bar = $(`.bar.${cls}`, el);
      const w = u && u[key];
      bar.className = `bar ${cls} ${w ? pctClass(w.pct) : ''}`;
      $('i', bar).style.width = w ? `${Math.min(100, w.pct)}%` : '0';
      if (w) tip.push(`${label} limit: ${w.pct}% used, ${resetIn(w.resetsAt)}`);
    }
    if (u && u.plan) tip.push(`Plan: ${u.plan}`);
    if (!u || u.status !== 'ok') tip.push('Usage comes from Claude Code\'s login for this account. Use ⋯ > Sign in to Claude Code to turn it on.');
    meter.title = tip.join('\n');
  }
  placeHeads();
}

function placeHeads() {
  if (!rects) return;
  for (const id of ['a', 'b']) {
    const el = heads[id];
    if (!el) continue;
    const r = rects[id] && rects[id].header;
    el.hidden = !r;
    if (!r) continue;
    Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px` });
    el.classList.toggle('narrow-head', r.width < 780);
    el.classList.toggle('tiny-head', r.width < 560);
  }
}

function renderTop() {
  document.querySelectorAll('#layouts button').forEach((b) => b.classList.toggle('on', b.dataset.layout === S.layout));
  $('#only-a').textContent = S.accounts.a.name;
  $('#only-b').textContent = S.accounts.b.name;
  $('#bc-a').textContent = S.accounts.a.name;
  $('#bc-b').textContent = S.accounts.b.name;
  $('#bc-a').style.borderLeftColor = S.accounts.a.color;
  $('#bc-b').style.borderLeftColor = S.accounts.b.color;
  $('#broadcast .primary').textContent = S.autoSendBroadcast ? 'Send to both' : 'Both';
}

function render(state) {
  S = state;
  renderTop();
  renderHeads();
}

let toastTimer;
function showToast({ text, kind }) {
  const t = $('#toast');
  t.textContent = text;
  t.title = text;
  t.className = kind || '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hide'), kind === 'error' ? 12000 : 7000);
}

// ----- toolbar -----
$('#layouts').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) duet.layout(b.dataset.layout);
});

function sendBroadcast(target) {
  const input = $('#bc-text');
  const text = input.value.trim();
  if (!text) { input.focus(); return; }
  duet.broadcast(text, target === 'both' ? ['a', 'b'] : [target], !!S.autoSendBroadcast);
  input.value = '';
}
$('#broadcast').addEventListener('submit', (e) => { e.preventDefault(); sendBroadcast('both'); });
document.querySelectorAll('#broadcast .tgt').forEach((b) => b.addEventListener('click', () => sendBroadcast(b.dataset.target)));

// ----- settings -----
const form = $('#settings-form');
function dirHint(fs) {
  const v = fs.querySelector('[name=claudeConfigDir]').value.replace(/[\\/]+$/, '');
  const isDefault = /[\\/]\.claude$/i.test(v) && !/profiles/i.test(v);
  fs.querySelector('.dir-hint').textContent = isDefault
    ? 'This is your normal Claude Code folder: whoever is signed in to Claude Code on this computer.'
    : 'A separate Claude Code login for this account only.';
  fs.querySelector('[name=shareWithDefault]').closest('label').hidden = isDefault;
}
async function openSettings() {
  const s = S || await duet.state();
  for (const id of ['a', 'b']) {
    const fs = form.querySelector(`fieldset[data-id="${id}"]`);
    const a = s.accounts[id];
    fs.querySelector('[name=name]').value = a.name;
    fs.querySelector('[name=color]').value = a.color;
    fs.querySelector('[name=claudeConfigDir]').value = a.claudeConfigDir;
    fs.querySelector('[name=shareWithDefault]').checked = a.shareWithDefault;
    dirHint(fs);
  }
  form.usageAlertPct.value = s.usageAlertPct;
  form.autoSendBroadcast.checked = s.autoSendBroadcast;
  form.closeToTray.checked = s.closeToTray;
  form.openAtLogin.checked = s.openAtLogin;
  form.vercelSeparate.checked = !!s.vercel.separateAccounts;
  form.vercelTarget.value = s.vercel.production ? 'production' : 'preview';
  vercelHint();
  $('.version', form).textContent = `Duet ${s.version} · unofficial, not made by Anthropic`;
  $('#settings').hidden = false;
  await duet.overlay(true);
  form.querySelector('[name=name]').focus();
}
function vercelHint() {
  $('.vercel-hint', form).textContent = form.vercelSeparate.checked
    ? 'Each account signs in to its own Vercel account (Deploy menu > Sign in to Vercel, once per account).'
    : 'Both accounts deploy with the same Vercel login: the one the vercel command uses on this computer.';
}
form.vercelSeparate.addEventListener('change', vercelHint);
async function closeSettings() {
  $('#settings').hidden = true;
  await duet.overlay(false);
}
form.querySelectorAll('fieldset[data-id]').forEach((fs) => {
  fs.querySelector('[name=claudeConfigDir]').addEventListener('input', () => dirHint(fs));
  fs.querySelector('.pick').addEventListener('click', async () => {
    const d = await duet.pickDir();
    if (d) { fs.querySelector('[name=claudeConfigDir]').value = d; dirHint(fs); }
  });
});
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const accounts = {};
  form.querySelectorAll('fieldset[data-id]').forEach((fs) => {
    accounts[fs.dataset.id] = {
      name: fs.querySelector('[name=name]').value,
      color: fs.querySelector('[name=color]').value,
      claudeConfigDir: fs.querySelector('[name=claudeConfigDir]').value,
      shareWithDefault: fs.querySelector('[name=shareWithDefault]').checked,
    };
  });
  const s = await duet.saveSettings({
    accounts,
    usageAlertPct: form.usageAlertPct.value,
    autoSendBroadcast: form.autoSendBroadcast.checked,
    closeToTray: form.closeToTray.checked,
    openAtLogin: form.openAtLogin.checked,
    vercelSeparate: form.vercelSeparate.checked,
    vercelTarget: form.vercelTarget.value,
  });
  render(s);
  closeSettings();
});
$('#settings-cancel').addEventListener('click', closeSettings);
$('#settings-btn').addEventListener('click', openSettings);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#settings').hidden) closeSettings();
});

duet.on('state', render);
duet.on('rects', (r) => { rects = r; placeHeads(); });
duet.on('toast', showToast);
duet.on('open-settings', openSettings);
duet.state().then(render);
setInterval(renderHeads, 60000); // keep "resets in" fresh
