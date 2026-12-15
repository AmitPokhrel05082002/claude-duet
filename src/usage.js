// Reads each account's Claude subscription usage (5-hour and 7-day windows).
//
// It uses the OAuth token Claude Code already saved for that account
// (<CLAUDE_CONFIG_DIR>/.credentials.json) and asks the same usage endpoint the
// /usage command reads. The limits are shared by claude.ai, Claude Desktop and
// Claude Code, so one reading covers everything you do with that account.
//
// Duet never refreshes or rewrites tokens: Claude Code owns them. When a token
// has expired, Duet just says so until Claude Code is opened for that account.
const fs = require('fs');
const path = require('path');

const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage';
// The endpoint only allows roughly 30 requests an hour per account, so poll gently.
const POLL_MS = 5 * 60 * 1000;
const MIN_MANUAL_GAP_MS = 60 * 1000;

function readCredentials(configDir) {
  const file = path.join(configDir, '.credentials.json');
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  try {
    const json = JSON.parse(raw);
    return json.claudeAiOauth || null;
  } catch {
    return null;
  }
}

function windowOf(w) {
  if (!w || typeof w.utilization !== 'number' || Number.isNaN(w.utilization)) return null;
  return { pct: Math.round(w.utilization), resetsAt: w.resets_at || null };
}

function parseUsage(json) {
  return {
    fiveHour: windowOf(json.five_hour),
    sevenDay: windowOf(json.seven_day),
  };
}

async function fetchUsage(configDir, fetchImpl = fetch) {
  const cred = readCredentials(configDir);
  if (!cred || !cred.accessToken) return { status: 'no-login' };
  const plan = cred.subscriptionType || null;
  if (cred.expiresAt && cred.expiresAt < Date.now()) return { status: 'expired', plan };
  let res;
  try {
    res = await fetchImpl(USAGE_URL, {
      headers: {
        Authorization: `Bearer ${cred.accessToken}`,
        'anthropic-beta': 'oauth-2025-04-20',
        'User-Agent': 'claude-duet/0.1',
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    return { status: 'offline', plan, error: e.message };
  }
  if (res.status === 401) return { status: 'expired', plan };
  if (res.status === 429) return { status: 'rate-limited', plan };
  if (!res.ok) return { status: 'error', plan, error: `HTTP ${res.status}` };
  try {
    return { status: 'ok', plan, ...parseUsage(await res.json()), at: Date.now() };
  } catch (e) {
    return { status: 'error', plan, error: e.message };
  }
}

class UsageWatcher {
  constructor(getAccounts, onChange) {
    this.getAccounts = getAccounts; // () => ({ a: {claudeConfigDir}, b: {...} })
    this.onChange = onChange;       // (id, reading, previous) => void
    this.readings = {};
    this.lastFetch = {};
    this.timers = [];
  }
  start() {
    const ids = Object.keys(this.getAccounts());
    // Stagger the accounts so their requests never go out together.
    ids.forEach((id, i) => {
      const t = setTimeout(() => {
        this.refresh(id, true);
        this.timers.push(setInterval(() => this.refresh(id, true), POLL_MS));
      }, 1500 + i * 20000);
      this.timers.push(t);
    });
  }
  stop() {
    this.timers.forEach((t) => clearTimeout(t) || clearInterval(t));
    this.timers = [];
  }
  async refresh(id, scheduled = false) {
    const last = this.lastFetch[id] || 0;
    if (!scheduled && Date.now() - last < MIN_MANUAL_GAP_MS) return this.readings[id];
    const acct = this.getAccounts()[id];
    if (!acct) return null;
    this.lastFetch[id] = Date.now();
    const reading = await fetchUsage(acct.claudeConfigDir);
    const prev = this.readings[id];
    // Keep showing the last good numbers through a temporary failure.
    if (reading.status !== 'ok' && prev && prev.status === 'ok' && ['offline', 'rate-limited', 'error'].includes(reading.status)) {
      this.readings[id] = { ...prev, stale: true };
    } else {
      this.readings[id] = reading;
    }
    this.onChange(id, this.readings[id], prev);
    return this.readings[id];
  }
  async refreshAll() {
    const ids = Object.keys(this.getAccounts());
    for (const id of ids) await this.refresh(id);
  }
}

function summary(reading) {
  if (!reading) return 'checking usage…';
  switch (reading.status) {
    case 'ok': {
      const f = reading.fiveHour ? `5h ${reading.fiveHour.pct}%` : null;
      const s = reading.sevenDay ? `7d ${reading.sevenDay.pct}%` : null;
      return [f, s].filter(Boolean).join(' · ') + (reading.stale ? ' (old)' : '') || 'no limits reported';
    }
    case 'no-login': return 'Claude Code not signed in';
    case 'expired': return 'login expired, open Claude Code once';
    case 'rate-limited': return 'usage check paused (rate limit)';
    case 'offline': return 'offline';
    default: return 'usage unavailable';
  }
}

function highest(reading) {
  if (!reading || reading.status !== 'ok') return null;
  const v = [reading.fiveHour, reading.sevenDay].filter(Boolean).map((w) => w.pct);
  return v.length ? Math.max(...v) : null;
}

module.exports = { UsageWatcher, fetchUsage, parseUsage, readCredentials, summary, highest, USAGE_URL };
