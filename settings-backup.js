// Settings export / import: what counts as a secret, what an import would change, and applying it.
// Shared by Stream Station and the tracker-only edition (same file in both), so backups work across them.
'use strict';

// Where passwords, keys and tokens live in config.json. Exports leave them out unless asked; imports never wipe this PC's.
const SECRET_PATHS = ['apiKey', 'pollUnlock', 'streamelements.jwt', 'updates.token', 'twitch.auth', 'twitch.botAuth', 'twitch.clientSecret',
  'chat.youtube.auth', 'chat.youtube.clientSecret', 'chat.kick.auth', 'chat.kick.clientSecret', 'chat.tiktok.apiKey', 'chat.facebook.token',
  'chat.rumble.url', 'chat.trovo.auth', 'extras.discord.webhook', 'obs.password'];
// Any other setting with one of these names is treated as a secret too (e.g. an OBS websocket password added later).
const SECRET_KEY = /^(password|passwd|\w*password|secret|\w*secret|jwt|token|accesstoken|refreshtoken|auth|botauth|apikey|webhook)$/i;
// Account names that belong to a sign-in: while this PC is signed in, an import keeps this PC's (a friend's Twitch user id
// with your Twitch token, or their RetroAchievements name with your key, would break the sign-in).
const BOUND = [[['apiKey'], ['username'], 'RetroAchievements'],
  [['twitch.auth', 'twitch.botAuth'], ['twitch.clientId', 'twitch.userId', 'twitch.login', 'twitch.displayName'], 'Twitch'],
  [['chat.youtube.auth', 'chat.youtube.clientSecret'], ['chat.youtube.clientId', 'chat.youtube.channelName'], 'YouTube'],
  [['chat.kick.auth', 'chat.kick.clientSecret'], ['chat.kick.clientId', 'chat.kick.channel', 'chat.kick.chatroomId', 'chat.kick.chatroomFor'], 'Kick'],
  [['chat.tiktok.apiKey'], ['chat.tiktok.username'], 'TikTok'], [['chat.facebook.token'], ['chat.facebook.pageId'], 'Facebook']];

const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const get = (o, p) => p.split('.').reduce((a, k) => (a && typeof a === 'object' ? a[k] : undefined), o);
const has = v => v != null && v !== '' && !(typeof v === 'object' && !Object.keys(v).length);
function set(o, p, v) { const ks = p.split('.'), last = ks.pop(); for (const k of ks) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; } o[last] = v; }
function del(o, p) { const ks = p.split('.'), last = ks.pop(); const t = ks.reduce((a, k) => (a && typeof a === 'object' ? a[k] : undefined), o); if (t && typeof t === 'object') delete t[last]; }
// Every secret path actually present in a config: the fixed list plus any setting named like a secret.
function secretPaths(c) {
  const out = new Set(SECRET_PATHS.filter(p => get(c, p) !== undefined));
  (function walk(o, pre) { if (!o || typeof o !== 'object' || Array.isArray(o)) return; for (const k of Object.keys(o)) { const p = pre ? pre + '.' + k : k; if (SECRET_KEY.test(k)) out.add(p); else walk(o[k], p); } })(c, '');
  return [...out];
}
function stripSecrets(c) { c = clone(c) || {}; for (const p of secretPaths(c)) del(c, p); return c; }
// Put the secrets of `from` back into `into` wherever `into` has none (so an import never signs you out).
function keepSecrets(into, from) {
  for (const p of secretPaths(from)) { const v = get(from, p); if (has(v) && !has(get(into, p))) set(into, p, clone(v)); }
  return into;
}
function keepAccounts(into, from) {
  for (const [secrets, names] of BOUND) if (secrets.some(p => has(get(from, p)))) for (const n of names) { const v = get(from, n); if (v !== undefined) set(into, n, clone(v)); else del(into, n); }
  return into;
}

// What an import offers, grouped the way a streamer thinks about it. Keys not listed land in their own group.
const GROUPS = [
  ['account', '👤 RetroAchievements username', ['username', 'apiKey']],
  ['tracking', '🎯 Tracking options (check interval, hardcore only, auto-start, bonus sets, focus)', ['pollSeconds', 'hardcoreOnly', 'autoStart', 'trackSubsets', 'focusId']],
  ['alerts', '🔔 Alert styles & alert canvas', ['alerts']],
  ['overlays', '🖼 Overlay settings', ['overlays', 'overlayFx', 'overlayAll']],
  ['theme', '🎨 Theme', ['theme']],
  ['twitch', '🟣 Twitch alerts, rewards & donations', ['twitch', 'streamelements']],
  ['chat', '💬 Chat & chat overlay', ['chat']],
  ['bot', '🤖 Chatbot settings, commands & games', ['bot']],
  ['extras', '✨ Extras (rarity, recap, clips, Discord)', ['extras']],
  ['launchbox', '🕹 LaunchBox', ['launchbox']],
  ['prestream', '🧪 Pre-stream check', ['prestream']],
  ['updates', '⬆ Update settings', ['updates']]
];
// allowed: the top-level keys this app knows (its defaults + what it already has), so a backup from the full app
// imported into the tracker-only edition skips the Twitch / chat / bot parts it has no use for.
function groupsFor(keys, allowed) {
  const ok = keys.filter(k => allowed.has(k)), used = new Set();
  const out = [];
  for (const [id, label, ks] of GROUPS) { const mine = ks.filter(k => ok.includes(k)); mine.forEach(k => used.add(k)); if (mine.length) out.push({ id, label, keys: mine }); }
  for (const k of ok) if (!used.has(k)) out.push({ id: 'key:' + k, label: '⚙ ' + k, keys: [k] });
  return out;
}
// Count changed settings (leaf values; list items count once each) and name a few of them.
function diff(a, b, pre, out) {
  if (JSON.stringify(a) === JSON.stringify(b)) return out;
  if (Array.isArray(a) && Array.isArray(b)) { for (let i = 0; i < Math.max(a.length, b.length); i++) if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) { out.n++; if (out.ex.length < 4) out.ex.push(`${pre}[${i + 1}]${i >= a.length ? ' (new)' : i >= b.length ? ' (removed)' : ''}`); } return out; }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], pre ? pre + '.' + k : k, out); return out; }
  if (b === undefined) return out; // the backup doesn't have it (older version): it stays as it is
  out.n++; if (out.ex.length < 4) out.ex.push(pre); return out;
}

// The incoming config as it would be applied: secrets out when this PC's sign-ins are kept. The app window's own
// settings (how it's installed on this PC) never travel.
const incoming = (b, keepLocal) => { const c = keepLocal ? stripSecrets(b.config) : clone(b.config); delete c.app; return c; };
// Settings the app only writes once they're used, so they aren't in the defaults: known all the same.
const KNOWN = ['overlayAll'];
const allowedKeys = (cur, opts) => new Set([...Object.keys(opts.defaults || {}), ...Object.keys(cur), ...KNOWN]);
// Media files the settings in a backup use that aren't in this PC's media folder (settings-only exports don't bring them).
function missingMedia(config, exists) {
  const urls = new Set(JSON.stringify(config || {}).match(/\/media\/[^"?#\\]+/g) || []);
  return [...urls].map(u => { try { return decodeURIComponent(u.slice(7)); } catch (e) { return u.slice(7); } }).filter(n => !exists(n));
}
function check(b) { if (!b || b.app !== 'cheevo-studio' || !b.config || typeof b.config !== 'object') throw new Error('That file isn’t a Stream Station settings file.'); }

// Preview: per group, how many settings an import would change. cur = this PC's config.
function preview(cur, b, opts) {
  check(b); opts = opts || {};
  const keepLocal = opts.keepLocal !== false, inc = incoming(b, keepLocal), allowed = allowedKeys(cur, opts);
  const after = applied(cur, inc, null, keepLocal, allowed);
  const groups = groupsFor(Object.keys(inc), allowed).map(g => {
    const d = { n: 0, ex: [] }; for (const k of g.keys) diff(stripSecrets({ [k]: cur[k] })[k], stripSecrets({ [k]: after[k] })[k], k, d);
    const sec = keepLocal ? 0 : secretPaths(Object.fromEntries(g.keys.map(k => [k, inc[k]]))).filter(p => JSON.stringify(get(inc, p)) !== JSON.stringify(get(cur, p))).length;
    return { id: g.id, label: g.label, changes: d.n, examples: d.ex, signIns: sec };
  });
  const kept = keepLocal ? BOUND.filter(([s]) => s.some(p => has(get(cur, p)))).map(x => x[2]) : [];
  return { app: b.app, edition: b.edition || 'full', version: b.version || '', exportedAt: b.exportedAt || '', secrets: !!b.secrets && secretPaths(b.config).some(p => has(get(b.config, p))), keepLocal, groups,
    skipped: Object.keys(inc).filter(k => !allowed.has(k)), kept };
}
// The config after an import of the given top-level keys (null = all allowed ones).
function applied(cur, inc, keys, keepLocal, allowed) {
  const next = clone(cur);
  for (const k of keys || Object.keys(inc)) if (k in inc && (!allowed || allowed.has(k))) next[k] = clone(inc[k]);
  keepSecrets(next, cur);
  if (keepLocal) keepAccounts(next, cur);
  return next;
}
// Apply an import into cur (changed in place, so everything holding the config sees it). parts: group ids or plain
// top-level keys (null = everything). Returns the keys that were brought in.
function restore(cur, b, parts, opts) {
  check(b); opts = opts || {};
  const keepLocal = !!opts.keepLocal, inc = incoming(b, keepLocal), allowed = allowedKeys(cur, opts);
  const groups = groupsFor(Object.keys(inc), allowed);
  const keys = parts && parts.length ? [...new Set(parts.flatMap(p => { const g = groups.find(x => x.id === p); return g ? g.keys : p in inc && allowed.has(p) ? [p] : []; }))] : groups.flatMap(g => g.keys);
  const next = applied(cur, inc, keys, keepLocal, allowed);
  for (const k of Object.keys(next)) cur[k] = next[k];
  return keys;
}

module.exports = { SECRET_PATHS, secretPaths, stripSecrets, keepSecrets, keepAccounts, groupsFor, preview, restore, missingMedia, GROUPS };
