// Unit tests for the parts of Duet that don't need Electron: run `npm test`.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { parseUsage, fetchUsage, summary, highest } = require('../src/usage');
const { merge, Config } = require('../src/config');
const { handoffPrompt, MAX_HANDOFF_CHARS } = require('../src/inject');

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'duet-test-')); }

test('parseUsage reads both windows', () => {
  const u = parseUsage({ five_hour: { utilization: 34.4, resets_at: '2026-12-15T10:00:00Z' }, seven_day: { utilization: 61, resets_at: null } });
  assert.deepStrictEqual(u.fiveHour, { pct: 34, resetsAt: '2026-12-15T10:00:00Z' });
  assert.strictEqual(u.sevenDay.pct, 61);
});

test('parseUsage tolerates missing windows', () => {
  assert.deepStrictEqual(parseUsage({}), { fiveHour: null, sevenDay: null });
});

test('fetchUsage: no credentials file means no-login', async () => {
  assert.strictEqual((await fetchUsage(tmp())).status, 'no-login');
});

test('fetchUsage: expired token is reported without a request', async () => {
  const d = tmp();
  fs.writeFileSync(path.join(d, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: 'x', expiresAt: Date.now() - 1000, subscriptionType: 'pro' } }));
  let called = false;
  const r = await fetchUsage(d, async () => { called = true; });
  assert.strictEqual(r.status, 'expired');
  assert.strictEqual(r.plan, 'pro');
  assert.strictEqual(called, false);
});

test('fetchUsage: sends bearer token and parses response', async () => {
  const d = tmp();
  fs.writeFileSync(path.join(d, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: 'tok', expiresAt: Date.now() + 3600e3 } }));
  let seen;
  const r = await fetchUsage(d, async (url, opts) => {
    seen = opts.headers;
    return { ok: true, status: 200, json: async () => ({ five_hour: { utilization: 92 }, seven_day: { utilization: 40 } }) };
  });
  assert.strictEqual(seen.Authorization, 'Bearer tok');
  assert.strictEqual(seen['anthropic-beta'], 'oauth-2025-04-20');
  assert.strictEqual(r.status, 'ok');
  assert.strictEqual(highest(r), 92);
  assert.strictEqual(summary(r), '5h 92% · 7d 40%');
});

test('fetchUsage: 429 and 401 map to statuses', async () => {
  const d = tmp();
  fs.writeFileSync(path.join(d, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: 'tok' } }));
  assert.strictEqual((await fetchUsage(d, async () => ({ ok: false, status: 429 }))).status, 'rate-limited');
  assert.strictEqual((await fetchUsage(d, async () => ({ ok: false, status: 401 }))).status, 'expired');
});

test('merge keeps defaults for keys not saved', () => {
  const m = merge({ a: { x: 1, y: 2 }, list: [1] }, { a: { y: 3 }, list: [2, 3] });
  assert.deepStrictEqual(m, { a: { x: 1, y: 3 }, list: [2, 3] });
});

test('Config saves and reloads', () => {
  const d = tmp();
  const c = new Config(d);
  c.update({ accounts: { b: { name: 'Work' } } });
  c.addRecentFolder('/x'); c.addRecentFolder('/y'); c.addRecentFolder('/x');
  const c2 = new Config(d);
  assert.strictEqual(c2.account('b').name, 'Work');
  assert.strictEqual(c2.account('a').name, 'Account A');
  assert.deepStrictEqual(c2.get().recentFolders, ['/x', '/y']);
});

test('handoffPrompt wraps transcript and keeps the end when long', () => {
  const p = handoffPrompt({ title: 'Plan', transcript: 'User:\nhi\n\nClaude:\nhello' });
  assert.match(p, /\("Plan"\)/);
  assert.match(p, /<previous_conversation>\nUser:\nhi/);
  const long = 'a'.repeat(MAX_HANDOFF_CHARS) + 'THE-END';
  const q = handoffPrompt({ title: '', transcript: long });
  assert.match(q, /THE-END/);
  assert.match(q, /left out/);
});

test('prepareClaudeProfile links shared folders and files', () => {
  const home = tmp();
  const old = process.env.HOME; const oldUP = process.env.USERPROFILE;
  process.env.HOME = home; process.env.USERPROFILE = home;
  delete require.cache[require.resolve('../src/config')];
  delete require.cache[require.resolve('../src/launchers')];
  try {
    const launchers = require('../src/launchers');
    const def = path.join(home, '.claude');
    fs.mkdirSync(path.join(def, 'skills'), { recursive: true });
    fs.writeFileSync(path.join(def, 'settings.json'), '{"theme":"dark"}');
    const dir = path.join(home, 'profiles', 'b', 'claude');
    const notes = launchers.prepareClaudeProfile({ claudeConfigDir: dir, shareWithDefault: true });
    assert.deepStrictEqual(notes, []);
    assert.ok(fs.lstatSync(path.join(dir, 'skills')).isSymbolicLink());
    assert.ok(fs.existsSync(path.join(dir, 'projects')));
    assert.strictEqual(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'), '{"theme":"dark"}');
    // A second run is harmless.
    launchers.prepareClaudeProfile({ claudeConfigDir: dir, shareWithDefault: true });
    assert.ok(launchers.isDefaultDir(def));
    const env = launchers.accountEnv({ claudeConfigDir: dir });
    assert.strictEqual(env.CLAUDE_CONFIG_DIR, dir);
    assert.strictEqual(env.ANTHROPIC_API_KEY, undefined);
  } finally {
    process.env.HOME = old; process.env.USERPROFILE = oldUP;
  }
});
