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
    if (type === 'hunt') {
      for (const c of [...el.classList]) if (/^(hx|ck)-/.test(c)) el.classList.remove(c);
      el.classList.add('hx-' + (o.doneStyle || 'strike'), 'ck-' + (o.check || 'box'));
      el.classList.toggle('hu-gray', !!o.grayscaleTodo);
      el.style.setProperty('--done', o.doneColor || '#5cff9d'); el.style.setProperty('--rowgap', (+o.rowGap >= 0 ? +o.rowGap : 6) + 'px');
    }
    if (type === 'goal') {
      for (const c of [...el.classList]) if (/^bs-/.test(c)) el.classList.remove(c);
      el.classList.add('bs-' + (o.barStyle || 'rounded')); el.classList.toggle('go-shine', o.barShine !== false); el.classList.toggle('go-keep', o.keepGlow !== false);
      el.style.setProperty('--go-h', (+o.barHeight || 26) + 'px'); el.style.setProperty('--go-c1', o.barColor || o.accent || '#5cff9d');
      el.style.setProperty('--go-c2', o.barColor2 || o.barColor || o.accent || '#5cff9d'); el.style.setProperty('--go-bg', o.barBg || 'rgba(255,255,255,.12)');
      el.style.setProperty('--go-reach', o.reachedColor || '#ffd84f');
    }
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
    // Achievement hunt: the picked achievements as a checklist that ticks off live.
    hunt(o) {
      const h = state.hunt || { items: [] };
      const got = a => !!(a.earned || huntFake.has(a.id));
      let items = h.items.slice();
      if (o.doneOrder === 'bottom') items.sort((a, b) => got(a) - got(b));
      else if (o.doneOrder === 'top') items.sort((a, b) => got(b) - got(a));
      else if (o.doneOrder === 'hide') items = items.filter(a => !got(a) || huntJust.has(a.id));
      const done = h.items.filter(got).length, total = h.items.length, pct = total ? Math.round(done / total * 100) : 0;
      const p = o.progress || 'count';
      const count = p === 'none' || p === 'bar' ? '' : `<span class="hu-count">${p === 'percent' ? pct + '%' : `${done}/${total}`}</span>`;
      const bar = p === 'bar' || p === 'both' ? `<div class="bar hu-bar"><div style="width:${pct}%"></div></div>` : '';
      const atTop = (o.progressPos || 'heading') === 'heading';
      const head = o.heading || (atTop && count) ? `<div class="list-head hu-head">${o.heading ? `<span class="heading" style="margin:0">${esc(o.heading)}</span>` : '<span></span>'}${atTop ? count : ''}</div>` : '';
      if (!total) return `<div class="panel">${head}<div class="empty">${esc(o.emptyText || 'No hunt set up yet')}</div></div>`;
      const check = '<span class="hu-check"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>';
      const rows = items.map(a => { const i = h.items.indexOf(a) + 1, d = got(a);
        return `<div class="hu-item${d ? ' done' : ''}${huntJust.has(a.id) ? ' just' : ''}" data-id="${a.id}">${o.check !== 'none' ? check : ''}${o.numbered ? `<span class="hu-num">${i}.</span>` : ''}${o.showBadge !== false ? `<img src="${esc(a.badge)}">` : ''}
          <div class="hu-txt"><div class="t"><span class="hu-tt">${esc(a.title)}</span>${o.showPoints !== false ? `<span class="pts">${a.points}</span>` : ''}${setTag(a, o.showSet)}</div>${o.showDescription ? `<div class="d">${esc(a.description)}</div>` : ''}</div></div>`; }).join('');
      const complete = done === total && o.completeText ? `<div class="hu-complete">${esc(o.completeText)}</div>` : '';
      return `<div class="panel hu">${head}${atTop ? bar : ''}<div class="scroller"><div class="scroller-inner">${rows}${complete}</div></div>${atTop ? '' : `<div class="hu-foot">${count}${bar}</div>`}</div>`;
    },
    // Session goal: a progress bar with a celebration when it's reached.
    goal(o) {
      const g = goalPreview || state.goal;
      if (!g || !g.enabled) return `<div class="panel"><div class="empty">${esc(o.emptyText || 'No goal set')}</div></div>`;
      const pc = g.unit === '%', n = v => pc ? Math.round(v) + '%' : fmt(v);
      const nums = o.showNumbers !== false ? `${n(g.current)} / ${n(g.target)}${pc ? '' : ' ' + esc(g.unit)}` : '', pct = o.showPercent !== false && !pc ? Math.floor(g.pct) + '%' : '';
      const txt = [nums, pct].filter(Boolean).join(' · '), pos = o.numbersPos || 'right';
      const label = o.showLabel !== false && g.label ? `<span class="go-label">${esc(g.label)}</span>` : '<span></span>';
      const top = label !== '<span></span>' || (pos === 'right' && txt) ? `<div class="go-top">${label}${pos === 'right' && txt ? `<span class="go-num">${txt}</span>` : ''}</div>` : '';
      return `<div class="panel go${g.reached ? ' reached' : ''}">${o.heading ? `<div class="heading">${esc(o.heading)}</div>` : ''}${top}
        <div class="go-wrap"><div class="go-bar"><div class="go-fill" data-w="${g.pct}" style="width:${g.pct}%"></div></div>${pos === 'inside' && txt ? `<span class="go-in">${txt}</span>` : ''}</div>
        ${pos === 'below' && txt ? `<div class="go-num go-below">${txt}</div>` : ''}${g.reached && o.reachedText ? `<div class="go-done">${esc(o.reachedText)}</div>` : ''}</div>`;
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
  // 📏 Focus: the badge and text grow (or shrink) together to fill most of the panel — short titles get big, long
  // descriptions get smaller and wrap. The font size / badge size settings are the starting point. o.autoFit: false = off.
  function fitFocus(ov, o) {
    const f = ov.querySelector('.focus'), pn = ov.querySelector('.panel');
    if (!f || !pn) return;
    if (o.autoFit === false) { f.classList.remove('fit'); f.style.removeProperty('--k'); return; }
    f.classList.add('fit');
    const fits = k => { f.style.setProperty('--k', k); return pn.scrollHeight <= pn.clientHeight + 1 && pn.scrollWidth <= pn.clientWidth + 1 && f.scrollWidth <= f.clientWidth + 1; };
    let lo = 0.3, hi = 5;
    if (!fits(lo)) { f.style.setProperty('--k', lo); return; }
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
    const fill = Math.max(.5, Math.min(1, (+o.fitFill || 92) / 100)); // a little room to breathe
    f.style.setProperty('--k', (lo * fill).toFixed(3));
  }
  let fitT = 0;
  const refit = () => { clearTimeout(fitT); fitT = setTimeout(() => { const ov = root.firstElementChild; if (ov && type === 'focus' && config) fitFocus(ov, config.overlays.focus || {}); }, 60); };
  addEventListener('resize', refit);
  if (document.fonts) { document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', refit); document.fonts.ready.then(refit); }
  function render() {
    if (type === 'map') return; // map-overlay.js draws /overlay/map
    if (type === 'alerts' || !config || !state) return;
    const o = config.overlays[type]; if (!o || !R[type]) { root.innerHTML = '<div style="color:#fff;padding:20px">Unknown overlay: ' + esc(type) + '</div>'; return; }
    let ov = root.firstElementChild;
    if (!ov) { ov = document.createElement('div'); ov.className = 'ov ov-' + type; root.appendChild(ov); }
    applyCommon(ov, o);
    const gid = state.game ? state.game.id : 0, gameChanged = lastGid !== undefined && gid !== lastGid; lastGid = gid;
    const ghost = gameChanged && window.SwitchFX ? makeGhost(ov) : null;
    const html = R[type](o);
    if (html !== lastHtml) {
      const oldFill = type === 'goal' && ov.querySelector('.go-fill'), oldW = oldFill ? oldFill.style.width : null;
      ov.innerHTML = html; lastHtml = html;
      const nf = type === 'goal' && ov.querySelector('.go-fill');
      if (nf && oldW && oldW !== nf.style.width) { const to = nf.style.width; nf.style.transition = 'none'; nf.style.width = oldW; void nf.offsetWidth; nf.style.transition = ''; nf.style.width = to; } // grow from where it was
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
    if (type === 'focus') fitFocus(ov, o);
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

  // ---------------------------------------------------------- achievement hunt: tick-off animation
  // huntJust: ticked recently (highlighted) · huntFake: pretend-ticked by the Preview button
  const huntJust = new Set(), huntFake = new Set();
  let prevHunt = null;
  const huntOpts = () => (config && config.overlays.hunt) || {};
  function huntTick(id) {
    const o = huntOpts();
    huntJust.add(id); lastHtml = ''; render();
    const row = root.querySelector(`.hu-item[data-id="${id}"]`);
    if (row && window.ListFX) {
      const target = row.querySelector('img') || row.querySelector('.hu-check') || row;
      ListFX.play(target, { unlockMotion: o.tickMotion || 'stamp', unlockEffect: o.tickEffect || 'sparkle', unlockText: o.tickText || '', unlockColor: o.doneColor || o.accent, unlockSound: o.tickSound, unlockVolume: o.tickVolume, accent: o.accent, font: o.font, scrollToNew: true });
    }
    const h = state.hunt || { items: [] }, all = h.items.length && h.items.every(a => a.earned || huntFake.has(a.id));
    if (all) setTimeout(() => { const b = root.querySelector('.hu-complete') || root.querySelector('.hu-head') || root.firstElementChild; if (b && window.ListFX && o.completeFx !== 'none') { ListFX.burstAt(b, o.completeFx || 'fireworks', { color1: o.doneColor || o.accent }, 1600); setTimeout(() => ListFX.burstAt(b, o.completeFx || 'fireworks', { color1: o.accent }, 1600), 500); }
      if (o.completeSound && window.RetroFX && RetroFX.playSynth) RetroFX.playSynth(o.completeSound, +o.tickVolume || .6); }, 900);
    setTimeout(() => { huntJust.delete(id); huntFake.delete(id); /* a preview unticks again */ lastHtml = ''; render(); }, Math.max(1, +o.highlightSec || 8) * 1000);
  }
  function trackHunt() {
    const h = state.hunt; if (!h) return;
    const now = new Set(h.items.filter(a => a.earned).map(a => a.id));
    if (type === 'hunt' && prevHunt && prevHunt.gameId === h.gameId) for (const id of now) if (!prevHunt.ids.has(id) && prevHunt.listed.has(id)) setTimeout(() => huntTick(id), 50);
    prevHunt = { gameId: h.gameId, ids: now, listed: new Set(h.items.map(a => a.id)) };
  }
  // ---------------------------------------------------------- session goal: celebration
  let goalPreview = null, goalT = null;
  function fxAt(x, y, size, kind, col) { // a burst of size px centred on (x, y)
    const d = document.createElement('div'); d.style.cssText = `position:fixed;left:${x - size / 2}px;top:${y - size / 3.2}px;width:${size}px;height:${size / 1.6}px;pointer-events:none`;
    document.body.appendChild(d); ListFX.burstAt(d, kind, { color1: col }, 1500); setTimeout(() => d.remove(), 200);
  }
  function goalCelebrate() {
    const o = (config && config.overlays.goal) || {}, ov = root.firstElementChild; if (!ov) return;
    ov.classList.remove('celebrate'); void ov.offsetWidth; ov.classList.add('celebrate');
    clearTimeout(goalT); goalT = setTimeout(() => { ov.classList.remove('celebrate'); if (goalPreview) { goalPreview = null; lastHtml = ''; render(); } }, Math.max(2, +o.celebrateSec || 8) * 1000);
    const bar = ov.querySelector('.go-bar'); if (!bar || !window.ListFX) return;
    const r = bar.getBoundingClientRect(), size = Math.max(120, Math.min(innerWidth, innerHeight) * .9), col = o.reachedColor || o.accent;
    const kinds = [o.celebrateFx, o.celebrateFx2].filter(k => k && k !== 'none');
    kinds.forEach((k, j) => [.2, .5, .8].forEach((f, i) => setTimeout(() => fxAt(r.left + r.width * f, r.top + r.height / 2, size, k, col), (i + j * 3) * 220)));
    if (o.celebrateSound && window.RetroFX && RetroFX.playSynth) RetroFX.playSynth(o.celebrateSound, +o.celebrateVolume || .7);
  }

  // ---------------------------------------------------------- live connection
  if (type === 'alerts') setupAlerts();
  const es = Live('/events?page=' + encodeURIComponent(type)); // one shared connection per page; the type tells the app which overlays are open (Pre-stream check)
  if (window.SceneVolume) SceneVolume.listen(es); // alert volume follows the OBS scene on air (Setup tab → OBS)
  es.addEventListener('config', e => {
    config = JSON.parse(e.data); lastHtml = '';
    if (stage) { const cv = config.alerts.canvas || {}; AlertEngine.setStageSize(cv.width, cv.height); AlertEngine.fitStage(stage, stage.parentNode); }
    render();
  });
  es.addEventListener('state', e => { const keep = state && state.goal; state = JSON.parse(e.data); if (!state.goal && keep) state.goal = keep; trackNewUnlocks(); trackHunt(); render(); });
  es.addEventListener('goal', e => { if (state) { state.goal = JSON.parse(e.data); if (type === 'goal') render(); } });
  es.addEventListener('goal-reached', e => { if (type !== 'goal' || !state) return; state.goal = JSON.parse(e.data); lastHtml = ''; render(); setTimeout(goalCelebrate, 1100); }); // after the bar has filled up
  es.addEventListener('goal-test', e => { if (type !== 'goal' || !state) return; const d = JSON.parse(e.data); goalPreview = Object.assign({}, d, { current: d.target, pct: 100, reached: true, label: d.label || 'Tonight’s goal', unit: d.unit || 'achievements', target: d.target || 10 }); lastHtml = ''; render(); setTimeout(goalCelebrate, 1100); });
  es.addEventListener('hunt-test', e => {
    if (type !== 'hunt' || !state || !state.hunt) return;
    const d = JSON.parse(e.data || '{}'), open = state.hunt.items.filter(a => !a.earned && !huntFake.has(a.id));
    const a = open.find(x => x.id === d.id) || open[0]; if (!a) return;
    huntFake.add(a.id); huntTick(a.id);
  });
  es.addEventListener('alerts', e => { if (queue && config) { const d = JSON.parse(e.data); queue.push(d.items, { styleId: d.styleId }); } });
  es.addEventListener('clear', () => { if (queue) queue.clear(); });
  // "Preview game switch" in the Overlays tab: replay a switch on the current content.
  es.addEventListener('switch-test', e => {
    if (!config || !state || type === 'alerts' || type === 'map') return;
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
