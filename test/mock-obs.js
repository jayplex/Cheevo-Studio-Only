// Pretend OBS for tests: a minimal obs-websocket v5 server (no password). Port: OBS_WS (default 4455).
// Answers Hello / Identify, GetVersion, GetSceneList, GetCurrentProgramScene, GetStreamStatus, GetInputList and
// GetSourceScreenshot — the "game" is a window onto a generated test map (GET /map.png on the same port), so the
// 📍 you-are-here matching can be checked: GET /mock/pos?x=&y= moves the player (top-left of the screen, map px),
// &hud=32 adds a status bar on top, &stretch=1 makes the capture 4:3 like an emulator, &bars=1 adds black side bars.
// GET /mock/state → { pos, requests }. Also usable as a module: { makeMap, png, shot }.
'use strict';
const http = require('http'), crypto = require('crypto'), zlib = require('zlib');

// ---------------------------------------------------------------- a test map: 6×5 "rooms" of 256×224, all different
function rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function makeMap(seed) {
  const W = 256 * 6, H = 224 * 5, d = Buffer.alloc(W * H * 3), R = rng(seed || 42);
  const put = (x, y, c) => { const i = (y * W + x) * 3; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; };
  for (let ry = 0; ry < 5; ry++) for (let rx = 0; rx < 6; rx++) {
    const bg = [R() * 60 | 0, R() * 60 | 0, 40 + R() * 80 | 0], wall = [120 + R() * 135 | 0, 80 + R() * 120 | 0, R() * 120 | 0], block = [R() * 255 | 0, R() * 255 | 0, R() * 255 | 0];
    for (let ty = 0; ty < 14; ty++) for (let tx = 0; tx < 16; tx++) {
      const edge = tx === 0 || ty === 0 || tx === 15 || ty === 13, door = (tx === 0 || tx === 15) && ty >= 6 && ty <= 7 || (ty === 0 || ty === 13) && tx >= 7 && tx <= 8;
      const kind = edge && !door ? 1 : R() < 0.18 ? 2 : 0, c = kind === 1 ? wall : kind === 2 ? block : bg, pat = R() * 3 | 0;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const k = kind === 0 ? ((x * 7 + y * 3 + pat * 5) % 13 === 0 ? 30 : 0) : ((x ^ y) & 4 ? 26 : -26) * (kind === 1 && (y % 8 === 0 || (x + (y >> 3) * 8) % 16 === 0) ? -1.5 : 1);
        put(rx * 256 + tx * 16 + x, ry * 224 + ty * 16 + y, c.map(v => Math.max(0, Math.min(255, v + k))));
      }
    }
  }
  return { w: W, h: H, d };
}
// ---------------------------------------------------------------- PNG (RGB, no filter) without libraries
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) { const len = Buffer.alloc(4), t = Buffer.from(type), c = Buffer.alloc(4); len.writeUInt32BE(data.length); c.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, c]); }
function png(img) {
  const raw = Buffer.alloc((img.w * 3 + 1) * img.h);
  for (let y = 0; y < img.h; y++) img.d.copy(raw, y * (img.w * 3 + 1) + 1, y * img.w * 3, (y + 1) * img.w * 3);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(img.w, 0); ih.writeUInt32BE(img.h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// Bilinear resize of an RGB picture (OBS scales the screenshot to the width asked for).
function scale(img, w, h) {
  const out = Buffer.alloc(w * h * 3), sx = img.w / w, sy = img.h / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = Math.max(0, (x + 0.5) * sx - 0.5), fy = Math.max(0, (y + 0.5) * sy - 0.5), x0 = Math.min(img.w - 1, fx | 0), y0 = Math.min(img.h - 1, fy | 0), x1 = Math.min(img.w - 1, x0 + 1), y1 = Math.min(img.h - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
    for (let c = 0; c < 3; c++) { const p = (X, Y) => img.d[(Y * img.w + X) * 3 + c]; out[(y * w + x) * 3 + c] = Math.round(p(x0, y0) * (1 - ax) * (1 - ay) + p(x1, y0) * ax * (1 - ay) + p(x0, y1) * (1 - ax) * ay + p(x1, y1) * ax * ay); }
  }
  return { w, h, d: out };
}
// The game's screen at map spot (x, y) (top-left), as OBS would capture it: maybe a status bar, 4:3 stretch, black bars, scaled to width.
function shot(map, o) {
  o = o || {}; const hud = +o.hud || 0, sw = 256, sh = 224 - hud, scr = { w: 256, h: 224, d: Buffer.alloc(256 * 224 * 3) };
  for (let y = 0; y < 224; y++) for (let x = 0; x < sw; x++) {
    const i = (y * 256 + x) * 3;
    if (y < hud) { scr.d[i] = 20; scr.d[i + 1] = 20; scr.d[i + 2] = 20; if ((x >> 3) % 3 === 0 && y > 6 && y < hud - 6) { scr.d[i] = 230; scr.d[i + 1] = 40; scr.d[i + 2] = 60; } continue; }
    const mx = Math.min(map.w - 1, (o.x | 0) + x), my = Math.min(map.h - 1, (o.y | 0) + y - hud), j = (my * map.w + mx) * 3; void sh;
    scr.d[i] = map.d[j]; scr.d[i + 1] = map.d[j + 1]; scr.d[i + 2] = map.d[j + 2];
  }
  let cap = o.stretch ? scale(scr, 896, 672) : scale(scr, 768, 672); // an emulator window at 3×
  if (o.bars) { const bw = 120, b = { w: cap.w + bw * 2, h: cap.h, d: Buffer.alloc((cap.w + bw * 2) * cap.h * 3) }; for (let y = 0; y < cap.h; y++) cap.d.copy(b.d, (y * b.w + bw) * 3, y * cap.w * 3, (y + 1) * cap.w * 3); cap = b; }
  const w = Math.round(+o.width || cap.w), h = Math.round(cap.h * w / cap.w);
  return w === cap.w ? cap : scale(cap, w, h);
}

// ---------------------------------------------------------------- the obs-websocket server
function serve(port) {
  let map2Png = null; const map = makeMap(42), mapPng = png(map), state = { pos: { x: 512, y: 448, hud: 0, stretch: 0, bars: 0 }, requests: [] };
  const inputs = [{ inputName: 'Mic/Aux', inputKind: 'wasapi_input_capture' }, { inputName: 'Webcam', inputKind: 'dshow_input' }, { inputName: 'RetroArch', inputKind: 'game_capture' }, { inputName: 'Chat text', inputKind: 'text_gdiplus_v2' }];
  const answer = (type, data) => {
    state.requests.push(type); if (state.requests.length > 200) state.requests.shift();
    if (type === 'GetVersion') return { obsVersion: '30.0.0', obsWebSocketVersion: '5.3.0' };
    if (type === 'GetSceneList') return { currentProgramSceneName: 'Game', scenes: [{ sceneName: 'Game' }, { sceneName: 'BRB' }] };
    if (type === 'GetCurrentProgramScene') return { currentProgramSceneName: 'Game' };
    if (type === 'GetStreamStatus') return { outputActive: false };
    if (type === 'GetInputList') return { inputs };
    if (type === 'GetSourceScreenshot') {
      if (!['RetroArch', 'Webcam', 'Game'].includes(data.sourceName)) throw new Error('No source was found by the name of `' + data.sourceName + '`.');
      const img = shot(map, Object.assign({}, state.pos, { width: data.imageWidth }));
      return { imageData: 'data:image/png;base64,' + png(img).toString('base64') };
    }
    return {};
  };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/map.png') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(mapPng); }
    if (u.pathname === '/map2.png') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(map2Png || (map2Png = png(makeMap(7)))); } // another map (the player isn't on it)
    if (u.pathname === '/mock/pos') { for (const k of ['x', 'y', 'hud', 'stretch', 'bars']) if (u.searchParams.has(k)) state.pos[k] = +u.searchParams.get(k) || 0; }
    if (u.pathname === '/mock/pos' || u.pathname === '/mock/state') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(state)); }
    res.writeHead(404); res.end();
  });
  server.on('upgrade', (req, sock) => {
    const key = req.headers['sec-websocket-key'];
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    const send = (obj, op) => { const p = Buffer.from(op === 8 ? '' : JSON.stringify(obj)), n = p.length; const h = n < 126 ? Buffer.from([0x80 | (op || 1), n]) : n < 65536 ? Buffer.from([0x80 | (op || 1), 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | (op || 1); b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })(); sock.write(Buffer.concat([h, p])); };
    let buf = Buffer.alloc(0);
    sock.on('data', c => {
      buf = Buffer.concat([buf, c]);
      for (;;) {
        if (buf.length < 2) return;
        const op = buf[0] & 15; let len = buf[1] & 127, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + 4 + len) return;
        const mask = buf.slice(off, off + 4), p = Buffer.from(buf.slice(off + 4, off + 4 + len)); buf = buf.slice(off + 4 + len);
        for (let i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
        if (op === 8) { try { send(null, 8); sock.end(); } catch (e) { /* gone */ } return; }
        if (op !== 1) continue;
        let m; try { m = JSON.parse(p.toString()); } catch (e) { continue; }
        if (m.op === 1) send({ op: 2, d: { negotiatedRpcVersion: 1 } });
        else if (m.op === 6) {
          const d = m.d || {};
          let out, status = { result: true, code: 100 };
          try { out = answer(d.requestType, d.requestData || {}); } catch (e) { status = { result: false, code: 600, comment: e.message }; }
          send({ op: 7, d: { requestType: d.requestType, requestId: d.requestId, requestStatus: status, responseData: out } });
        }
      }
    });
    sock.on('error', () => {});
    send({ op: 0, d: { obsWebSocketVersion: '5.3.0', rpcVersion: 1 } });
  });
  server.listen(port, '127.0.0.1');
  return server;
}

if (require.main === module) { const port = +process.env.OBS_WS || 4455; serve(port); console.log('mock OBS on ' + port); }
module.exports = { makeMap, png, shot, scale, serve };
