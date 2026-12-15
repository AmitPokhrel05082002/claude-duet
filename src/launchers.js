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

// Where the small per-account launch scripts go (main.js points it at userData).
let launchDir = path.join(os.tmpdir(), 'duet-launch');
function setLaunchDir(dir) { launchDir = dir; }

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

// Writes a small script that sets the account's folder and runs `claude`,
// then opens it in a new terminal window. A script is used instead of passing
// the environment because Windows Terminal may hand new tabs to an existing
// window that never saw our environment.
function openClaudeCode(id, acct, cwd, extraArgs = []) {
  const notes = prepareClaudeProfile(acct);
  cwd = cwd || os.homedir();
  const scriptsDir = launchDir;
  fs.mkdirSync(scriptsDir, { recursive: true });
  const title = `Claude Code - ${acct.name}`.replace(/[&|<>^%"]/g, '');
  const args = extraArgs.join(' ');

  if (IS_WIN) {
    // The folder is written into the script, so cmd only ever gets one quoted path.
    const script = path.join(scriptsDir, `claude-${id}.cmd`);
    const setDir = isDefaultDir(acct.claudeConfigDir)
      ? 'set "CLAUDE_CONFIG_DIR="'
      : `set "CLAUDE_CONFIG_DIR=${batchText(acct.claudeConfigDir)}"`;
    fs.writeFileSync(script, [
      '@echo off',
      'chcp 65001 >nul', // read the rest of this file as UTF-8 (non-English paths)
      `title ${title}`,
      setDir,
      'set "ANTHROPIC_API_KEY="',
      `cd /d "${batchText(cwd)}"`,
      `echo Duet: Claude Code as ${title.replace(/^Claude Code - /, '')}`,
      `claude ${args}`,
      '',
    ].join('\r\n'));
    const wt = windowsTerminal();
    if (wt) {
      detached(wt, ['-w', 'new', '--title', title, '-d', cwd, 'cmd', '/d', '/k', script]);
    } else {
      detachedCmd(['start', title, 'cmd', '/d', '/k', script]);
    }
  } else {
    const script = path.join(scriptsDir, `claude-${id}.sh`);
    const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
    fs.writeFileSync(script, [
      '#!/bin/sh',
      isDefaultDir(acct.claudeConfigDir) ? 'unset CLAUDE_CONFIG_DIR' : `export CLAUDE_CONFIG_DIR=${q(acct.claudeConfigDir)}`,
      'unset ANTHROPIC_API_KEY',
      `cd ${q(cwd)} || exit 1`,
      `echo ${q('Duet: Claude Code as ' + acct.name)}`,
      `claude ${args}`,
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

module.exports = {
  prepareClaudeProfile, openClaudeCode, openVSCode, openClaudeDesktop,
  claudeDesktopPath, accountEnv, isDefaultDir, onPath, setLaunchDir, windowsTerminal, cmdLine,
};
