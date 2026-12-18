// Stream Station — OBS through obs-websocket v5 (built into OBS 28 and newer: Tools → WebSocket Server Settings).
// Scene autopilot (switch to a scene on an event for N seconds, then back to the scene you were on), BRB when idle,
// and the current program scene for per-scene alert volume. Zero dependencies: a small WebSocket client below.
'use strict';
const net = require('net'), tls = require('tls'), crypto = require('crypto');

// Minimal WebSocket client: text frames out (masked, as clients must), text/ping/close in. Same idea as wsConnect in
// twitch.js — kept here so the tracker edition (no twitch.js) can use this file unchanged.
function wsClient(url, h) {
  const u = new URL(url), secure = u.protocol === 'wss:', port = +u.port || (secure ? 443 : 80);
  let buf = Buffer.alloc(0), open = false, closed = false, frags = [];
  const sock = secure ? tls.connect({ host: u.hostname, port, servername: u.hostname }) : net.connect({ host: u.hostname, port });
  sock.setNoDelay(true);
  sock.once(secure ? 'secureConnect' : 'connect', () => sock.write(`GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`));
  const send = (op, payload) => {
    if (closed) return;
    const data = Buffer.from(payload || ''), mask = crypto.randomBytes(4), len = data.length;
    const head = len < 126 ? Buffer.from([0x80 | op, 0x80 | len]) : len < 65536 ? Buffer.from([0x80 | op, 0xfe, len >> 8, len & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 0xff; b.writeBigUInt64BE(BigInt(len), 2); return b; })();
    for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
    sock.write(Buffer.concat([head, mask, data]));
  };
  const finish = (code, reason) => { if (closed) return; closed = true; try { sock.destroy(); } catch (e) { /* gone */ } h.onClose && h.onClose(code, reason); };
  sock.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    if (!open) {
      const end = buf.indexOf('\r\n\r\n'); if (end < 0) return;
      const head = buf.slice(0, end).toString();
      if (!/^HTTP\/1\.1 101/.test(head)) return finish(0, 'handshake failed: ' + head.split('\r\n')[0]);
      buf = buf.slice(end + 4); open = true;
    }
    for (;;) {
      if (buf.length < 2) return;
      const fin = buf[0] & 0x80, op = buf[0] & 0x0f, masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const mk = masked ? buf.slice(off, off + 4) : null; if (masked) off += 4;
      if (buf.length < off + len) return;
      let p = Buffer.from(buf.slice(off, off + len)); buf = buf.slice(off + len);
      if (mk) for (let i = 0; i < p.length; i++) p[i] ^= mk[i & 3];
      if (op === 8) { send(8, p.slice(0, 2)); return finish(p.length >= 2 ? p.readUInt16BE(0) : 1005, p.slice(2).toString()); }
      if (op === 9) { send(10, p); continue; }
      if (op === 0 || !fin) { frags.push(p); if (fin) { p = Buffer.concat(frags); frags = []; h.onMessage && h.onMessage(p.toString()); } continue; }
      if (op === 1) h.onMessage && h.onMessage(p.toString());
    }
  });
  sock.on('error', e => finish(0, e.code === 'ECONNREFUSED' ? 'refused' : e.message));
  sock.on('close', () => finish(1006, 'connection closed'));
  return { send: text => send(1, text), close: () => { send(8, Buffer.from([0x03, 0xe8])); setTimeout(() => finish(1000, 'closed'), 200); } };
}

const EVENTS = 4 | 64; // obs-websocket event subscriptions: Scenes (program scene, scene list) + Outputs (streaming on/off)
const sha = s => crypto.createHash('sha256').update(s).digest('base64');
const authError = msg => Object.assign(new Error(msg), { auth: true });

// One obs-websocket v5 session: Hello (op 0) → Identify (op 1, with the password answer) → Identified (op 2);
// requests op 6 → responses op 7; events op 5. Resolves with { request(type, data), close(), version } once identified.
function session({ host, port, password }, on) {
  // “localhost” may resolve to IPv6 first, and OBS listens on IPv4 — go straight to 127.0.0.1.
  const h = !host || /^localhost$/i.test(host) ? '127.0.0.1' : String(host).trim(), where = `${host || 'localhost'}:${port}`;
  return new Promise((resolve, reject) => {
    let ready = false, seq = 0, version = '', early = null;
    const pending = new Map();
    const sock = wsClient(`ws://${h}:${+port || 4455}`, {
      onMessage(text) {
        let m; try { m = JSON.parse(text); } catch (e) { return; }
        const d = m.d || {};
        if (m.op === 0) {
          version = d.obsWebSocketVersion || '';
          let authentication;
          if (d.authentication) {
            if (!password) { early = authError('OBS asks for a password. Copy it from OBS: Tools → WebSocket Server Settings → Show Connect Info, and paste it here.'); return sock.close(); }
            authentication = sha(sha(password + d.authentication.salt) + d.authentication.challenge);
          }
          sock.send(JSON.stringify({ op: 1, d: { rpcVersion: 1, authentication, eventSubscriptions: EVENTS } }));
        } else if (m.op === 2) { ready = true; clearTimeout(timer); resolve(api); }
        else if (m.op === 7) {
          const p = pending.get(d.requestId); if (!p) return;
          pending.delete(d.requestId); clearTimeout(p.t);
          const st = d.requestStatus || {};
          if (st.result) p.ok(d.responseData || {}); else p.no(new Error(st.comment || `OBS couldn’t do ${d.requestType} (code ${st.code})`));
        } else if (m.op === 5 && on && on.event) { try { on.event(d.eventType, d.eventData || {}); } catch (e) { /* one bad handler shouldn't drop the connection */ } }
      },
      onClose(code, reason) {
        clearTimeout(timer);
        for (const p of pending.values()) { clearTimeout(p.t); p.no(new Error('OBS disconnected')); }
        pending.clear();
        const err = early || (code === 4009 ? authError('Wrong password — copy it again from OBS: Tools → WebSocket Server Settings → Show Connect Info.')
          : code === 4010 ? new Error('This OBS is too old for the built-in WebSocket server — update to OBS 28 or newer.')
          : reason === 'refused' ? new Error(`Can’t reach OBS at ${where}. Is OBS open, with Tools → WebSocket Server Settings → “Enable WebSocket server” ticked, and the same port?`)
          : /handshake failed/.test(reason) ? new Error(`Something answered at ${where}, but it isn’t OBS’s WebSocket server. Check the port.`)
          : new Error(ready ? 'OBS closed the connection' + (reason && reason !== 'connection closed' ? ': ' + reason : '') : `Couldn’t connect to OBS at ${where}: ${reason || 'no answer'}`));
        if (!ready) reject(err); else if (on && on.close) on.close(err);
      }
    });
    const timer = setTimeout(() => { early = new Error(`OBS at ${where} didn’t answer. Is it the WebSocket server’s port (usually 4455)?`); sock.close(); }, 8000);
    const api = {
      get version() { return version; },
      request(requestType, requestData) {
        return new Promise((ok, no) => {
          const requestId = 'ss' + (++seq);
          const t = setTimeout(() => { pending.delete(requestId); no(new Error('OBS didn’t answer ' + requestType)); }, 8000);
          pending.set(requestId, { ok, no, t });
          sock.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
        });
      },
      close: () => sock.close()
    };
  });
}

// Which rule wins when one alert batch matches several (an unlock that also masters the game → the mastery rule).
const PRIORITY = ['mastery', 'beaten', 'rare', 'achievement'];
const norm = s => String(s || '').trim().toLowerCase();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Obs {
  // o: getConfig(), saved() (config changed here, e.g. a renamed scene), emit(status), onVolume({scene, mult}), log(msg), isLive() (optional)
  constructor(o) {
    this.o = o; this.sess = null; this.state = 'off'; this.error = ''; this.scenes = []; this.current = ''; this.streaming = false;
    this.hold = null; this.queue = []; this.idle = null; this.lastActivity = Date.now(); this.history = []; this.expect = [];
    this.retryMs = 2000; this.retryT = null; this.holdT = null; this.chain = Promise.resolve(); this.key = '';
    this.idleT = setInterval(() => this.checkIdle(), 5000); if (this.idleT.unref) this.idleT.unref();
  }
  get cfg() { const c = this.o.getConfig(); c.obs = c.obs || {}; return c.obs; }
  connKey() { const C = this.cfg; return JSON.stringify([!!C.enabled, C.host, +C.port, C.password]); }
  live() { return this.streaming || !!(this.o.isLive && this.o.isLive()); }
  status() {
    const C = this.cfg, I = C.idle || {}, now = Date.now();
    const idleIn = I.enabled && I.scene && this.sess && !this.idle && !this.hold && (I.onlyLive === false || this.live()) ? Math.max(0, this.lastActivity + Math.max(1, +I.minutes || 10) * 60000 - now) : null;
    return { enabled: !!C.enabled, state: this.state, error: this.error, version: this.sess ? this.sess.version : '', scenes: this.scenes, current: this.current, streaming: this.streaming, live: this.live(),
      hold: this.hold && { scene: this.hold.scene, original: this.hold.original, why: this.hold.why, left: Math.max(0, this.hold.until - now) }, queue: this.queue.map(q => ({ scene: q.scene, seconds: q.seconds, why: q.why })),
      idle: this.idle && { scene: this.idle.scene, original: this.idle.original, since: this.idle.since }, idleIn, volume: this.volume(), log: this.history.slice(0, 25) };
  }
  emit() { clearTimeout(this.emitT); this.emitT = setTimeout(() => this.o.emit(this.status()), 60); }
  note(text, error) { this.history.unshift({ at: Date.now(), text, error: !!error }); this.history.length = Math.min(this.history.length, 40); this.o.log('  OBS: ' + text); this.emit(); }
  // Scene operations run one at a time, so two events at once can't both think they're first.
  enqueue(fn) { const p = this.chain.then(fn); this.chain = p.catch(e => this.note(e.message, true)); return p; }

  // ------------------------------------------------------------ connection
  start() {
    const C = this.cfg; this.key = this.connKey();
    if (!C.enabled) return this.stop();
    if (this.sess || this.connecting) return;
    this.connect();
  }
  async connect() {
    clearTimeout(this.retryT); this.connecting = true; this.state = 'connecting'; this.emit();
    const key = this.connKey(), C = this.cfg;
    try {
      const s = await session({ host: C.host, port: C.port, password: C.password }, {
        event: (t, d) => this.onEvent(t, d),
        close: err => { if (this.sess !== s) return; this.sess = null; this.dropAutopilot(); this.state = 'error'; this.error = err.message; this.note('Lost the connection to OBS — trying again', true); this.retry(); }
      });
      this.connecting = false;
      if (key !== this.connKey()) { s.close(); return this.start(); } // settings changed while connecting
      this.sess = s; this.state = 'connected'; this.error = ''; this.retryMs = 2000;
      await this.refresh().catch(() => {});
      this.note(`Connected to OBS${s.version ? ' (WebSocket ' + s.version + ')' : ''} — on “${this.current}”`);
    } catch (e) {
      this.connecting = false; this.state = 'error'; this.error = e.message;
      if (!e.auth) this.retry(); // a wrong password won't fix itself: wait for new settings or “Connect”
      this.emit();
    }
  }
  retry() { if (!this.cfg.enabled) return; clearTimeout(this.retryT); this.retryT = setTimeout(() => this.start(), this.retryMs); this.retryMs = Math.min(30000, this.retryMs * 2); }
  stop() {
    clearTimeout(this.retryT); const s = this.sess; this.sess = null; if (s) s.close();
    this.dropAutopilot(); this.state = 'off'; this.error = ''; this.emit();
  }
  restart() { this.retryMs = 2000; this.stop(); this.start(); }
  // After a settings save: reconnect only if the connection settings changed.
  configChanged() { if (this.connKey() !== this.key) this.restart(); else { this.sendVolume(); this.emit(); } }
  // One-off check with the given settings (doesn't touch the running connection).
  async test(opts) {
    const s = await session(opts);
    try { const l = await s.request('GetSceneList'), v = await s.request('GetVersion').catch(() => ({})); return { ok: true, obs: v.obsVersion || '', ws: s.version, scenes: sceneNames(l.scenes), current: l.currentProgramSceneName }; }
    finally { s.close(); }
  }
  // A picture of what OBS shows: a source (the game capture) or, with no name, the current scene. → base64 (no data: prefix).
  // width: scaled to this width (keeps the shape). format: 'png' (default) or 'jpg'.
  async screenshot(source, width, format) {
    const name = source || this.current || (await this.request('GetCurrentProgramScene')).currentProgramSceneName;
    const d = { sourceName: name, imageFormat: format === 'jpg' ? 'jpg' : 'png' }; if (width) d.imageWidth = Math.max(8, Math.round(width));
    const r = await this.request('GetSourceScreenshot', d);
    return String((r && r.imageData) || '').replace(/^data:[^,]*,/, '');
  }
  request(type, data) { if (!this.sess) return Promise.reject(new Error('OBS isn’t connected — check the OBS card.')); return this.sess.request(type, data); }
  async refresh() {
    const l = await this.request('GetSceneList');
    this.scenes = sceneNames(l.scenes); this.current = l.currentProgramSceneName || this.current;
    try { this.streaming = !!(await this.request('GetStreamStatus')).outputActive; } catch (e) { /* not important */ }
    this.sendVolume(); this.emit();
  }
  onEvent(type, d) {
    if (type === 'CurrentProgramSceneChanged') this.sceneChanged(d.sceneName);
    else if (type === 'SceneListChanged') { this.scenes = sceneNames(d.scenes); this.emit(); }
    else if (type === 'SceneNameChanged') this.renamed(d.oldSceneName, d.sceneName);
    else if (type === 'StreamStateChanged') { this.streaming = !!d.outputActive; if (!this.streaming) this.lastActivity = Date.now(); this.emit(); }
    else if (type === 'ExitStarted') this.note('OBS is closing');
  }
  // Keep rules, BRB and volumes pointing at a scene you rename in OBS.
  renamed(from, to) {
    const C = this.cfg; let changed = false;
    for (const r of C.rules || []) if (r.scene === from) { r.scene = to; changed = true; }
    for (const v of C.volumes || []) if (v.scene === from) { v.scene = to; changed = true; }
    if (C.idle && C.idle.scene === from) { C.idle.scene = to; changed = true; }
    for (const x of [this.hold, this.idle, ...this.queue]) if (x) { if (x.scene === from) x.scene = to; if (x.original === from) x.original = to; }
    if (this.current === from) this.current = to;
    this.scenes = this.scenes.map(s => s === from ? to : s);
    if (changed) { this.note(`Scene “${from}” was renamed to “${to}” — settings updated`); this.o.saved && this.o.saved(); }
    this.sendVolume(); this.emit();
  }
  sceneChanged(name) {
    this.current = name;
    const i = this.expect.indexOf(name);
    if (i >= 0) this.expect.splice(0, i + 1); // one of ours
    else { // you (or another tool) switched: never yank you back
      this.lastActivity = Date.now();
      if (this.hold) { this.note(`You switched to “${name}” yourself — staying there (not going back to “${this.hold.original}”)`); this.dropAutopilot(); }
      else if (this.idle) { this.note(`You switched to “${name}” — BRB is over`); this.idle = null; }
    }
    this.sendVolume(); this.emit();
  }
  dropAutopilot() { clearTimeout(this.holdT); this.hold = null; this.queue = []; this.idle = null; }
  async setScene(name) {
    this.expect.push(name); if (this.expect.length > 10) this.expect.shift();
    try { await this.request('SetCurrentProgramScene', { sceneName: name }); }
    catch (e) { const i = this.expect.lastIndexOf(name); if (i >= 0) this.expect.splice(i, 1); throw e; }
    this.current = name; this.sendVolume(); this.emit();
  }

  // ------------------------------------------------------------ per-scene volume
  volume() {
    const C = this.cfg, v = (C.volumes || []).find(x => x.scene === this.current);
    const p = v && v.percent !== '' && v.percent != null ? +v.percent : C.defaultVolume != null && C.defaultVolume !== '' ? +C.defaultVolume : 100;
    return { scene: this.current, mult: clamp(Number.isFinite(p) ? p : 100, 0, 200) / 100 };
  }
  sendVolume() { const v = this.volume(), k = JSON.stringify(v); if (k !== this.lastVol) { this.lastVol = k; this.o.onVolume(v); } }

  // ------------------------------------------------------------ autopilot
  static matches(r, ev) {
    if (!r || r.enabled === false || !r.scene) return false;
    switch (r.event) {
      case 'rare': return ev.event === 'achievement' && ev.rate != null && +ev.rate <= (+r.rareAt || 5);
      case 'bits': case 'donation': case 'raid': return ev.event === r.event && (+ev.amount || 0) >= (+r.min || 0);
      case 'command': return ev.event === 'command' && !!norm(r.command) && norm(r.command) === norm(ev.command);
      default: return ev.event === r.event;
    }
  }
  // events: [{ event, rate?, amount?, command? }] that happened together. Picks the one rule that fits best.
  fire(events, why) {
    const list = (this.cfg.rules || []).filter(r => events.some(ev => Obs.matches(r, ev)));
    if (!list.length) return null;
    const pri = r => { const i = PRIORITY.indexOf(r.event); return i < 0 ? 99 : i; };
    const rule = list.slice().sort((a, b) => pri(a) - pri(b))[0]; // stable: your order breaks ties
    this.enqueue(() => this.run(rule, why || label(rule)));
    return rule;
  }
  fireRule(id) { const r = (this.cfg.rules || []).find(x => x.id === id); if (!r) throw new Error('No such rule'); if (!r.scene) throw new Error('Pick a scene for this rule first'); return this.enqueue(() => this.run(r, 'Test: ' + label(r), true)); }
  async run(rule, why, test) {
    if (!this.sess) { if (test) throw new Error('OBS isn’t connected'); return; }
    if (!test && this.cfg.onlyLive && !this.live()) { this.note(`${why}: not switching — you’re not live`); return; }
    if (!this.scenes.includes(rule.scene)) { this.note(`${why}: there’s no scene “${rule.scene}” in OBS any more`, true); return; }
    const sec = clamp(+rule.seconds || 10, 1, 3600), now = Date.now();
    if (this.hold) {
      if (this.hold.scene === rule.scene) { this.hold.until = Math.max(this.hold.until, now + sec * 1000); this.armHold(); this.note(`${why}: already on “${rule.scene}” — kept it a little longer`); return; }
      const q = this.queue.find(x => x.scene === rule.scene);
      if (q) { q.seconds = Math.max(q.seconds, sec); return; }
      if (this.queue.length >= 5) { this.note(`${why}: skipped — 5 scene switches are already waiting`); return; }
      this.queue.push({ scene: rule.scene, seconds: sec, why }); this.note(`${why}: “${rule.scene}” is next, after “${this.hold.scene}”`); return;
    }
    if (!this.idle && this.current === rule.scene) { this.note(`${why}: already on “${rule.scene}”`); return; }
    const original = this.idle ? this.idle.original : this.current; // back from BRB too: return to the scene before BRB
    await this.setScene(rule.scene);
    this.idle = null; this.lastActivity = Date.now();
    this.hold = { scene: rule.scene, original, why, until: Date.now() + sec * 1000 }; this.armHold();
    this.note(`🎬 ${why}: “${rule.scene}” for ${sec} s, then back to “${original}”`);
  }
  armHold() { clearTimeout(this.holdT); if (this.hold) this.holdT = setTimeout(() => this.enqueue(() => this.holdDone()), Math.max(0, this.hold.until - Date.now())); this.emit(); }
  async holdDone() {
    const h = this.hold; if (!h || h.until > Date.now() + 50) return;
    const next = this.queue.shift();
    if (next && this.scenes.includes(next.scene)) {
      await this.setScene(next.scene); Object.assign(h, { scene: next.scene, why: next.why, until: Date.now() + next.seconds * 1000 }); this.armHold();
      this.note(`🎬 ${next.why}: “${next.scene}” for ${next.seconds} s`); return;
    }
    if (next) return this.holdDone(); // its scene is gone: on to the one after
    this.hold = null; clearTimeout(this.holdT);
    if (!this.scenes.includes(h.original)) { this.note(`“${h.original}” isn’t in OBS any more — staying on “${this.current}”`, true); return; }
    await this.setScene(h.original); this.note(`↩ Back to “${h.original}”`);
  }
  // “Back now”: end a timed switch or BRB straight away.
  back() {
    return this.enqueue(async () => {
      if (this.hold) { this.queue = []; this.hold.until = 0; return this.holdDone(); }
      if (this.idle) return this.endIdle('You pressed back');
    });
  }
  // A scene by (part of) its name, for chat: exact, then starts with, then contains.
  findScene(q) { q = norm(q); return this.scenes.find(s => norm(s) === q) || this.scenes.find(s => norm(s).startsWith(q)) || this.scenes.find(s => norm(s).includes(q)); }
  async switchTo(scene, seconds, why) {
    if (seconds > 0) return this.enqueue(() => this.run({ scene, seconds }, why, true));
    return this.enqueue(async () => { this.dropAutopilot(); await this.setScene(scene); this.note(`${why}: switched to “${scene}”`); });
  }

  // ------------------------------------------------------------ idle → BRB
  activity(what) {
    this.lastActivity = Date.now();
    if (this.idle && (this.cfg.idle || {}).returnOnActivity !== false) this.enqueue(() => this.endIdle(what));
    else this.emit();
  }
  chatActivity(m) {
    const mode = (this.cfg.idle || {}).chat || 'any';
    if (mode === 'off' || (mode === 'me' && !(m.roles && m.roles.broadcaster))) return;
    this.activity(mode === 'me' ? 'You chatted' : `${m.user || 'Someone'} chatted`);
  }
  checkIdle() {
    const I = this.cfg.idle || {};
    if (!I.enabled || !I.scene || !this.sess || this.hold || this.idle || this.idleBusy) return;
    if (I.onlyLive !== false && !this.live()) { this.lastActivity = Date.now(); return; } // the clock starts when you go live
    if (Date.now() - this.lastActivity < Math.max(1, +I.minutes || 10) * 60000 || this.current === I.scene || !this.scenes.includes(I.scene)) return;
    this.idleBusy = true;
    this.enqueue(async () => {
      if (this.hold || this.idle || !this.sess) return;
      const original = this.current;
      await this.setScene(I.scene);
      this.idle = { scene: I.scene, original, since: Date.now() };
      this.note(`💤 Nothing happened for ${+I.minutes || 10} min — switched to “${I.scene}”`);
    }).finally(() => { this.idleBusy = false; });
  }
  async endIdle(why) {
    const I = this.idle; if (!I) return;
    this.idle = null; this.lastActivity = Date.now();
    if (this.current !== I.scene) return this.emit(); // you already moved on
    if (!this.scenes.includes(I.original)) { this.note(`${why} — but “${I.original}” isn’t in OBS any more`, true); return; }
    await this.setScene(I.original); this.note(`👋 ${why} — back to “${I.original}”`);
  }

  // ------------------------------------------------------------ chat (main app): !scene name [seconds] and rule commands, mods only
  // Returns true when the message was ours. reply(text) answers in chat.
  onChat(m, reply) {
    const text = String(m.text || '').trim(); if (!/^[!$?.#~]\S/.test(text) || !this.cfg.enabled) return false;
    const [word, ...rest] = text.split(/\s+/), mod = !!(m.roles && (m.roles.broadcaster || m.roles.mod)), C = this.cfg;
    const rule = (C.rules || []).find(r => r.event === 'command' && r.enabled !== false && norm(r.command) === norm(word));
    if (rule) { if (mod) this.fire([{ event: 'command', command: word }], `${m.user}: ${word}`); return true; }
    if (!C.command || norm(word) !== norm(C.command)) return false;
    if (!mod) return true;
    if (!this.sess) { reply('OBS isn’t connected.'); return true; }
    if (!rest.length) { reply(`Scenes: ${this.scenes.join(', ').slice(0, 400)} — ${C.command} name [seconds] · ${C.command} back`); return true; }
    if (norm(rest[0]) === 'back' && rest.length === 1) { this.back(); return true; }
    let sec = +C.commandSec || 0;
    if (rest.length > 1 && /^\d+$/.test(rest[rest.length - 1])) sec = Math.min(3600, +rest.pop());
    const scene = this.findScene(rest.join(' '));
    if (!scene) { reply(`No scene called “${rest.join(' ')}”.`); return true; }
    this.switchTo(scene, sec, `${m.user}: ${C.command}`).catch(e => reply('Couldn’t switch: ' + e.message));
    return true;
  }
}
const sceneNames = list => (list || []).slice().sort((a, b) => (b.sceneIndex || 0) - (a.sceneIndex || 0)).map(s => s.sceneName); // OBS lists them bottom-up
const LABELS = { mastery: 'Mastery', beaten: 'Beaten game', rare: 'Rare unlock', achievement: 'Achievement', raid: 'Raid', sub: 'Sub', follow: 'Follow', bits: 'Bits', donation: 'Donation', command: 'Chat command' };
const label = r => (LABELS[r.event] || r.event || 'Rule') + (r.event === 'command' && r.command ? ' ' + r.command : '');

module.exports = { Obs, session, wsClient };
