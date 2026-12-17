// 📢 Alert voice: reads alerts out loud on the overlay that shows them (text-to-speech).
// Achievement alerts (unlock, rare, mastery, beaten) and — in Stream Station — Twitch / StreamElements alerts
// (follows, subs, gifts, cheers, raids, tips, channel-point redemptions), optionally with the viewer's message.
// The speech is made while the alert starts: the alert gets `speak: { url | text, … }`, and the overlay plays it
// after the alert's sound. GET /api/tts/<id> waits for the audio to be ready.
// Voices: the AI co-host's voice server (Stream Station), a voice server of its own (OpenAI-style such as
// Kokoro-FastAPI, or Piper), or the browser's built-in voice. Settings: config.alertVoice.
'use strict';

const fill = (t, v) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : ''));
const norm = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const strip = s => String(s || '').trim().replace(/\/+$/, '');

const KINDS = {
  achievement: { on: false, text: 'Achievement unlocked: {title}!' },
  rare: { on: true, text: 'Rare achievement! {title}. Only {unlockRate} percent of players have it.' },
  mastery: { on: true, text: '{game}, mastered! Every achievement unlocked.' },
  beaten: { on: true, text: '{game} beaten!' },
  follow: { on: false, text: 'Thanks for the follow, {user}!' },
  sub: { on: true, text: '{user} just subscribed! {message}' },
  resub: { on: true, text: '{user} resubscribed for {months} months! {message}' },
  giftsub: { on: true, text: '{user} gifted {amount} subs!' },
  cheer: { on: true, text: '{user} cheered {amount} bits! {message}' },
  raid: { on: true, text: '{user} is raiding with {amount} viewers!' },
  tip: { on: true, text: '{user} donated {amount}! {message}' },
  redemption: { on: false, text: '{user} redeemed {reward}. {message}' }
};
const DEFAULTS = { enabled: false, source: 'ai', engine: 'openai', url: '', apiKey: '', model: 'kokoro', voice: 'af_heart', speed: 1, volume: 0.9, browserVoice: '',
  delayMs: 1200, readMessages: true, minBits: 100, minTip: 1, maxChars: 200, skipLinks: true, blocked: [], kinds: KINDS };

class AlertVoice {
  // o: { getConfig(), ai: () => AiHost or null (Stream Station), log(msg), tracker: true in the tracker edition }
  constructor(o) { this.o = o; this.store = new Map(); this.seq = 0; }
  get c() {
    const cfg = this.o.getConfig(), a = cfg.alertVoice = cfg.alertVoice || {};
    for (const k of Object.keys(DEFAULTS)) if (a[k] === undefined) a[k] = JSON.parse(JSON.stringify(DEFAULTS[k]));
    a.kinds = a.kinds || {}; for (const k of Object.keys(KINDS)) a.kinds[k] = Object.assign({}, KINDS[k], a.kinds[k] || {});
    if (this.o.tracker && a.source === 'ai') a.source = a.url ? 'server' : 'browser'; // no AI co-host in the tracker edition
    return a;
  }
  // A viewer's message, cleaned for reading out: no links, no cheer words, not too long, nothing blocked.
  clean(msg) {
    const V = this.c; let s = String(msg || '');
    if (V.skipLinks !== false) s = s.replace(/\bhttps?:\/\/\S+|\bwww\.\S+|\b\S+\.(com|net|org|tv|gg|io|ly)\b\S*/gi, '');
    s = s.replace(/\b[A-Za-z]+\d+\b/g, '').replace(/(.)\1{4,}/g, '$1$1$1').replace(/\s{2,}/g, ' ').trim();
    const max = Math.max(20, +V.maxChars || 200); if (s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, '') + '…';
    const words = [...(V.blocked || []), ...(((this.o.ai && this.o.ai()) || {}).c || {}).blocked || []].map(norm).filter(Boolean);
    const n = ' ' + norm(s) + ' '; if (words.some(w => n.includes(' ' + w + ' '))) return '';
    return s;
  }
  // The line to say for an alert, or '' (switched off / nothing to say).
  line(kind, d) {
    const V = this.c; if (!V.enabled) return '';
    const K = V.kinds[kind]; if (!K || !K.on || !K.text) return '';
    let message = '';
    if (V.readMessages !== false && d.message) {
      const enough = kind === 'cheer' ? +d.amount >= (+V.minBits || 0) : kind === 'tip' ? +d.amount >= (+V.minTip || 0) : true;
      if (enough) message = this.clean(d.message);
    }
    const t = fill(K.text, Object.assign({}, d, { message, user: d.anonymous ? 'Anonymous' : d.user, amount: kind === 'tip' ? (d.amountText || d.amount) : d.amount, reward: d.reward && d.reward.title ? d.reward.title : d.reward }));
    return t.replace(/\s+([!?.,])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  }
  // Makes the speech in the background; returns what the overlay needs to play it.
  prepare(text) {
    const V = this.c, sp = { text, volume: +V.volume || 0.9, delayMs: Math.max(0, +V.delayMs || 0) };
    const ai = V.source === 'ai' && this.o.ai ? this.o.ai() : null;
    const engine = V.source === 'ai' ? (ai ? ai.c.tts.engine : 'browser') : V.source === 'browser' ? 'browser' : V.engine;
    if (engine === 'browser' || engine === 'none') return Object.assign(sp, { browserVoice: V.source === 'ai' && ai ? ai.c.tts.browserVoice : V.browserVoice, rate: +(V.source === 'ai' && ai ? ai.c.tts.speed : V.speed) || 1 });
    const id = (++this.seq).toString(36) + Date.now().toString(36);
    const p = (ai ? ai.tts(text) : synth(V, text)).then(a => { const e = this.store.get(id); if (e) e.audio = a; return a; })
      .catch(e => { this.o.log && this.o.log('  Alert voice: ' + e.message); return null; });
    this.store.set(id, { p, at: Date.now() });
    for (const [k, v] of this.store) if (Date.now() - v.at > 10 * 60000) this.store.delete(k);
    return Object.assign(sp, { url: '/api/tts/' + id, browserVoice: V.browserVoice || '', rate: 1 });
  }
  // Adds speech to an alert (mutates it). kind: the alert kind.
  attach(d, kind) { try { const t = this.line(kind, d); if (t) d.speak = this.prepare(t); } catch (e) { this.o.log && this.o.log('  Alert voice: ' + e.message); } return d; }
  // Achievement alerts (items from the tracker).
  attachAchievements(items, rareAt) {
    for (const it of items) {
      if (it.kind === 'achievement' && it.achievement) {
        const a = it.achievement, rare = a.unlockRate != null && a.unlockRate !== '' && +a.unlockRate <= (+rareAt || 5);
        const d = { title: a.title, description: a.description, points: a.points, unlockRate: a.unlockRate, game: (it.ctx && it.ctx.game && it.ctx.game.title) || a.gameTitle || '' };
        const t = (rare && this.line('rare', d)) || this.line('achievement', d);
        if (t) it.speak = this.prepare(t);
      } else if (it.kind === 'mastery' || it.kind === 'beaten') {
        const g = (it.ctx && it.ctx.game) || {}; const t = this.line(it.kind, { game: g.title || 'the game', set: it.set ? it.set.title : '' });
        if (t) it.speak = this.prepare(t);
      }
    }
    return items;
  }
  // GET /api/tts/<id>: waits for the audio (up to 20 s).
  async audio(id) { const e = this.store.get(id); if (!e) return null; return e.audio || await Promise.race([e.p, new Promise(r => setTimeout(() => r(null), 20000))]); }
}

// A voice server of its own: OpenAI-style (/v1/audio/speech) or Piper. Returns { buf, type }.
async function synth(V, text) {
  const h = { 'content-type': 'application/json' }; if (V.apiKey) h.authorization = 'Bearer ' + V.apiKey;
  const go = async (url, opts) => { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000); try { const r = await fetch(url, Object.assign({ signal: ctl.signal }, opts)); if (!r.ok) { const e = new Error(`${r.status} ${r.statusText}`); e.status = r.status; throw e; } return r; } catch (e) { if (e.status) throw e; throw new Error(`Can't reach ${url} (${(e.cause && e.cause.code) || e.message})`); } finally { clearTimeout(t); } };
  if (!V.url) throw new Error('No voice server address');
  if (V.engine === 'piper') {
    let r; try { r = await go(strip(V.url) + '/', { method: 'POST', headers: h, body: JSON.stringify({ text, voice: V.voice || undefined }) }); }
    catch (e) { if (![400, 404, 405].includes(e.status)) throw e; r = await go(strip(V.url) + '/?text=' + encodeURIComponent(text), { headers: h }); }
    return { buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || 'audio/wav' };
  }
  const b = strip(V.url), v1 = /\/v1$/.test(b) ? b : b + '/v1';
  const r = await go(v1 + '/audio/speech', { method: 'POST', headers: h, body: JSON.stringify({ model: V.model || 'tts-1', input: text, voice: V.voice || 'alloy', speed: +V.speed || 1, response_format: 'mp3' }) });
  return { buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || 'audio/mpeg' };
}

AlertVoice.DEFAULTS = DEFAULTS; AlertVoice.KINDS = KINDS; AlertVoice.synth = synth;
module.exports = AlertVoice;
