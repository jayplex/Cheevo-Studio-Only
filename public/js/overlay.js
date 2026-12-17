// One page renders every overlay: /overlay/<type>. Data and settings arrive live over Server-Sent Events.
(function () {
  'use strict';
  const type = location.pathname.split('/')[2] || 'alerts';
  const params = new URLSearchParams(location.search);
  const root = document.getElementById('root');
  let config = null, state = null, prevEarned = null, justEarned = new Set(), pendingFx = new Set();
  // held: unlocked but still shown in its old place until it moves; fake: pretend-unlocked by the Preview button.
  const held = new Set(), fake = new Set();

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isSub = a => a && a.setType && a.setType !== 'core';
  const setTag = (a, on) => on && isSub(a) ? `<span class="set-tag">${esc(a.set)}</span>` : '';
  const fmt = n => n == null || n === '' ? '–' : Number(n).toLocaleString();

  // ---------------------------------------------------------- alerts overlay
  let queue = null, stage = null;
  function setupAlerts() {
    const box = document.createElement('div'); box.className = 'alerts-stage-box';
    stage = document.createElement('div'); stage.className = 'ce-stage';
    box.appendChild(stage); root.appendChild(box);
    AlertEngine.injectCss();
    const fit = () => AlertEngine.fitStage(stage, box);
    addEventListener('resize', fit); fit();
    queue = new AlertEngine.AlertQueue(stage, () => config);
    if (params.get('outline')) box.classList.add('edit');
  }

  // ---------------------------------------------------------- styling shared by data overlays
  function applyCommon(el, o) {
    if (type === 'list') { for (const c of [...el.classList]) if (c.startsWith('hl-')) el.classList.remove(c); el.classList.add('hl-' + (o.highlightStyle || 'outline')); el.style.setProperty('--lfx-col', o.unlockColor || o.accent || '#f5c542');
      // Border on unlocked badges (RetroAchievements style: gold = hardcore, silver = softcore). Older settings without it get it on.
      const ub = o.unlockedBorder || 'ra'; el.classList.toggle('ub-on', ub !== 'none'); el.classList.toggle('ub-hconly', ub === 'hardcore'); el.classList.toggle('ub-one', ub === 'all'); el.classList.toggle('ub-glow', !!o.ubGlow);
      el.style.setProperty('--ub-hc', o.ubHardcore || '#e5b143'); el.style.setProperty('--ub-sc', o.ubSoftcore || '#b8c0cc'); el.style.setProperty('--ub-w', (+o.ubWidth || 3) + 'px'); }
    AlertEngine.loadFont(o.font);
    const v = {
      '--font': `'${o.font}', system-ui, sans-serif`, '--fs': o.fontSize + 'px', '--color': o.color, '--accent': o.accent,
      '--oc': o.outlineColor, '--ow': o.outlineSize + 'px', '--panel': o.panel ? o.panelColor : 'transparent',
      '--r': o.radius + 'px', '--pad': o.padding + 'px', '--bs': (o.badgeSize || 64) + 'px', '--gap': (o.gap || 6) + 'px',
      '--bar': o.barColor || o.accent, '--bar-bg': o.barBg || 'rgba(255,255,255,.12)'
    };
    // Text layout: alignment, vertical position, picture side, spacing, capitals, shadow (not on credits / game art, which lay out themselves).
    if (type !== 'credits' && type !== 'media') {
      const ta = ['left', 'center', 'right', 'justify'].includes(o.textAlign) ? o.textAlign : 'left', ha = ['left', 'center', 'right'].includes(o.headingAlign) ? o.headingAlign : (ta === 'justify' ? 'left' : ta);
      for (const c of [...el.classList]) if (/^(ta|ha|va|pic|tsh)-/.test(c)) el.classList.remove(c);
      el.classList.add('ta-' + ta, 'ha-' + ha, 'va-' + (['top', 'middle', 'bottom'].includes(o.vAlign) ? o.vAlign : 'top'), 'pic-' + (['left', 'right', 'top'].includes(o.picPos) ? o.picPos : 'left'), 'tsh-' + (o.textShadow || 'none'));
      el.classList.toggle('hd-plain', o.headingUpper === false);
      el.style.setProperty('--lh', +o.lineHeight > 0 ? +o.lineHeight : 1.3); el.style.setProperty('--ls', (+o.letterSpacing || 0) + 'em');
      el.style.setProperty('--tt', o.textTransform || 'none'); el.style.setProperty('--hs', +o.headingSize > 0 ? +o.headingSize : 1);
    }
    for (const k in v) el.style.setProperty(k, v[k]);
    el.classList.toggle('outline', o.outlineSize > 0);
    document.body.style.background = o.transparent ? 'transparent' : o.background;
  }

  function autoScroll(scroller, on, seconds) {
    const inner = scroller.firstElementChild; if (!inner) return;
    const over = inner.scrollHeight - scroller.clientHeight;
    const sig = on + ':' + over + ':' + seconds;
    if (scroller._sig === sig) return;
    scroller._sig = sig;
    if (scroller._anim) scroller._anim.cancel();
    if (!on || over <= 4) return;
    scroller._anim = inner.animate([
      { transform: 'translateY(0)' }, { transform: 'translateY(0)', offset: .1 },
      { transform: `translateY(-${over}px)`, offset: .9 }, { transform: `translateY(-${over}px)` }
    ], { duration: Math.max(4, +seconds || 20) * 1000, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
  }

  function kv(o, entries) {
    const shown = entries.filter(([k]) => !o.labels || !o.labels[k] || o.labels[k].show);
    const label = k => esc(o.labels && o.labels[k] ? o.labels[k].text : k);
    if (o.layout === 'inline') return `<div class="inline">${shown.map(([k, v]) => `<span>${label(k) ? `<span class="k">${label(k)}</span>` : ''}<span class="v">${esc(v)}</span></span>`).join('')}</div>`;
    return `<div class="rows">${shown.map(([k, v]) => `<div class="k">${label(k)}</div><div class="v">${esc(v)}</div>`).join('')}</div>`;
  }

  // ---------------------------------------------------------- renderers
  const R = {
    focus(o) {
      const a = state.focus;
      if (!a) return `<div class="panel"><div class="empty">No achievement in focus</div></div>`;
      return `<div class="panel">${o.heading ? `<div class="heading">${esc(o.heading)}</div>` : ''}<div class="focus">
        ${o.showBadge ? `<img src="${esc(a.badge)}" class="${a.earned ? '' : 'locked'}">` : ''}
        <div><div class="t">${esc(a.title)}${o.showPoints ? `<span class="pts">${a.points}</span>` : ''}${setTag(a, o.showSet)}</div>
        ${o.showDescription ? `<div class="d">${esc(a.description)}</div>` : ''}</div></div></div>`;
    },
    recent(o) {
      const list = (state.recent || []).slice(0, Math.max(1, +o.max || 8));
      const when = d => { if (!d) return ''; const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : new Date(d).toLocaleDateString(); };
      return `<div class="panel">${o.heading ? `<div class="heading">${esc(o.heading)}</div>` : ''}<div class="scroller"><div class="scroller-inner">
        ${list.length ? list.map(a => `<div class="recent-item${justEarned.has(a.id) ? ' new' : ''}"><img src="${esc(a.badge)}"><div>
          <div class="t">${esc(a.title)}<span class="pts">${a.points}</span>${setTag(a, o.showSet)}</div>
          ${o.showDescription ? `<div class="d">${esc(a.description)}</div>` : ''}
          ${o.showDate ? `<div class="when">${when(a.earned)}</div>` : ''}</div></div>`).join('') : '<div class="empty">No unlocks yet</div>'}
        </div></div></div>`;
    },
    list(o) {
      const g = state.game; if (!g) return `<div class="panel"><div class="empty">No game</div></div>`;
      const byOrder = (a, b) => a.displayOrder - b.displayOrder || a.id - b.id;
      const got = a => !!(a.earned || fake.has(a.id)), placed = a => got(a) && !held.has(a.id) && !pendingFx.has(a.id);
      const sortList = list => {
        if (!o.showLocked) list = list.filter(a => got(a));
        if (o.sort === 'earned-first') list.sort((a, b) => (placed(b) - placed(a)) || byOrder(a, b));
        else if (o.sort === 'unearned-first') list.sort((a, b) => (placed(a) - placed(b)) || byOrder(a, b));
        else if (o.sort === 'points') list.sort((a, b) => b.points - a.points || byOrder(a, b));
        else list.sort(byOrder);
        return list;
      };
      const grid = list => `<div class="grid">${sortList(list).map(a => `<img title="${esc(a.title + ' – ' + a.description)}" src="${esc(a.badge)}" data-id="${a.id}" class="${got(a) && !pendingFx.has(a.id) ? (a.dateHardcore || fake.has(a.id) ? 'ub-hc' : 'ub-sc') : (o.grayscaleLocked ? 'locked' : '')}${o.highlightRecent && justEarned.has(a.id) && !pendingFx.has(a.id) ? ' just' : ''}">`).join('')}</div>`;
      // sets: core | all (one grid) | grouped (a header per set) | subsets (bonus sets only, grouped)
      const sums = g.setSummaries || [];
      const shownSets = sums.filter(x => o.sets === 'core' ? x.isCore : o.sets === 'subsets' ? !x.isCore : true);
      const inSet = x => g.achievements.filter(a => x.isCore ? !isSub(a) : a.setId === x.id);
      let body, head = g.totals;
      if (o.sets === 'all') { body = grid(g.achievements.slice()); head = g.allTotals || g.totals; }
      else if (shownSets.length <= 1 && o.sets !== 'subsets') body = grid(shownSets[0] ? inSet(shownSets[0]) : g.achievements.filter(a => !isSub(a)));
      else body = shownSets.map(x => `<div class="set-head"><span>${esc(x.isCore ? 'Core' : x.title)}${x.mastered ? ' ★' : ''}</span><span class="muted">${x.totals.earned}/${x.totals.count}</span></div>${grid(inSet(x))}`).join('') || '<div class="empty">No bonus sets</div>';
      if (o.sets === 'subsets') head = shownSets.reduce((t, x) => ({ earned: t.earned + x.totals.earned, count: t.count + x.totals.count }), { earned: 0, count: 0 });
      const showTitle = o.showTitle !== false, showCount = o.showCount !== false;
      const header = showTitle || showCount ? `<div class="list-head">${showTitle ? `<span class="heading" style="margin:0">${esc(g.title)}</span>` : '<span></span>'}${showCount ? `<span class="muted">${head.earned}/${head.count}</span>` : ''}</div>` : '';
      return `<div class="panel">${header}
        <div class="scroller"><div class="scroller-inner">${body}</div></div></div>`;
    },
    user(o) {
      const u = state.user; if (!u) return `<div class="panel"><div class="empty">Waiting for profile…</div></div>`;
      const body = kv(o, [['name', u.name], ['rank', u.rank ? '#' + fmt(u.rank) : '–'], ['points', fmt(u.points)], ['truePoints', fmt(u.truePoints)], ['softPoints', fmt(u.softPoints)], ['ratio', u.ratio]]);
      return `<div class="panel">${o.showAvatar && u.pic ? `<div class="with-pic"><img src="${esc(u.pic)}"><div style="flex:1;min-width:0">${body}</div></div>` : body}</div>`;
    },
    game(o) {
      const g = state.game; if (!g) return `<div class="panel"><div class="empty">No game</div></div>`;
      const body = kv(o, [['title', g.title], ['console', g.console], ['developer', g.developer], ['publisher', g.publisher], ['genre', g.genre], ['released', g.released]]);
      const art = (g.launchbox && g.launchbox.art) || {};
      const icon = (o.iconSource && o.iconSource !== 'ra' && art[o.iconSource]) || (g.launchbox && (art.square || art.box)) || g.icon;
      const lbIcon = icon !== g.icon;
      const bg = o.background && o.background !== 'none' && art[o.background] ? `<div class="gbg" style="background-image:url('${esc(art[o.background])}');opacity:${+o.bgOpacity || .35}"></div>` : '';
      return `<div class="panel">${bg}${o.showIcon && icon ? `<div class="with-pic"><img src="${esc(icon)}"${lbIcon ? ' class="lb-art"' : ''}><div style="flex:1;min-width:0">${body}</div></div>` : body}</div>`;
    },
    progress(o) {
      const g = state.game; if (!g) return `<div class="panel"><div class="empty">No game</div></div>`;
      const t = g.totals;
      // Everything sits in one scroller, so when bonus sets don't fit, the whole panel scrolls (if auto-scroll is on).
      return `<div class="panel"><div class="scroller"><div class="scroller-inner">${kv(o, [['achievements', `${t.earned} / ${t.count}`], ['points', `${fmt(t.pointsEarned)} / ${fmt(t.points)}`], ['truePoints', `${fmt(t.truePointsEarned)} / ${fmt(t.truePoints)}`], ['percent', t.percent + '%' + (g.mastered ? ' ★' : g.beaten ? ' ✓' : '')]])}
        ${o.showBar ? `<div class="bar"><div style="width:${t.percent}%"></div></div>` : ''}
        ${o.showSets ? setRows(o, g) : ''}</div></div></div>`;
    },
    presence(o) {
      const text = (o.prefix || '') + ((state.user && state.user.richPresence) || '');
      return `<div class="panel" style="justify-content:center"><div class="presence${o.marquee ? ' marquee' : ''}" style="justify-content:${o.align === 'center' ? 'center' : o.align === 'right' ? 'flex-end' : 'flex-start'};--dur:${Math.max(8, text.length / 4)}s"><span>${esc(text)}</span></div></div>`;
    },
    media(o) {
      const g = state.game; if (!g) return '';
      const art = (g.launchbox && g.launchbox.art) || {};
      // With "Use LaunchBox images" on, the usual picks come from LaunchBox when it has them, else from the website.
      const raImg = g.launchbox
        ? { boxart: art.box || g.boxArt, title: art.title || g.imageTitle, ingame: art.screenshot || g.imageIngame, icon: art.square || art.box || g.icon }
        : { boxart: g.boxArt, title: g.imageTitle, ingame: g.imageIngame, icon: g.icon };
      const st = `object-fit:${o.fit};image-rendering:${o.pixelated ? 'pixelated' : 'auto'}`;
      const fallback = o.fallback === 'none' ? '' : (raImg[o.fallback] || g.boxArt);
      if (o.image === 'lb-cycle') { // rotate through several LaunchBox images
        const list = String(o.cycleTypes || '').split(',').map(t => art[t.trim()]).filter(Boolean);
        if (!list.length) return fallback ? `<div class="panel media" style="height:100%"><img src="${esc(fallback)}" style="${st}"></div>` : '';
        return `<div class="panel media media-cyc" data-sec="${+o.cycleSec || 8}" style="height:100%">${list.map((u, i) => `<img src="${esc(u)}" class="${i ? '' : 'on'}" style="${st}">`).join('')}</div>`;
      }
      const src = o.image && o.image.startsWith('lb-') ? (art[o.image.slice(3)] || fallback) : (raImg[o.image] || g.boxArt);
      return src ? `<div class="panel media" style="height:100%"><img src="${esc(src)}" style="${st}"></div>` : '';
    }
  };

  // Bonus-set rows for the progress overlay: per-set hide/rename, filters, and a scroller when they overflow.
  function setRows(o, g) {
    const sl = o.setLabels || {};
    let sets = (g.setSummaries || []).filter(x => !x.isCore)
      .filter(x => !sl[x.id] || sl[x.id].show !== false)
      .filter(x => !(o.hideMasteredSets && x.mastered))
      .filter(x => !(o.hideEmptySets && x.totals.earned === 0));
    if (+o.maxSets > 0) sets = sets.slice(0, +o.maxSets);
    if (!sets.length) return '';
    const bars = o.setBars !== false;
    return `${o.setsHeading ? `<div class="heading" style="margin-top:.6em">${esc(o.setsHeading)}</div>` : ''}${sets.map(x => {
      const name = (sl[x.id] && sl[x.id].text) || x.title;
      return `<div class="set-row"><span class="k">${esc(name)}</span><span class="v">${x.totals.earned} / ${x.totals.count}${x.mastered ? ' ★' : ''}</span>${bars ? `<div class="bar sm"><div style="width:${x.totals.percent}%"></div></div>` : ''}</div>`;
    }).join('')}`;
  }

  let lastHtml = '';
  // ---- game switch: the old panel animates out while the new game's panel animates in
  let lastGid, liveGhost = null, firstPaint = true;
  function makeGhost(ov) {
    if (!ov || !ov.childNodes.length) return null;
    const r = ov.getBoundingClientRect(); if (!r.width) return null;
    const g = ov.cloneNode(true);
    const a = ov.querySelectorAll('.scroller-inner'), b = g.querySelectorAll('.scroller-inner'); // keep the scroll position it had
    a.forEach((x, i) => { if (b[i]) { b[i].style.transform = getComputedStyle(x).transform; b[i].style.animation = 'none'; } });
    Object.assign(g.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, pointerEvents: 'none', zIndex: 5 });
    g.classList.add('sw-ghost'); document.body.appendChild(g);
    return g;
  }
  function switchSettings(o) {
    const g = (config && config.overlayFx) || {};
    const mine = o.switchOwn && o.switchAnim; // an overlay only uses its own animation when “Use its own” is ticked
    return { mode: mine ? o.switchAnim : (g.switchAnim || 'cycle'), speed: +((mine && o.switchSpeed) || g.speed || 1), pool: g.pool || [] };
  }
  function runSwitch(ghost, ov, o, forced) {
    if (liveGhost && liveGhost.parentNode) liveGhost.remove();
    const st = switchSettings(o), kind = forced || window.SwitchFX && SwitchFX.pick(st.mode, st.pool);
    if (!window.SwitchFX || st.mode === 'none' && !forced) { ghost.remove(); return; }
    liveGhost = ghost;
    SwitchFX.play(kind, ghost, ov, { speed: st.speed });
  }
  function render() {
    if (type === 'alerts' || !config || !state) return;
    const o = config.overlays[type]; if (!o || !R[type]) { root.innerHTML = '<div style="color:#fff;padding:20px">Unknown overlay: ' + esc(type) + '</div>'; return; }
    let ov = root.firstElementChild;
    if (!ov) { ov = document.createElement('div'); ov.className = 'ov ov-' + type; root.appendChild(ov); }
    applyCommon(ov, o);
    const gid = state.game ? state.game.id : 0, gameChanged = lastGid !== undefined && gid !== lastGid; lastGid = gid;
    const ghost = gameChanged && window.SwitchFX ? makeGhost(ov) : null;
    const html = R[type](o);
    if (html !== lastHtml) {
      ov.innerHTML = html; lastHtml = html;
      if (window.RetroFX) ov.querySelectorAll('.panel').forEach(pn => {
        RetroFX.applyDecor(pn, o.decor, o.decorColor, o.decorOpacity);
        RetroFX.applyFrame(pn, o.frame, o.borderColor || o.accent);
      });
    }
    const sc = ov.querySelector('.scroller');
    if (sc) requestAnimationFrame(() => autoScroll(sc, o.autoScroll, o.scrollSec));
    if (ghost) runSwitch(ghost, ov, o);
    if (firstPaint && html && window.SwitchFX && ((config.overlayFx || {}).onLoad)) { // also when the overlay first shows up (OBS scene change)
      const st = switchSettings(o); if (st.mode !== 'none') SwitchFX.play(SwitchFX.pick(st.mode, st.pool), null, ov, { speed: st.speed });
    }
    firstPaint = false;
  }

  // A new unlock on the list overlay: (optional delay, badge stays locked) → animation → highlight for a while.
  // If sorting puts the unlocked badge somewhere else (e.g. "unlocked first"), it then travels there — before or after its unlock animation.
  const rects = () => { const m = {}; root.querySelectorAll('.grid img[data-id]').forEach(i => { m[i.dataset.id] = i.getBoundingClientRect(); }); return m; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function relocate(id, o) { // re-sort with the badge in its new place, animating the change
    const first = rects(); held.delete(id); lastHtml = ''; render();
    return window.ListFX ? ListFX.move(root, id, first, o) : 0;
  }
  function unlockFx(id, test) {
    const o = (config && config.overlays.list) || {};
    const delay = Math.max(0, +o.unlockDelaySec || 0) * 1000;
    if (test) fake.add(id);
    if (type === 'list') held.add(id);
    if (delay) pendingFx.add(id);
    setTimeout(async () => {
      pendingFx.delete(id); justEarned.add(id); lastHtml = ''; render();
      const fx = type === 'list' && window.ListFX && o.unlockMotion !== undefined;
      const a = state && state.game && state.game.achievements.find(x => x.id === id);
      const playHere = () => { const img = root.querySelector(`.grid img[data-id="${id}"]`); if (img && fx) ListFX.play(img, o, a); };
      if (type === 'list' && (o.unlockMoveWhen || 'after') === 'before') { await wait(relocate(id, o) + 60); playHere(); }
      else { playHere(); if (type === 'list') { await wait(fx ? ListFX.msFor(o) * .9 : 0); relocate(id, o); } }
      setTimeout(() => {
        justEarned.delete(id);
        if (fake.delete(id)) { const first = rects(); lastHtml = ''; render(); if (window.ListFX) ListFX.move(root, -1, first, Object.assign({}, o, { unlockMove: 'slide' })); } // preview over: slide it back
        else { lastHtml = ''; render(); }
      }, Math.max(1, +o.highlightSec || 6) * 1000 + 1500);
    }, delay);
  }
  function trackNewUnlocks() {
    if (!state.game) return;
    const now = new Set(state.game.achievements.filter(a => a.earned).map(a => a.id));
    if (prevEarned && prevEarned.gameId === state.game.id) {
      for (const id of now) if (!prevEarned.ids.has(id)) unlockFx(id);
    }
    prevEarned = { gameId: state.game.id, ids: now };
  }

  // ---------------------------------------------------------- live connection
  if (type === 'alerts') setupAlerts();
  const es = Live('/events'); // one shared connection per page
  es.addEventListener('config', e => {
    config = JSON.parse(e.data); lastHtml = '';
    if (stage) { const cv = config.alerts.canvas || {}; AlertEngine.setStageSize(cv.width, cv.height); AlertEngine.fitStage(stage, stage.parentNode); }
    render();
  });
  es.addEventListener('state', e => { state = JSON.parse(e.data); trackNewUnlocks(); render(); });
  es.addEventListener('alerts', e => { if (queue && config) { const d = JSON.parse(e.data); queue.push(d.items, { styleId: d.styleId }); } });
  es.addEventListener('clear', () => { if (queue) queue.clear(); });
  // "Preview game switch" in the Overlays tab: replay a switch on the current content.
  es.addEventListener('switch-test', e => {
    if (!config || !state || type === 'alerts') return;
    const d = JSON.parse(e.data || '{}'), ov = root.firstElementChild, o = config.overlays[type]; if (!ov || !o) return;
    if (d.only && d.only !== type) return;
    const g = makeGhost(ov); if (!g) return;
    g.style.filter = 'grayscale(1) brightness(.55)'; // preview: same content both sides, so the outgoing copy is dimmed to show the change
    const st = switchSettings(o), kind = d.anim || (window.SwitchFX && SwitchFX.pick(st.mode === 'none' ? 'fade' : st.mode, st.pool));
    runSwitch(g, ov, o, kind);
  });
  // "Preview unlock animation" button in the Overlays tab.
  es.addEventListener('list-test', () => {
    if (type !== 'list' || !state || !state.game) return;
    const imgs = [...root.querySelectorAll('.grid img[data-id]')]; if (!imgs.length) return;
    const locked = imgs.filter(i => i.classList.contains('locked') && !fake.has(+i.dataset.id)), vis = locked.filter(i => { const r = i.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    const pool = vis.length ? vis : locked; // a random locked badge, ideally one on screen, so the move up is visible
    const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : imgs[Math.floor(Math.random() * imgs.length)];
    unlockFx(+pick.dataset.id, true);
  });
  // Reload when the app's files change (after an update), but never in the middle of an alert.
  let myVersion = null;
  es.addEventListener('version', e => {
    const v = JSON.parse(e.data).v;
    if (!myVersion) { myVersion = v; return; }
    if (v === myVersion) return;
    const tryReload = () => (queue && (queue.busy || queue.q.length)) ? setTimeout(tryReload, 2000) : location.reload();
    tryReload();
  });
  setInterval(() => { if (type === 'recent') { lastHtml = ''; render(); } }, 60000);
  // Media overlay "cycle": crossfade to the next image every N seconds.
  let cycT = 0;
  setInterval(() => {
    const pn = document.querySelector('.media-cyc'); if (!pn) return;
    if (++cycT < (+pn.dataset.sec || 8)) return; cycT = 0;
    const imgs = [...pn.querySelectorAll('img')]; if (imgs.length < 2) return;
    const i = imgs.findIndex(x => x.classList.contains('on'));
    imgs.forEach((x, j) => x.classList.toggle('on', j === (i + 1) % imgs.length));
  }, 1000);
})();
