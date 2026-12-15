// Starts Claude Code, VS Code and Claude Desktop as a given account.
//
// The trick is the same one Claude Code supports officially: CLAUDE_CONFIG_DIR.
// Each account gets its own config folder, so its login is kept apart, while
// your settings, CLAUDE.md, skills, commands, agents and chat history are linked
// in from ~/.claude so every account feels the same (and `claude --resume`
// shows conversations from both accounts: that is how you move a Code chat over).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { DEFAULT_CLAUDE_DIR } = require('./config');

const IS_WIN = process.platform === 'win32';
const SHARED_DIRS = ['skills', 'commands', 'agents', 'projects', 'rules'];
const SHARED_FILES = ['settings.json', 'CLAUDE.md', 'keybindings.json', 'history.jsonl'];

function samePath(a, b) {
  const n = (p) => path.resolve(p).replace(/[\\/]+$/, '');
  return IS_WIN ? n(a).toLowerCase() === n(b).toLowerCase() : n(a) === n(b);
}

function isDefaultDir(dir) {
  return samePath(dir, DEFAULT_CLAUDE_DIR);
}

function exists(p) {
  try { fs.lstatSync(p); return true; } catch { return false; }
}

// Make sure the account's Claude Code folder exists and shares your setup.
// Returns a list of human-readable notes about what could not be shared.
function prepareClaudeProfile(acct) {
  const dir = acct.claudeConfigDir;
  const notes = [];
  fs.mkdirSync(dir, { recursive: true });
  if (isDefaultDir(dir) || !acct.shareWithDefault) return notes;
  fs.mkdirSync(DEFAULT_CLAUDE_DIR, { recursive: true });

  for (const name of SHARED_DIRS) {
    const src = path.join(DEFAULT_CLAUDE_DIR, name);
    const dst = path.join(dir, name);
    if (exists(dst)) continue; // never touch something already there
    fs.mkdirSync(src, { recursive: true });
    try {
      // A junction needs no admin rights or Developer Mode on Windows.
      fs.symlinkSync(src, dst, IS_WIN ? 'junction' : 'dir');
    } catch (e) {
      notes.push(`Could not share ${name}: ${e.message}`);
    }
  }
  for (const name of SHARED_FILES) {
    const src = path.join(DEFAULT_CLAUDE_DIR, name);
    const dst = path.join(dir, name);
    if (!exists(src)) continue;
    if (exists(dst)) {
      // A copy we made earlier: refresh it. A real file of its own: leave it.
      if (fs.existsSync(dst + '.duet-copy')) fs.copyFileSync(src, dst);
      continue;
    }
    try {
      fs.symlinkSync(src, dst, 'file');
    } catch {
      // Windows refuses file symlinks without Developer Mode. Settings-type
      // files are copied instead (refreshed each launch); history is skipped,
      // because two diverging copies of it would be worse than none.
      if (name === 'history.jsonl') { notes.push('Prompt history not shared (turn on Windows Developer Mode to share it).'); continue; }
      fs.copyFileSync(src, dst);
      fs.writeFileSync(dst + '.duet-copy', 'Duet copies this file from ~/.claude on every launch.\n');
    }
  }
  return notes;
}

function accountEnv(acct) {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY; // an exported key would override the account login
  if (isDefaultDir(acct.claudeConfigDir)) delete env.CLAUDE_CONFIG_DIR;
  else env.CLAUDE_CONFIG_DIR = acct.claudeConfigDir;
  return env;
}

function onPath(cmd) {
  const r = spawnSync(IS_WIN ? 'where' : 'which', [cmd], { encoding: 'utf8', windowsHide: true });
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : null;
}

// Where the small launch scripts and tools go (main.js points it at userData).
let launchDir = path.join(os.tmpdir(), 'duet-launch');
let toolsDir = path.join(os.tmpdir(), 'duet-tools');
function setDataDir(userData) {
  launchDir = path.join(userData, 'launch');
  toolsDir = path.join(userData, 'tools');
}

// Windows Terminal is an "app execution alias" in WindowsApps, a folder that is
// often missing from PATH, so look there too.
function windowsTerminal() {
  const found = onPath('wt.exe');
  if (found) return found;
  const alias = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'wt.exe');
  return exists(alias) ? alias : null;
}

// Runs a command line through cmd.exe. cmd strips the first and last quote of
// what follows /c when there are more than two, so wrap the whole line in one
// extra pair (/s makes that rule unconditional) and pass it verbatim.
function cmdLine(parts) {
  return parts.map((p) => (/^[\w\-./:\\=]+$/.test(p) ? p : `"${p}"`)).join(' ');
}
function detachedCmd(parts, opts = {}) {
  return detached('cmd.exe', ['/d', '/s', '/c', `"${cmdLine(parts)}"`], { ...opts, windowsVerbatimArguments: true });
}

// Text for a .cmd file: % starts a variable there, so double it.
const batchText = (s) => String(s).replace(/%/g, '%%');

function detached(cmd, args, opts = {}) {
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: false, ...opts });
  child.on('error', (e) => console.error(`Duet: could not start ${cmd}:`, e.message));
  child.unref();
  return child;
}

// Text for an `echo` line in a .cmd file: drop characters cmd treats specially.
const echoText = (s) => String(s).replace(/[&|<>^%"]/g, '');
const shQuote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

// Writes a small script and opens it in a new terminal window that stays open.
// A script is used instead of passing the environment because Windows Terminal
// may hand new tabs to an existing window that never saw our environment.
// `win` and `sh` are the script's own lines; the folder is written into the
// script, so cmd only ever gets one quoted path.
function openTerminal(name, title, cwd, { win, sh }) {
  fs.mkdirSync(launchDir, { recursive: true });
  title = echoText(title);
  if (IS_WIN) {
    const script = path.join(launchDir, `${name}.cmd`);
    fs.writeFileSync(script, [
      '@echo off',
      'chcp 65001 >nul', // read the rest of this file as UTF-8 (non-English paths)
      `title ${title}`,
      `cd /d "${batchText(cwd)}"`,
      ...win,
      '',
    ].join('\r\n'));
    const wt = windowsTerminal();
    if (wt) {
      detached(wt, ['-w', 'new', '--title', title, '-d', cwd, 'cmd', '/d', '/k', script]);
    } else {
      detachedCmd(['start', title, 'cmd', '/d', '/k', script]);
    }
    return;
  }
  const script = path.join(launchDir, `${name}.sh`);
  fs.writeFileSync(script, [
    '#!/bin/sh',
    `cd ${shQuote(cwd)} || exit 1`,
    ...sh,
    'exec "${SHELL:-/bin/sh}"',
    '',
  ].join('\n'), { mode: 0o755 });
  if (process.platform === 'darwin') {
    detached('open', ['-a', 'Terminal', script]);
  } else {
    const term = ['x-terminal-emulator', 'gnome-terminal', 'konsole', 'xterm'].find(onPath);
    if (!term) throw new Error('No terminal program found');
    detached(term, term === 'gnome-terminal' ? ['--', script] : ['-e', script]);
  }
}

// Opens a terminal running `claude` with the account's CLAUDE_CONFIG_DIR.
function openClaudeCode(id, acct, cwd, extraArgs = []) {
  const notes = prepareClaudeProfile(acct);
  const isDefault = isDefaultDir(acct.claudeConfigDir);
  const args = extraArgs.join(' ');
  openTerminal(`claude-${id}`, `Claude Code - ${acct.name}`, cwd || os.homedir(), {
    win: [
      isDefault ? 'set "CLAUDE_CONFIG_DIR="' : `set "CLAUDE_CONFIG_DIR=${batchText(acct.claudeConfigDir)}"`,
      'set "ANTHROPIC_API_KEY="',
      `echo Duet: Claude Code as ${echoText(acct.name)}`,
      `claude ${args}`,
    ],
    sh: [
      isDefault ? 'unset CLAUDE_CONFIG_DIR' : `export CLAUDE_CONFIG_DIR=${shQuote(acct.claudeConfigDir)}`,
      'unset ANTHROPIC_API_KEY',
      `echo ${shQuote('Duet: Claude Code as ' + acct.name)}`,
      `claude ${args}`,
    ],
  });
  return notes;
}

// VS Code: a separate window with its own data folder, so it is a separate
// process that keeps the account's CLAUDE_CONFIG_DIR. Extensions are shared
// with your normal VS Code; VS Code settings are per account.
function openVSCode(id, acct, folder, userData) {
  prepareClaudeProfile(acct);
  const code = onPath(IS_WIN ? 'code.cmd' : 'code') || onPath('code');
  if (!code) throw new Error('VS Code command "code" not found. In VS Code run "Shell Command: Install \'code\' command in PATH".');
  const args = ['--new-window'];
  if (!isDefaultDir(acct.claudeConfigDir)) {
    args.push('--user-data-dir', path.join(userData, 'profiles', id, 'vscode'));
    args.push('--extensions-dir', path.join(os.homedir(), '.vscode', 'extensions'));
  }
  if (folder) args.push(folder);
  // code.cmd is a batch file, which Node only runs through a shell.
  if (IS_WIN) {
    detachedCmd([code, ...args], { env: accountEnv(acct), windowsHide: true });
  } else {
    detached(code, args, { env: accountEnv(acct) });
  }
}

function claudeDesktopPath() {
  if (IS_WIN) {
    const p = path.join(process.env.LOCALAPPDATA || '', 'AnthropicClaude', 'claude.exe');
    return fs.existsSync(p) ? p : null;
  }
  if (process.platform === 'darwin') {
    const p = '/Applications/Claude.app/Contents/MacOS/Claude';
    return fs.existsSync(p) ? p : null;
  }
  return null;
}

// Claude Desktop (experimental): a second copy of the app on its own data
// folder keeps its own sign-in. Uses Chromium's --user-data-dir switch, which
// Anthropic does not document for the app, so a future version may ignore it.
function openClaudeDesktop(id, acct, userData) {
  const exe = claudeDesktopPath();
  if (!exe) throw new Error('Claude Desktop not found (Windows: per-user install in %LOCALAPPDATA%\\AnthropicClaude).');
  const args = [];
  if (id !== 'a') {
    const dataDir = path.join(userData, 'profiles', id, 'desktop');
    fs.mkdirSync(dataDir, { recursive: true });
    args.push(`--user-data-dir=${dataDir}`);
  }
  detached(exe, args, { env: accountEnv(acct) });
}

// ---------- Vercel ----------
// Deploys a folder with Vercel's own command-line tool, in a terminal, so its
// sign-in and first-time project questions work as usual. Duet never sees the
// Vercel login: the tool keeps it in its global config folder. Both accounts
// share that login unless "separate" is on, which gives each account its own
// folder (the tool's --global-config option).

// Arguments for the Vercel tool. action: deploy | login | logout | whoami.
function vercelArgs(action, { production = true, configDir = null } = {}) {
  const args = [action];
  if (action === 'deploy' && production) args.push('--prod');
  if (configDir) args.push('--global-config', configDir);
  return args;
}

// The Vercel project a folder is linked to, from the .vercel/project.json the
// Vercel tool writes on the first deploy: { name } or null if not set up yet.
function vercelProject(folder) {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(folder, '.vercel', 'project.json'), 'utf8'));
    if (!p.projectId) return null;
    return { name: typeof p.projectName === 'string' && p.projectName ? p.projectName : null };
  } catch {
    return null;
  }
}

// The account's own Vercel login folder, or null for the shared one.
function vercelConfigDir(id, userData, separate) {
  return separate ? path.join(userData, 'profiles', id, 'vercel') : null;
}

// Runs the copy of the tool Duet installed in its own folder. It is started
// with Node directly, so it works even when npm is set not to create command
// links (bin-links=false), which breaks `npx vercel`.
const VERCEL_RUNNER = `// Written by Duet: runs the Vercel tool installed in Duet's folder.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const [dir, ...args] = process.argv.slice(2);
const pkgFile = path.join(dir, 'node_modules', 'vercel', 'package.json');
let bin;
try {
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  bin = typeof pkg.bin === 'string' ? pkg.bin : (pkg.bin.vercel || pkg.bin.vc);
} catch (e) {
  console.error('Duet: the Vercel tool is not installed in ' + dir + ' (' + e.message + ').');
  process.exit(1);
}
const r = spawnSync(process.execPath, [path.join(path.dirname(pkgFile), bin), ...args], { stdio: 'inherit' });
process.exit(r.status === null ? 1 : r.status);
`;

// action: deploy | login | logout. opts: { folder, production, configDir, label }
function openVercel(id, action, opts = {}) {
  const { production = true, configDir = null, label = '' } = opts;
  const folder = opts.folder || os.homedir();
  if (configDir) fs.mkdirSync(configDir, { recursive: true });
  const args = vercelArgs(action, { production, configDir });
  const global = onPath(IS_WIN ? 'vercel.cmd' : 'vercel') || (IS_WIN ? onPath('vercel.exe') : null);
  const node = onPath('node');
  const npm = onPath(IS_WIN ? 'npm.cmd' : 'npm');
  if (!global && !(node && npm)) {
    throw new Error('Deploying to Vercel needs Node.js. Install it from nodejs.org, then try again.');
  }
  const toolDir = path.join(toolsDir, 'vercel');
  const runner = path.join(toolsDir, 'vercel-run.js');
  if (!global) {
    fs.mkdirSync(toolDir, { recursive: true });
    fs.writeFileSync(runner, VERCEL_RUNNER);
  }
  const pkg = path.join(toolDir, 'node_modules', 'vercel', 'package.json');
  const login = configDir ? `${label}'s own Vercel login` : 'the shared Vercel login';
  const what = action === 'deploy'
    ? `Deploying ${path.basename(folder)} to Vercel (${production ? 'production' : 'preview'}) with ${login}.`
    : action === 'login' ? `Sign in to Vercel (${login}).` : `Signing out of Vercel (${login}).`;
  const firstTime = action === 'deploy' ? 'The first time, Vercel asks you to sign in and to set up the project.' : '';

  const winQ = (a) => `"${batchText(a)}"`;
  const win = [`echo Duet: ${echoText(what)}`];
  if (firstTime) win.push(`echo ${echoText(firstTime)}`);
  win.push('echo.');
  if (global) {
    win.push(`call vercel ${args.map(winQ).join(' ')}`);
  } else {
    win.push(
      `if not exist "${batchText(pkg)}" (`,
      '  echo Duet: installing the Vercel command-line tool, first time only...',
      `  call npm install --prefix "${batchText(toolDir)}" vercel@latest --no-audit --no-fund --loglevel=error`,
      ')',
      `node "${batchText(runner)}" "${batchText(toolDir)}" ${args.map(winQ).join(' ')}`,
    );
  }
  win.push('echo.', 'echo Duet: finished. You can close this window.');

  const sh = [`echo ${shQuote('Duet: ' + what)}`];
  if (firstTime) sh.push(`echo ${shQuote(firstTime)}`);
  if (global) {
    sh.push(`vercel ${args.map(shQuote).join(' ')}`);
  } else {
    sh.push(
      `[ -f ${shQuote(pkg)} ] || { echo 'Duet: installing the Vercel command-line tool, first time only...'; npm install --prefix ${shQuote(toolDir)} vercel@latest --no-audit --no-fund --loglevel=error; }`,
      `node ${shQuote(runner)} ${shQuote(toolDir)} ${args.map(shQuote).join(' ')}`,
    );
  }
  openTerminal(`vercel-${id}`, action === 'deploy' ? `Vercel - ${path.basename(folder)}` : 'Vercel', folder, { win, sh });
}

module.exports = {
  prepareClaudeProfile, openClaudeCode, openVSCode, openClaudeDesktop, openVercel,
  claudeDesktopPath, accountEnv, isDefaultDir, onPath, setDataDir, windowsTerminal, cmdLine,
  vercelArgs, vercelConfigDir, vercelProject, VERCEL_RUNNER,
};
