// Persistent settings for Duet, stored as JSON in the app's userData folder.
const fs = require('fs');
const os = require('os');
const path = require('path');

const DEFAULT_CLAUDE_DIR = path.join(os.homedir(), '.claude');

function defaults(userData) {
  return {
    accounts: {
      a: {
        name: 'Account A',
        color: '#d97757',
        // Account A uses your normal Claude Code login by default.
        claudeConfigDir: DEFAULT_CLAUDE_DIR,
        shareWithDefault: true,
      },
      b: {
        name: 'Account B',
        color: '#2f9e94',
        claudeConfigDir: path.join(userData, 'profiles', 'b', 'claude'),
        shareWithDefault: true,
      },
    },
    layout: 'split', // split | a | b | stacked
    usageAlertPct: 90,
    autoSendBroadcast: false,
    recentFolders: [],
    // Vercel: both accounts share one Vercel login unless separateAccounts is on.
    vercel: { separateAccounts: false, production: true },
    deployFolders: [],
    closeToTray: true,
    trayHintShown: false,
    window: { width: 1500, height: 900 },
  };
}

function merge(base, extra) {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return extra === undefined ? base : extra;
  const out = { ...base };
  for (const k of Object.keys(extra)) {
    out[k] = base && typeof base[k] === 'object' && !Array.isArray(base[k]) ? merge(base[k], extra[k]) : extra[k];
  }
  return out;
}

class Config {
  constructor(userData) {
    this.userData = userData;
    this.file = path.join(userData, 'config.json');
    this.data = defaults(userData);
    try {
      this.data = merge(this.data, JSON.parse(fs.readFileSync(this.file, 'utf8')));
    } catch (e) {
      if (e.code !== 'ENOENT') console.error('Duet: config unreadable, using defaults:', e.message);
    }
  }
  get() { return this.data; }
  account(id) { return this.data.accounts[id]; }
  update(patch) {
    this.data = merge(this.data, patch);
    this.save();
    return this.data;
  }
  addRecentFolder(dir) {
    const list = [dir, ...this.data.recentFolders.filter((d) => d !== dir)].slice(0, 6);
    this.update({ recentFolders: list });
  }
  removeDeployFolder(dir) {
    this.update({ deployFolders: this.data.deployFolders.filter((d) => d !== dir) });
  }
  addDeployFolder(dir) {
    const list = [dir, ...this.data.deployFolders.filter((d) => d !== dir)].slice(0, 6);
    this.update({ deployFolders: list });
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
  profileDir(id, kind) {
    return path.join(this.userData, 'profiles', id, kind);
  }
}

module.exports = { Config, DEFAULT_CLAUDE_DIR, merge };
