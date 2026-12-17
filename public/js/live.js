// Cheevo Studio — live connection to the app.
// Uses a WebSocket (falls back to Server-Sent Events). OBS shares one browser between all its Browser Sources, and
// that browser allows only 6 ordinary connections to one address: with several overlays each holding an
// EventSource open, the rest of an overlay's requests (videos, images) would wait forever. WebSockets don't count
// toward that limit. Pages that ask for the same URL share one connection.
(function () {
  const shared = {};
  // A page shown inside another page (the app's own overlay previews) says so, so it isn't counted as an overlay in OBS.
  let inFrame = false; try { inFrame = window.top !== window; } catch (e) { inFrame = true; }
  function Live(url) {
    if (shared[url]) return shared[url];
    const key = url;
    if (inFrame && /[?&]page=/.test(url)) url += '&embed=1';
    const handlers = {};
    let ws = null, es = null, opened = false, fails = 0;
    const fire = (type, data) => { for (const fn of handlers[type] || []) { try { fn({ type, data }); } catch (e) { console.error(e); } } };
    function useSse() {
      if (es) return;
      es = new EventSource(url);
      for (const t of Object.keys(handlers)) es.addEventListener(t, e => fire(t, e.data));
    }
    function connect() {
      if (!('WebSocket' in window)) return useSse();
      try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + url); }
      catch (e) { return useSse(); }
      ws.onopen = () => { opened = true; fails = 0; };
      ws.onmessage = m => { if (m.data === 'ping') return; try { const o = JSON.parse(m.data); fire(o.e, o.d); } catch (e) { /* ignore */ } };
      ws.onclose = () => {
        ws = null;
        if (!opened && ++fails >= 3) return useSse(); // WebSockets blocked: use the old way
        setTimeout(connect, Math.min(5000, 500 + fails * 500));
      };
    }
    const api = {
      addEventListener(type, fn) {
        const first = !handlers[type];
        (handlers[type] = handlers[type] || []).push(fn);
        if (es && first) es.addEventListener(type, e => fire(type, e.data));
      }
    };
    shared[key] = api;
    connect();
    return api;
  }
  window.Live = Live;
})();
