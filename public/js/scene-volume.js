// Stream Station — alert volume per OBS scene (overlay pages only).
// The app tells overlays which OBS scene is on air and how loud alerts should be there (“scene-volume”: { scene, mult }).
// Rather than touching every place an overlay plays sound, this scales them all at one point:
//  • <audio>/<video> (new Audio(), alert videos, clips): the volume an overlay sets is kept as-is and the element plays
//    at volume × multiplier; playing elements follow a change live. Reading .volume gives back what the overlay set.
//  • Web Audio (chiptune sounds, game effects): anything connected to the speakers goes through one gain = multiplier.
// Above 100 % only Web Audio can get louder; media elements stop at their full volume.
(function () {
  if (window.SceneVolume || typeof HTMLMediaElement === 'undefined') return;
  let mult = 1, scene = '';
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const desc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
  const want = new WeakMap(), playing = new Set();
  const apply = el => desc.set.call(el, clamp01((want.has(el) ? want.get(el) : 1) * mult));
  if (desc && desc.set) {
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      configurable: true, enumerable: desc.enumerable,
      get() { return want.has(this) ? want.get(this) : desc.get.call(this); },
      set(v) { desc.set.call(this, v); want.set(this, +v); apply(this); } // the first set throws on bad values, like the real one
    });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (!playing.has(this)) { playing.add(this); const drop = () => playing.delete(this); this.addEventListener('ended', drop, { once: true }); this.addEventListener('pause', drop, { once: true }); this.addEventListener('error', drop, { once: true }); }
      apply(this); return play.apply(this, arguments);
    };
  }
  // Web Audio: route node.connect(ctx.destination) through a per-context master gain.
  const masters = new Map();
  const AN = window.AudioNode && AudioNode.prototype, connect = AN && AN.connect;
  if (connect && window.AudioDestinationNode) {
    AN.connect = function (dest) {
      if (dest instanceof AudioDestinationNode) {
        let g = masters.get(dest.context);
        if (!g) { g = dest.context.createGain(); g.gain.value = mult; connect.call(g, dest); masters.set(dest.context, g); }
        if (this !== g) { const args = [...arguments]; args[0] = g; return connect.apply(this, args); }
      }
      return connect.apply(this, arguments);
    };
  }
  function set(m, sc) {
    m = Number.isFinite(+m) ? Math.max(0, Math.min(2, +m)) : 1;
    scene = sc || ''; if (m === mult) return; mult = m;
    for (const el of playing) apply(el);
    for (const [ctx, g] of masters) { try { g.gain.setTargetAtTime(mult, ctx.currentTime, 0.05); } catch (e) { g.gain.value = mult; } }
  }
  window.SceneVolume = {
    get mult() { return mult; }, get scene() { return scene; }, set,
    scale: v => (+v || 0) * mult,
    // Hook a page's live connection (see live.js) so the multiplier follows the scene on air.
    listen(es) { if (es && !es._sceneVol) { es._sceneVol = true; es.addEventListener('scene-volume', e => { try { const d = JSON.parse(e.data); set(d.mult, d.scene); } catch (er) { /* keep the last one */ } }); } }
  };
})();
