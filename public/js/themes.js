// Theme packs: each one restyles every alert type and the data overlays.
// All themes are original designs that evoke a retro genre or era; none use a real game's characters,
// logos, names, sprites or music.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./defaults.js'));
  else root.Themes = factory(root.Defaults);
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';
  const clone = o => JSON.parse(JSON.stringify(o));
  const deep = (...objs) => objs.reduce((acc, o) => D.merge(acc, clone(o || {})), {});

  // Shared text per alert type; a theme overrides the headings (copy) and anything else per kind.
  function styles(t) {
    const c = t.copy;
    const kinds = [
      ['big', 'Big unlock (25+ points)', { match: { kind: 'achievement', minPoints: 25 }, text: { heading: c.big }, badge: { size: ((t.base.badge && t.base.badge.size) || 96) + 20 }, effects: { confetti: true, shake: true } }],
      ['subset', 'Bonus set unlock', { match: { kind: 'achievement', set: 'subset' }, text: { heading: c.subset, footer: '{set} · {game}' } }],
      ['unlock', 'Unlock', { match: { kind: 'achievement' }, text: { heading: c.unlock } }],
      ['beaten', 'Game beaten', { match: { kind: 'beaten' }, text: { heading: c.beaten, title: '{game}', body: '{console}', footer: '{earned}/{total} achievements · {percent}%', pill: '' }, effects: { confetti: true } }],
      ['mastery', 'Mastery', { match: { kind: 'mastery', set: 'core' }, layout: 'stacked', position: { anchor: 'center', x: 0, y: 0, width: 700 },
        text: { heading: c.mastery, title: '{game}', body: '{console} · {total} achievements · {gamePoints} points', footer: '', pill: '' },
        badge: { size: 150 }, animation: { hold: 8000 }, effects: { confetti: true, confettiCount: 240, flash: true, pulse: true }, sound: { synth: t.masterySynth || (t.base.sound && t.base.sound.synth) } }],
      ['set-mastery', 'Bonus set mastered', { match: { kind: 'mastery', set: 'subset' }, layout: 'stacked', position: { anchor: 'center', x: 0, y: 0, width: 680 },
        text: { heading: c.setMastery, title: '{set}', body: '{game} · {total} achievements · {gamePoints} points', footer: '', pill: '' },
        badge: { size: 140 }, animation: { hold: 7000 }, effects: { confetti: true, confettiCount: 200, flash: true, pulse: true }, sound: { synth: t.masterySynth || (t.base.sound && t.base.sound.synth) } }],
      ['batch', 'Unlock streak', { match: { kind: 'batch' }, layout: t.batchLayout || 'banner', text: { heading: c.batch, title: '{count} achievements unlocked', body: '{game}', footer: '', pill: '+{totalPoints}' }, effects: { confetti: true } }]
    ];
    return kinds.map(([k, name, over]) => {
      const s = D.makeStyle(deep(t.base, over, (t.kinds || {})[k]));
      s.id = `${t.id}-${k}`; s.name = `${t.name} · ${name}`; s.theme = t.id;
      return s;
    });
  }

  const T = [];
  const add = t => T.push(t);

  add({
    id: 'overworld', era: '8-bit', name: 'Overworld 8-Bit', tagline: 'Sky-blue platformer days, brick blocks and chunky pixel text.',
    swatch: ['#5c94fc', '#c84c0c', '#fca044', '#fcfcfc', '#000000'],
    copy: { unlock: '1-UP! Achievement', big: '★ Power Up! ★', subset: 'Secret Area Found', beaten: 'Course Clear!', mastery: 'World Clear!', setMastery: 'Secret World Clear!', batch: 'Combo x{count}!' },
    base: {
      layout: 'pixel', position: { anchor: 'top-center', y: 40, width: 780 },
      colors: { bg: '#c84c0c', gradient: false, heading: '#fca044', title: '#fcfcfc', text: '#fcd8a8', pillBg: '#fca044', pill: '#000000', border: '#000000', borderWidth: 4, radius: 0, glowSize: 0, shadow: 'rgba(0,0,0,.45)' },
      fonts: { heading: 'Press Start 2P', title: 'Press Start 2P', body: 'Press Start 2P', headingSize: 13, titleSize: 20, bodySize: 12, letterSpacing: 1, textShadow: true },
      decor: { pattern: 'bricks', color: '#000000', opacity: 0.45, frame: 'none' },
      badge: { shape: 'square', ring: false, size: 88 },
      animation: { in: 'drop', inMs: 600, out: 'slide-up', outMs: 450, easing: 'steps(8)', hold: 5000 },
      effects: { shine: false, particleShape: 'pixels', confettiColors: '#fcfcfc,#fca044,#f8d878,#5c94fc,#c84c0c' },
      sound: { synth: 'chime', volume: 0.7 }
    },
    kinds: { big: { sound: { synth: 'powerup' } }, mastery: { colors: { bg: '#5c94fc' }, decor: { pattern: 'checker', color: '#ffffff', opacity: .12 } } },
    masterySynth: 'fanfare8',
    overlay: { font: 'Press Start 2P', fontSize: 14, color: '#fcfcfc', accent: '#fca044', panelColor: 'rgba(200,76,12,0.92)', radius: 0, decor: 'bricks', decorColor: '#000000', decorOpacity: 0.35, frame: 'pixel', barColor: '#fca044' }
  });

  add({
    id: 'robo', era: '8-bit', name: 'Robo Runner', tagline: 'Bright blue NES action: cyan grids, teleport-in drops and power-up arpeggios.',
    swatch: ['#0058f8', '#3cbcfc', '#f8d800', '#fcfcfc', '#002878'],
    copy: { unlock: 'Power Chip Installed', big: 'Boss Defeated!', subset: 'Bonus Chip Found', beaten: 'Final Stage Clear', mastery: 'All Stages Clear!', setMastery: 'Bonus Stages Clear!', batch: 'Chain x{count}!' },
    base: {
      layout: 'card', position: { anchor: 'top-left', x: 30, y: 30, width: 700 },
      colors: { bg: '#0058f8', bg2: '#002878', gradient: true, angle: 160, heading: '#f8d800', title: '#fcfcfc', text: '#bcecfc', pillBg: '#3cbcfc', pill: '#002878', border: '#3cbcfc', borderWidth: 3, radius: 0, glow: 'rgba(60,188,252,.45)', glowSize: 22 },
      fonts: { heading: 'Press Start 2P', title: 'Silkscreen', body: 'Pixelify Sans', headingSize: 12, titleSize: 30, bodySize: 20, letterSpacing: 1 },
      decor: { pattern: 'grid', color: 'rgba(60,188,252,.5)', opacity: 0.35, frame: 'pixel' },
      badge: { shape: 'square', ring: true, size: 92 },
      animation: { in: 'drop', inMs: 380, out: 'slide-up', outMs: 300, easing: 'steps(5)', hold: 4500 },
      effects: { shine: true, particleShape: 'pixels', confettiColors: '#3cbcfc,#fcfcfc,#f8d800,#0058f8' },
      sound: { synth: 'powerup', volume: 0.7 }
    },
    masterySynth: 'fanfare8',
    overlay: { font: 'Silkscreen', fontSize: 20, color: '#fcfcfc', accent: '#f8d800', panelColor: 'rgba(0,40,120,0.9)', radius: 0, decor: 'grid', decorColor: '#3cbcfc', decorOpacity: 0.15, frame: 'pixel', barColor: '#3cbcfc' }
  });

  add({
    id: 'derelict', era: '16-bit', name: 'Derelict Station', tagline: 'Lonely sci-fi exploration: teal HUD glow, scanlines and an ominous hum.',
    swatch: ['#020c10', '#0a1f24', '#3ee6c0', '#d8306c', '#e8fff9'],
    copy: { unlock: 'Data Recovered', big: 'Major Upgrade Acquired', subset: 'Hidden Cache Located', beaten: 'Escape Successful', mastery: 'Expedition Complete', setMastery: 'Hidden Sector Charted', batch: '{count} Upgrades Logged' },
    base: {
      layout: 'card', position: { anchor: 'bottom-left', x: 40, y: -40, width: 720 },
      colors: { bg: '#020c10', bg2: '#0a1f24', gradient: true, angle: 90, heading: '#3ee6c0', title: '#e8fff9', text: '#8fbab0', pillBg: '#d8306c', pill: '#ffffff', border: '#3ee6c0', borderWidth: 2, radius: 0, glow: 'rgba(62,230,192,.35)', glowSize: 20 },
      fonts: { heading: 'Orbitron', title: 'Exo 2', body: 'Exo 2', headingSize: 13, titleSize: 28, bodySize: 17, letterSpacing: 5 },
      decor: { pattern: 'scanlines', color: '#000000', opacity: 0.5, frame: 'notched' },
      badge: { shape: 'square', ring: true, size: 90, filter: 'none' },
      animation: { in: 'blur', inMs: 800, out: 'fade', outMs: 600, easing: 'ease-out', hold: 5500 },
      effects: { shine: false, particleShape: 'sparks', confettiColors: '#3ee6c0,#e8fff9,#d8306c' },
      sound: { synth: 'ambient', volume: 0.8 }
    },
    kinds: { big: { effects: { shake: false, flash: true } } },
    overlay: { font: 'Exo 2', fontSize: 20, color: '#e8fff9', accent: '#3ee6c0', panelColor: 'rgba(2,12,16,0.9)', radius: 0, decor: 'scanlines', decorColor: '#000000', decorOpacity: 0.4, frame: 'notched', barColor: '#3ee6c0' }
  });

  add({
    id: 'brawler', era: '16-bit', name: 'After Hours Brawler', tagline: 'Neon streets after midnight: magenta signs, comic-book hits and combo counters.',
    swatch: ['#1a0526', '#3d0a2e', '#ff2f6d', '#ff8a00', '#ffffff'],
    copy: { unlock: 'Nice Hit!', big: 'Knockout!', subset: 'Secret Round', beaten: 'Final Round Cleared', mastery: 'City Saved!', setMastery: 'Secret Rounds Cleared!', batch: '{count}-Hit Combo!' },
    base: {
      layout: 'banner', position: { anchor: 'bottom-center', y: -70, width: 900 },
      colors: { bg: '#1a0526', bg2: '#3d0a2e', gradient: true, angle: 110, heading: '#ff8a00', title: '#ffffff', text: '#ffb0e0', pillBg: '#ff2f6d', pill: '#ffffff', border: '#ff2f6d', borderWidth: 3, radius: 0, glow: 'rgba(255,47,109,.55)', glowSize: 34 },
      fonts: { heading: 'Bangers', title: 'Russo One', body: 'Rubik', headingSize: 30, titleSize: 30, bodySize: 17, letterSpacing: 2, uppercaseHeading: true },
      decor: { pattern: 'stripes', color: 'rgba(255,47,109,.25)', opacity: 0.5, frame: 'notched' },
      badge: { shape: 'square', ring: false, size: 84 },
      animation: { in: 'slide-right', inMs: 260, out: 'slide-left', outMs: 260, easing: 'cubic-bezier(.1,.9,.2,1)', hold: 4500 },
      effects: { shine: true, shake: true, particleShape: 'sparks', confettiColors: '#ff8a00,#ff2f6d,#ffffff' },
      sound: { synth: 'impact', volume: 0.75 }
    },
    kinds: { big: { decor: { pattern: 'rays', color: 'rgba(255,138,0,.35)' }, effects: { flash: true } } },
    masterySynth: 'impact',
    overlay: { font: 'Russo One', fontSize: 20, color: '#ffffff', accent: '#ff8a00', panelColor: 'rgba(26,5,38,0.9)', radius: 0, decor: 'stripes', decorColor: '#ff2f6d', decorOpacity: 0.12, frame: 'notched', barColor: '#ff2f6d' }
  });

  add({
    id: 'velvet', era: '3D & Y2K', name: 'Midnight Velvet', tagline: 'Stylish late-night RPG menus: slanted panels, deep blue and a smooth chord.',
    swatch: ['#0b1a3a', '#122a5c', '#22d3ff', '#ffffff', '#000000'],
    copy: { unlock: 'New Skill Unlocked', big: 'Critical!', subset: 'Side Story Progress', beaten: 'The Curtain Falls', mastery: 'Perfect Calendar', setMastery: 'Side Story Complete', batch: 'Chain x{count}' },
    base: {
      layout: 'card', position: { anchor: 'bottom-right', x: -40, y: -60, width: 760 },
      colors: { bg: '#0b1a3a', bg2: '#122a5c', gradient: true, angle: 100, heading: '#22d3ff', title: '#ffffff', text: '#9fc6ff', pillBg: '#ffffff', pill: '#0b1a3a', border: '#ffffff', borderWidth: 0, radius: 0, glowSize: 0 },
      fonts: { heading: 'Anton', title: 'Anton', body: 'Montserrat', headingSize: 18, titleSize: 36, bodySize: 16, letterSpacing: 3, weight: 400 },
      decor: { pattern: 'stripes', color: 'rgba(255,255,255,.06)', opacity: 1, animate: false },
      badge: { shape: 'square', ring: false, size: 92 },
      animation: { in: 'slide-left', inMs: 320, out: 'slide-right', outMs: 280, easing: 'cubic-bezier(.2,.9,.1,1)', hold: 5000 },
      effects: { shine: true, particleShape: 'stars', confettiColors: '#22d3ff,#ffffff' },
      sound: { synth: 'smooth', volume: 0.7 },
      customCss: '.ce-alert{clip-path:polygon(5% 0,100% 0,95% 100%,0 100%);padding-left:56px;padding-right:56px}.ce-title,.ce-heading{font-style:italic}.ce-badge img{transform:rotate(-6deg)}'
    },
    kinds: { mastery: { customCss: '.ce-alert{clip-path:polygon(4% 0,100% 0,96% 100%,0 100%)}.ce-title,.ce-heading{font-style:italic}' }, 'set-mastery': { customCss: '.ce-alert{clip-path:polygon(4% 0,100% 0,96% 100%,0 100%)}.ce-title,.ce-heading{font-style:italic}' } },
    overlay: { font: 'Montserrat', fontSize: 20, color: '#ffffff', accent: '#22d3ff', panelColor: 'rgba(11,26,58,0.92)', radius: 0, decor: 'stripes', decorColor: '#ffffff', decorOpacity: 0.05, frame: 'none', barColor: '#22d3ff' }
  });

  add({
    id: 'covert', era: '3D & Y2K', name: 'Covert Comms', tagline: 'Stealth-mission terminal: green phosphor CRT, typed-out reports and radio beeps.',
    swatch: ['#020a04', '#04160a', '#4dff88', '#b8ffcf', '#1d5c33'],
    copy: { unlock: '▶ Mission Log Updated', big: '▶ Priority Objective Complete', subset: '▶ Side Op Cleared', beaten: '▶ Extraction Successful', mastery: '▶ Operation Complete', setMastery: '▶ All Side Ops Cleared', batch: '▶ {count} Objectives Cleared' },
    base: {
      layout: 'card', position: { anchor: 'top-right', x: -40, y: 40, width: 720 },
      colors: { bg: '#020a04', bg2: '#04160a', gradient: true, angle: 180, heading: '#4dff88', title: '#b8ffcf', text: '#5fd68a', pillBg: '#4dff88', pill: '#021006', border: '#4dff88', borderWidth: 1, radius: 2, glow: 'rgba(77,255,136,.3)', glowSize: 16 },
      fonts: { heading: 'VT323', title: 'VT323', body: 'VT323', headingSize: 22, titleSize: 36, bodySize: 24, letterSpacing: 2 },
      decor: { pattern: 'crt', color: '#000000', opacity: 0.9, frame: 'none' },
      badge: { shape: 'square', ring: false, size: 88, filter: 'pocket' },
      text: { footer: 'OP: {game}' },
      animation: { in: 'zoom', inMs: 220, out: 'fade', outMs: 300, easing: 'steps(4)', hold: 6000 },
      effects: { shine: false, typewriter: true, particleShape: 'pixels', confettiColors: '#4dff88,#b8ffcf' },
      sound: { synth: 'radio', volume: 0.6 },
      customCss: '.ce-title,.ce-heading{text-shadow:0 0 8px rgba(77,255,136,.7)}'
    },
    kinds: { big: { effects: { shake: false } } },
    overlay: { font: 'VT323', fontSize: 26, color: '#b8ffcf', accent: '#4dff88', panelColor: 'rgba(2,10,4,0.92)', radius: 2, decor: 'crt', decorColor: '#000000', decorOpacity: 0.6, frame: 'none', barColor: '#4dff88' }
  });

  add({
    id: 'leaf', era: 'Moods', name: 'Chill Leaf', tagline: 'Laid-back green haze: leaf pattern, drifting smoke and a mellow dub chime.',
    swatch: ['#0d2410', '#1f4a1a', '#9dff5c', '#f2ffe6', '#c9b458'],
    copy: { unlock: 'Achievement Lit', big: 'Highly Achieved', subset: 'Bonus Stash Found', beaten: 'Game Beaten (Eventually)', mastery: 'Fully Baked', setMastery: 'Bonus Stash Complete', batch: '{count} Unlocks — Blazing!' },
    base: {
      layout: 'card', position: { anchor: 'bottom-center', y: -70, width: 700 },
      colors: { bg: '#0d2410', bg2: '#1f4a1a', gradient: true, angle: 135, heading: '#9dff5c', title: '#f2ffe6', text: '#b8d9a5', pillBg: '#9dff5c', pill: '#0d2410', border: '#9dff5c', borderWidth: 2, radius: 24, glow: 'rgba(157,255,92,.35)', glowSize: 30 },
      fonts: { heading: 'Righteous', title: 'Fredoka', body: 'Nunito', headingSize: 16, titleSize: 30, bodySize: 18, letterSpacing: 2 },
      decor: { pattern: 'leaves', color: '#9dff5c', opacity: 0.12, frame: 'none' },
      badge: { shape: 'circle', ring: true, size: 96 },
      animation: { in: 'blur', inMs: 1200, out: 'blur', outMs: 1000, easing: 'ease-out', hold: 6000 },
      effects: { shine: false, confetti: true, confettiCount: 60, particleShape: 'smoke', confettiColors: 'rgba(220,255,220,.35),rgba(200,230,200,.3),rgba(157,255,92,.2)' },
      sound: { synth: 'dub', volume: 0.75 }
    },
    kinds: { big: { effects: { shake: false, confettiCount: 90 } } },
    overlay: { font: 'Fredoka', fontSize: 22, color: '#f2ffe6', accent: '#9dff5c', panelColor: 'rgba(13,36,16,0.88)', radius: 20, decor: 'leaves', decorColor: '#9dff5c', decorOpacity: 0.08, frame: 'none', barColor: '#9dff5c' }
  });

  add({
    id: 'pocket', era: 'Handheld', name: 'Pocket Monochrome', tagline: 'Four shades of green on a handheld LCD, with blippy beeps.',
    swatch: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'],
    copy: { unlock: 'New Achievement!', big: 'Rare Find!', subset: 'Bonus Badge!', beaten: 'Game Complete!', mastery: 'Mastered!', setMastery: 'Bonus Set Mastered!', batch: '{count} Badges!' },
    base: {
      layout: 'card', position: { anchor: 'bottom-center', y: -60, width: 640 },
      colors: { bg: '#9bbc0f', gradient: false, heading: '#306230', title: '#0f380f', text: '#306230', pillBg: '#0f380f', pill: '#9bbc0f', border: '#0f380f', borderWidth: 4, radius: 4, glowSize: 0, shadow: 'rgba(15,56,15,.5)' },
      fonts: { heading: 'Silkscreen', title: 'Pixelify Sans', body: 'VT323', headingSize: 14, titleSize: 28, bodySize: 22, letterSpacing: 1, textShadow: false },
      decor: { pattern: 'lcd', color: 'rgba(139,172,15,.9)', opacity: 0.5, frame: 'pixel' },
      badge: { shape: 'square', ring: false, size: 84, filter: 'pocket' },
      animation: { in: 'slide-up', inMs: 400, out: 'slide-up', outMs: 350, easing: 'steps(5)' },
      effects: { shine: false, particleShape: 'pixels', confettiColors: '#0f380f,#306230,#8bac0f' },
      sound: { synth: 'blip', volume: 0.7 }
    },
    overlay: { font: 'VT323', fontSize: 26, color: '#0f380f', accent: '#306230', panelColor: '#9bbc0f', radius: 4, decor: 'lcd', decorColor: '#8bac0f', decorOpacity: 0.5, frame: 'pixel', barColor: '#306230' }
  });

  add({
    id: 'rpg', era: '16-bit', name: 'Party Quest RPG', tagline: 'Classic blue menu windows, text that types itself out and an item jingle.',
    swatch: ['#1a2a8c', '#0a1450', '#ffffff', '#d8d8ff'],
    copy: { unlock: 'Obtained:', big: 'Legendary Item Obtained:', subset: 'Side Quest Reward:', beaten: 'Story Complete', mastery: 'Quest Complete!', setMastery: 'Side Quests Complete!', batch: 'The party earned {count} achievements!' },
    base: {
      layout: 'card', position: { anchor: 'bottom-center', y: -50, width: 920 },
      colors: { bg: '#1a2a8c', bg2: '#0a1450', gradient: true, angle: 180, heading: '#ffffff', title: '#ffffff', text: '#d8d8ff', pillBg: '#ffffff', pill: '#1a2a8c', border: '#ffffff', borderWidth: 3, radius: 10, glowSize: 0 },
      fonts: { heading: 'DotGothic16', title: 'DotGothic16', body: 'DotGothic16', headingSize: 18, titleSize: 30, bodySize: 20, letterSpacing: 1, uppercaseHeading: false, weight: 400 },
      decor: { pattern: 'none', frame: 'rpg' },
      text: { footer: '+{points} EXP · {game}', pill: '' },
      badge: { shape: 'square', ring: false, size: 84 },
      animation: { in: 'fade', inMs: 200, out: 'fade', outMs: 250, easing: 'linear', hold: 5500 },
      effects: { shine: false, typewriter: true, particleShape: 'stars', confettiColors: '#ffffff,#d8d8ff,#ffe066' },
      sound: { synth: 'jingle', volume: 0.7 }
    },
    kinds: { big: { effects: { shake: false } } },
    masterySynth: 'fanfare',
    overlay: { font: 'DotGothic16', fontSize: 22, color: '#ffffff', accent: '#ffe066', panelColor: '#1a2a8c', radius: 10, decor: 'none', frame: 'rpg', borderColor: '#ffffff', barColor: '#ffe066' }
  });

  add({
    id: 'starfighter', era: 'Arcade', name: 'Starfighter Arcade', tagline: 'Scrolling starfield, neon cyan and magenta, laser zaps.',
    swatch: ['#05010f', '#140033', '#00f0ff', '#ff2bd6', '#ffffff'],
    copy: { unlock: 'Bonus Acquired', big: 'Mothership Down!', subset: 'Hidden Bonus Stage', beaten: 'Galaxy Secured', mastery: 'Perfect Mission', setMastery: 'Bonus Galaxy Clear', batch: '{count}x Chain Bonus' },
    base: {
      layout: 'banner', position: { anchor: 'top-center', y: 50, width: 860 },
      colors: { bg: '#05010f', bg2: '#140033', gradient: true, angle: 90, heading: '#00f0ff', title: '#ffffff', text: '#b3a6ff', pillBg: '#ff2bd6', pill: '#ffffff', border: '#00f0ff', borderWidth: 2, radius: 0, glow: 'rgba(0,240,255,.5)', glowSize: 30 },
      fonts: { heading: 'Orbitron', title: 'Audiowide', body: 'Exo 2', headingSize: 14, titleSize: 28, bodySize: 17, letterSpacing: 4 },
      decor: { pattern: 'stars', color: '#ffffff', opacity: 0.8, frame: 'notched' },
      animation: { in: 'slide-right', inMs: 420, out: 'slide-left', outMs: 380, easing: 'cubic-bezier(.2,.8,.2,1)' },
      effects: { shine: true, particleShape: 'sparks', confettiColors: '#00f0ff,#ff2bd6,#ffffff' },
      sound: { synth: 'laser', volume: 0.65 }
    },
    overlay: { font: 'Audiowide', fontSize: 20, color: '#ffffff', accent: '#00f0ff', panelColor: 'rgba(5,1,15,0.9)', radius: 0, decor: 'stars', decorColor: '#ffffff', decorOpacity: 0.6, frame: 'notched', barColor: '#ff2bd6' }
  });

  add({
    id: 'gothic', era: '16-bit', name: 'Gothic Castle', tagline: 'Candlelit halls, blackletter titles, rising embers and a pipe organ.',
    swatch: ['#1a0508', '#3a0a12', '#d4af37', '#f3e6c8', '#ff6a00'],
    copy: { unlock: 'A Relic Is Yours', big: 'A Great Evil Falls', subset: 'Forbidden Relic', beaten: 'The Night Is Over', mastery: 'Castle Conquered', setMastery: 'Hidden Halls Conquered', batch: '{count} Relics Claimed' },
    base: {
      layout: 'stacked', position: { anchor: 'top-center', y: 40, width: 640 },
      colors: { bg: '#1a0508', bg2: '#3a0a12', gradient: true, angle: 180, heading: '#d4af37', title: '#f3e6c8', text: '#c9a98a', pillBg: '#d4af37', pill: '#1a0508', border: '#d4af37', borderWidth: 2, radius: 2, glow: 'rgba(200,30,30,.45)', glowSize: 36 },
      fonts: { heading: 'Cinzel', title: 'UnifrakturMaguntia', body: 'Cinzel', headingSize: 15, titleSize: 40, bodySize: 16, letterSpacing: 4, weight: 400 },
      decor: { pattern: 'stone', color: '#000000', opacity: 0.4, frame: 'double' },
      badge: { shape: 'rounded', ring: true, size: 100, filter: 'sepia' },
      animation: { in: 'blur', inMs: 900, out: 'fade', outMs: 800, easing: 'ease-out', hold: 6000 },
      effects: { shine: false, pulse: true, confetti: true, confettiCount: 70, particleShape: 'embers', confettiColors: '#ff6a00,#ffb347,#d4af37' },
      sound: { synth: 'organ', volume: 0.7 }
    },
    kinds: { big: { effects: { shake: false, confettiCount: 120 } } },
    overlay: { font: 'Cinzel', fontSize: 20, color: '#f3e6c8', accent: '#d4af37', panelColor: 'rgba(26,5,8,0.9)', radius: 2, decor: 'stone', decorColor: '#000000', decorOpacity: 0.35, frame: 'double', borderColor: '#d4af37', barColor: '#d4af37' }
  });

  add({
    id: 'vector', era: 'Arcade', name: 'Vector Arcade', tagline: 'Glowing white lines on pure black, like an old vector monitor.',
    swatch: ['#000000', '#ffffff', '#7dff7d', '#bfffbf'],
    copy: { unlock: 'Bonus', big: 'High Score!', subset: 'Hidden Wave', beaten: 'Final Wave Cleared', mastery: 'Game Over? Never.', setMastery: 'Hidden Waves Cleared', batch: 'Wave Bonus x{count}' },
    base: {
      layout: 'card', position: { anchor: 'top-left', x: 40, y: 40, width: 680 },
      colors: { bg: 'rgba(0,0,0,0.88)', gradient: false, heading: '#7dff7d', title: '#ffffff', text: '#bfffbf', pillBg: 'transparent', pill: '#7dff7d', border: '#ffffff', borderWidth: 2, radius: 0, glow: 'rgba(255,255,255,.6)', glowSize: 16 },
      fonts: { heading: 'Monoton', title: 'Audiowide', body: 'Audiowide', headingSize: 24, titleSize: 28, bodySize: 15, letterSpacing: 3, weight: 400 },
      decor: { pattern: 'grid', color: 'rgba(255,255,255,.08)', opacity: 1, frame: 'neon' },
      badge: { shape: 'square', ring: false, size: 84, filter: 'vector' },
      animation: { in: 'flip', inMs: 500, out: 'zoom', outMs: 350, easing: 'steps(10)' },
      effects: { shine: false, particleShape: 'stars', confettiColors: '#ffffff,#7dff7d' },
      sound: { synth: 'zap', volume: 0.6 },
      customCss: '.ce-title,.ce-heading,.ce-body{text-shadow:0 0 6px currentColor,0 0 14px currentColor}.ce-pill{border:2px solid currentColor}'
    },
    overlay: { font: 'Audiowide', fontSize: 18, color: '#ffffff', accent: '#7dff7d', panelColor: 'rgba(0,0,0,0.9)', radius: 0, decor: 'grid', decorColor: '#ffffff', decorOpacity: 0.06, frame: 'neon', borderColor: '#ffffff', barColor: '#7dff7d' }
  });

  add({
    id: 'speed', era: '16-bit', name: 'Speed Zone 16-Bit', tagline: 'Blue, yellow and red, racing stripes and a bright ringing chime.',
    swatch: ['#1036c8', '#0a1e78', '#ffe000', '#e01010', '#ffffff'],
    copy: { unlock: 'Speed Bonus!', big: 'Super Speed!', subset: 'Secret Zone!', beaten: 'Zone Cleared!', mastery: 'All Zones Mastered!', setMastery: 'Secret Zones Mastered!', batch: '{count} Bonus Rings!' },
    base: {
      layout: 'banner', position: { anchor: 'bottom-left', x: 30, y: -50, width: 860 },
      colors: { bg: '#1036c8', bg2: '#0a1e78', gradient: true, angle: 120, heading: '#ffe000', title: '#ffffff', text: '#cfe0ff', pillBg: '#e01010', pill: '#ffffff', border: '#ffe000', borderWidth: 4, radius: 18, glow: 'rgba(255,224,0,.35)', glowSize: 20 },
      fonts: { heading: 'Bungee', title: 'Russo One', body: 'Exo 2', headingSize: 16, titleSize: 30, bodySize: 17, letterSpacing: 2 },
      decor: { pattern: 'stripes', color: 'rgba(255,224,0,.16)', opacity: 1, frame: 'none' },
      animation: { in: 'slide-right', inMs: 280, out: 'slide-right', outMs: 240, easing: 'cubic-bezier(.1,.9,.2,1)', hold: 4500 },
      effects: { shine: true, particleShape: 'stars', confettiColors: '#ffe000,#ffffff' },
      sound: { synth: 'speed', volume: 0.65 },
      customCss: '.ce-title{font-style:italic}'
    },
    overlay: { font: 'Russo One', fontSize: 20, color: '#ffffff', accent: '#ffe000', panelColor: 'rgba(16,54,200,0.9)', radius: 18, decor: 'stripes', decorColor: '#ffe000', decorOpacity: 0.1, frame: 'none', barColor: '#ffe000' }
  });

  add({
    id: 'blocks', era: 'Arcade', name: 'Block Stack', tagline: 'Falling bevelled blocks, chunky pixel type and a line-clear jingle.',
    swatch: ['#0b0b1a', '#00d8ff', '#ffd000', '#b14cff', '#2bd94a'],
    copy: { unlock: 'Stacked It!', big: 'Four Lines!', subset: 'Bonus Level!', beaten: 'Top Out Avoided', mastery: 'Max Level!', setMastery: 'Bonus Levels Maxed!', batch: 'Combo x{count}!' },
    base: {
      layout: 'card', position: { anchor: 'middle-right', x: -40, y: 0, width: 600 },
      colors: { bg: '#0b0b1a', gradient: false, heading: '#ffd000', title: '#ffffff', text: '#9aa0c8', pillBg: '#00d8ff', pill: '#0b0b1a', border: '#5a5a8a', borderWidth: 3, radius: 0, glowSize: 0 },
      fonts: { heading: 'Silkscreen', title: 'Jersey 10', body: 'Tiny5', headingSize: 16, titleSize: 40, bodySize: 18, letterSpacing: 2, weight: 400 },
      decor: { pattern: 'blocks', color: '#ffffff', opacity: 0.22, frame: 'pixel' },
      badge: { shape: 'square', ring: false, size: 88 },
      animation: { in: 'drop', inMs: 500, out: 'slide-down', outMs: 400, easing: 'steps(10)' },
      effects: { shine: false, particleShape: 'pixels', confettiColors: '#00d8ff,#ffd000,#b14cff,#2bd94a,#ff3b3b,#2f6bff,#ff8a00' },
      sound: { synth: 'clear', volume: 0.65 }
    },
    overlay: { font: 'Jersey 10', fontSize: 28, color: '#ffffff', accent: '#ffd000', panelColor: 'rgba(11,11,26,0.92)', radius: 0, decor: 'blocks', decorColor: '#ffffff', decorOpacity: 0.1, frame: 'pixel', barColor: '#00d8ff' }
  });

  add({
    id: 'outrun', era: 'Moods', name: 'Neon Sunset Racer', tagline: 'Synthwave sunsets with a scrolling horizon grid and a warm analog chord.',
    swatch: ['#120024', '#5a0f5c', '#ff71ce', '#01cdfe', '#fffb96'],
    copy: { unlock: 'New Record', big: 'Turbo Boost!', subset: 'Secret Route', beaten: 'Finish Line', mastery: 'Championship Won', setMastery: 'Secret Routes Complete', batch: '{count} Laps of Glory' },
    base: {
      layout: 'stacked', position: { anchor: 'top-center', y: 40, width: 640 },
      colors: { bg: '#120024', bg2: '#5a0f5c', gradient: true, angle: 180, heading: '#ff71ce', title: '#fffb96', text: '#c6a6ff', pillBg: '#01cdfe', pill: '#120024', border: '#ff71ce', borderWidth: 2, radius: 6, glow: 'rgba(255,113,206,.55)', glowSize: 36 },
      fonts: { heading: 'Monoton', title: 'Audiowide', body: 'Exo 2', headingSize: 24, titleSize: 30, bodySize: 16, letterSpacing: 3, weight: 400 },
      decor: { pattern: 'horizon', color: '#ff71ce', opacity: 0.55, frame: 'neon' },
      animation: { in: 'slide-up', inMs: 700, out: 'fade', outMs: 600, easing: 'cubic-bezier(.2,.8,.2,1)', hold: 5500 },
      effects: { shine: true, particleShape: 'stars', confettiColors: '#ff71ce,#01cdfe,#fffb96' },
      sound: { synth: 'synthwave', volume: 0.7 },
      customCss: '.ce-title{text-shadow:0 0 12px rgba(255,251,150,.6)}'
    },
    masterySynth: 'gridrise',
    overlay: { font: 'Audiowide', fontSize: 20, color: '#fffb96', accent: '#ff71ce', panelColor: 'rgba(18,0,36,0.88)', radius: 6, decor: 'grid', decorColor: '#ff71ce', decorOpacity: 0.1, frame: 'neon', borderColor: '#ff71ce', barColor: '#01cdfe' }
  });


  add({
    id: 'cyberpunk', era: 'Moods', name: 'Cyberpunk Netrunner', tagline: 'Rain-slick megacity HUD: acid yellow and electric cyan, circuit traces, glitch-in text and a data-burst sting.',
    swatch: ['#07070d', '#16091d', '#fcee0a', '#00f0ff', '#ff003c'],
    copy: { unlock: '// Data shard acquired', big: '>> System breach <<', subset: 'Hidden subroutine', beaten: 'Job complete', mastery: 'Full system override', setMastery: 'Subroutines cracked', batch: '{count} nodes hacked' },
    base: {
      layout: 'banner', position: { anchor: 'top-center', y: 40, width: 680 },
      colors: { bg: '#07070d', bg2: '#16091d', gradient: true, angle: 135, heading: '#fcee0a', title: '#00f0ff', text: '#d6d9ff', pillBg: '#fcee0a', pill: '#07070d', border: '#00f0ff', borderWidth: 2, radius: 0, glow: 'rgba(0,240,255,.45)', glowSize: 30 },
      fonts: { heading: 'Share Tech Mono', title: 'Chakra Petch', body: 'Chakra Petch', headingSize: 18, titleSize: 30, bodySize: 16, letterSpacing: 2, weight: 700 },
      decor: { pattern: 'circuit', color: '#00f0ff', opacity: 0.16, frame: 'notched' },
      animation: { in: 'glitch', inMs: 650, out: 'glitch', outMs: 450, easing: 'linear', hold: 5500 },
      effects: { shine: true, particleShape: 'pixels', confettiColors: '#fcee0a,#00f0ff,#ff003c' },
      sound: { synth: 'netrunner', volume: 0.7 },
      customCss: '.ce-heading{text-transform:uppercase;text-shadow:2px 0 #ff003c,-2px 0 #00f0ff}.ce-title{text-shadow:0 0 10px rgba(0,240,255,.55)}.ce-alert::after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:linear-gradient(90deg,#fcee0a 0 30%,#ff003c 30% 34%,transparent 34%)}'
    },
    kinds: { big: { colors: { border: '#ff003c', glow: 'rgba(255,0,60,.55)' }, effects: { shake: true, flash: true } }, mastery: { colors: { border: '#fcee0a', glow: 'rgba(252,238,10,.5)', glowSize: 46 } } },
    masterySynth: 'neuralsync',
    overlay: { font: 'Chakra Petch', fontSize: 19, color: '#d6d9ff', accent: '#fcee0a', panelColor: 'rgba(7,7,13,0.9)', radius: 0, decor: 'circuit', decorColor: '#00f0ff', decorOpacity: 0.12, frame: 'notched', borderColor: '#00f0ff', barColor: '#fcee0a' }
  });

  // ---------------------------------------------------------------- research batch (v1.3): more eras and genres
  add({
    id: 'woodgrain', era: '8-bit', name: 'Woodgrain Console', tagline: 'Late-70s home console: chunky blocks, horizontal colour bands and a bloopy square-wave tune.',
    swatch: ['#000000', '#c84c0c', '#d88c18', '#3c9c3c', '#5c3820'],
    copy: { unlock: 'Game Select!', big: 'High Score!', subset: 'Difficulty B', beaten: 'Game Over — You Win', mastery: 'Every Variation Cleared', setMastery: 'Bonus Cartridge Cleared', batch: '{count} Points Bonus' },
    base: {
      layout: 'card', position: { anchor: 'top-center', y: 40, width: 760 },
      colors: { bg: '#000000', gradient: false, heading: '#d88c18', title: '#ffffff', text: '#bcbc3c', pillBg: '#c84c0c', pill: '#000000', border: '#5c3820', borderWidth: 8, radius: 4, glowSize: 0 },
      fonts: { heading: 'Silkscreen', title: 'Silkscreen', body: 'Tiny5', headingSize: 16, titleSize: 34, bodySize: 20, letterSpacing: 3, weight: 400 },
      decor: { pattern: 'bands', color: '#ffffff', opacity: 0.18, frame: 'pixel' },
      badge: { shape: 'square', ring: false, size: 88 },
      animation: { in: 'slide-down', inMs: 400, out: 'slide-up', outMs: 300, easing: 'steps(4)' },
      effects: { shine: false, particleShape: 'pixels', confettiColors: '#c84c0c,#d88c18,#bcbc3c,#3c9c3c,#1c78b4' },
      sound: { synth: 'woodgrain', volume: 0.7 },
      customCss: '.ce-alert{border-image:repeating-linear-gradient(90deg,#5c3820 0 10px,#7a4a28 10px 14px,#4a2c18 14px 22px) 8}'
    },
    overlay: { font: 'Silkscreen', fontSize: 18, color: '#ffffff', accent: '#d88c18', panelColor: 'rgba(0,0,0,0.92)', radius: 4, decor: 'bands', decorColor: '#ffffff', decorOpacity: 0.08, frame: 'pixel', barColor: '#c84c0c' }
  });

  add({
    id: 'raster', era: 'Computers', name: 'Raster Bars', tagline: 'Blue-screen home computer: scrolling raster bars, a READY prompt and fast arpeggio chiptunes.',
    swatch: ['#40318d', '#7869c4', '#a59ce6', '#d84c3c', '#4cc84c'],
    copy: { unlock: 'READY. LOADED:', big: 'LOAD "BIG UNLOCK",8,1', subset: 'BONUS DISK INSERTED', beaten: 'THE END — PRESS PLAY ON TAPE', mastery: 'ALL LEVELS COMPLETE', setMastery: 'BONUS DISK COMPLETE', batch: '{count} FILES LOADED' },
    base: {
      layout: 'card', position: { anchor: 'bottom-center', y: -60, width: 760 },
      colors: { bg: '#40318d', gradient: false, heading: '#a59ce6', title: '#ffffff', text: '#a59ce6', pillBg: '#a59ce6', pill: '#40318d', border: '#7869c4', borderWidth: 14, radius: 0, glowSize: 0 },
      fonts: { heading: 'VT323', title: 'VT323', body: 'VT323', headingSize: 24, titleSize: 40, bodySize: 24, letterSpacing: 1, uppercaseHeading: true, weight: 400 },
      decor: { pattern: 'raster', color: '#ffffff', opacity: 0.22, frame: 'none' },
      text: { footer: '{game}' },
      badge: { shape: 'square', ring: false, size: 92 },
      animation: { in: 'slide-up', inMs: 450, out: 'slide-down', outMs: 350, easing: 'steps(6)' },
      effects: { shine: false, typewriter: true, particleShape: 'pixels', confettiColors: '#a59ce6,#d84c3c,#4cc84c,#ffffff' },
      sound: { synth: 'sid', volume: 0.6 },
      customCss: '.ce-heading::after{content:"\\2588";animation:ce-blink 1s steps(1) infinite;margin-left:.2em}@keyframes ce-blink{50%{opacity:0}}'
    },
    overlay: { font: 'VT323', fontSize: 26, color: '#ffffff', accent: '#a59ce6', panelColor: '#40318d', radius: 0, decor: 'raster', decorColor: '#ffffff', decorOpacity: 0.1, frame: 'none', barColor: '#a59ce6' }
  });

  add({
    id: 'clash', era: 'Computers', name: 'Colour Clash', tagline: '8-bit British bedroom-coder energy: bright attribute blocks on black and a 1-bit beeper.',
    swatch: ['#000000', '#d80000', '#00d8d8', '#d8d800', '#d800d8'],
    copy: { unlock: 'Bonus Collected!', big: 'Mega Bonus!', subset: 'Secret Room Found', beaten: 'Game Complete!', mastery: '100% — Legend!', setMastery: 'Secret Rooms 100%', batch: '{count} Items Collected!' },
    base: {
      layout: 'card', position: { anchor: 'top-left', x: 30, y: 30, width: 720 },
      colors: { bg: '#000000', gradient: false, heading: '#00d8d8', title: '#d8d800', text: '#ffffff', pillBg: '#d800d8', pill: '#ffffff', border: '#d80000', borderWidth: 6, radius: 0, glowSize: 0 },
      fonts: { heading: 'Press Start 2P', title: 'Press Start 2P', body: 'Silkscreen', headingSize: 12, titleSize: 20, bodySize: 16, letterSpacing: 1 },
      decor: { pattern: 'clash', color: '#ffffff', opacity: 0.28, frame: 'none' },
      badge: { shape: 'square', ring: false, size: 84 },
      animation: { in: 'zoom', inMs: 320, out: 'zoom', outMs: 260, easing: 'steps(5)' },
      effects: { shine: false, flash: true, particleShape: 'pixels', confettiColors: '#d80000,#00d8d8,#d8d800,#d800d8,#00d800,#0000d8' },
      sound: { synth: 'beeper', volume: 0.6 },
      customCss: '.ce-alert{animation:ce-flashborder .6s steps(1) infinite}@keyframes ce-flashborder{50%{border-color:#00d8d8}}'
    },
    overlay: { font: 'Silkscreen', fontSize: 18, color: '#ffffff', accent: '#00d8d8', panelColor: 'rgba(0,0,0,0.92)', radius: 0, decor: 'clash', decorColor: '#ffffff', decorOpacity: 0.12, frame: 'none', barColor: '#d8d800' }
  });

  add({
    id: 'cga', era: 'Computers', name: 'Four-Colour Graphics', tagline: 'Early PC graphics: only black, cyan, magenta and white, dithered, with a PC-speaker beep.',
    swatch: ['#000000', '#55ffff', '#ff55ff', '#ffffff'],
    copy: { unlock: 'ACHIEVEMENT.EXE', big: 'HIGH SCORE TABLE ENTRY', subset: 'SECRET LEVEL', beaten: 'YOU HAVE WON', mastery: 'GAME COMPLETED 100%', setMastery: 'SECRET LEVELS 100%', batch: '{count} BONUSES' },
    base: {
      layout: 'card', position: { anchor: 'bottom-left', x: 30, y: -40, width: 720 },
      colors: { bg: '#000000', gradient: false, heading: '#ff55ff', title: '#55ffff', text: '#ffffff', pillBg: '#ff55ff', pill: '#000000', border: '#55ffff', borderWidth: 4, radius: 0, glowSize: 0 },
      fonts: { heading: 'VT323', title: 'VT323', body: 'VT323', headingSize: 26, titleSize: 42, bodySize: 26, letterSpacing: 2, weight: 400 },
      decor: { pattern: 'dither', color: '#ff55ff', opacity: 0.35, frame: 'double' },
      badge: { shape: 'square', ring: false, size: 88, filter: 'grayscale' },
      animation: { in: 'slide-right', inMs: 300, out: 'slide-left', outMs: 260, easing: 'steps(6)' },
      effects: { shine: false, particleShape: 'pixels', confettiColors: '#55ffff,#ff55ff,#ffffff' },
      sound: { synth: 'pcspeaker', volume: 0.55 }
    },
    overlay: { font: 'VT323', fontSize: 26, color: '#55ffff', accent: '#ff55ff', panelColor: '#000000', radius: 0, decor: 'dither', decorColor: '#ff55ff', decorOpacity: 0.15, frame: 'double', borderColor: '#55ffff', barColor: '#ff55ff' }
  });

  add({
    id: 'adventure', era: 'Computers', name: 'Point & Click', tagline: 'Late-80s adventure game: deep-blue verb panel, a tidy inventory line and a cheerful speaker jingle.',
    swatch: ['#0000aa', '#5555ff', '#ffff55', '#ffffff', '#aa5500'],
    copy: { unlock: 'You picked up:', big: 'You found something rare:', subset: 'Hidden puzzle solved:', beaten: 'Congratulations, adventurer!', mastery: 'Maximum score achieved!', setMastery: 'Every hidden puzzle solved!', batch: 'You picked up {count} things.' },
    base: {
      layout: 'card', position: { anchor: 'bottom-center', y: -40, width: 900 },
      colors: { bg: '#0000aa', gradient: false, heading: '#ffff55', title: '#ffffff', text: '#aaaaff', pillBg: '#ffff55', pill: '#0000aa', border: '#ffffff', borderWidth: 3, radius: 0, glowSize: 0 },
      fonts: { heading: 'Pixelify Sans', title: 'Pixelify Sans', body: 'Pixelify Sans', headingSize: 18, titleSize: 30, bodySize: 19, letterSpacing: 0, uppercaseHeading: false, weight: 700 },
      decor: { pattern: 'none', frame: 'double' },
      text: { footer: 'Score: +{points} of {gamePoints}', pill: '' },
      badge: { shape: 'square', ring: false, size: 84 },
      animation: { in: 'fade', inMs: 200, out: 'fade', outMs: 200, easing: 'linear', hold: 5500 },
      effects: { shine: false, typewriter: true, particleShape: 'stars', confettiColors: '#ffff55,#ffffff,#5555ff' },
      sound: { synth: 'adventure', volume: 0.6 }
    },
    overlay: { font: 'Pixelify Sans', fontSize: 20, color: '#ffffff', accent: '#ffff55', panelColor: '#0000aa', radius: 0, decor: 'none', frame: 'double', borderColor: '#ffffff', barColor: '#ffff55' }
  });

  add({
    id: 'pc98', era: 'Computers', name: 'Neon Dither Nights', tagline: 'Japanese 16-colour computer art: dusky violet city tones, ordered dithering and an FM-synth bell.',
    swatch: ['#1a1030', '#4a2a6a', '#ff6fae', '#5fe1e1', '#ffd29a'],
    copy: { unlock: 'Memory Unlocked', big: 'A Night to Remember', subset: 'Side Route Cleared', beaten: 'Fin.', mastery: 'True Ending', setMastery: 'All Side Routes Seen', batch: '{count} Memories Unlocked' },
    base: {
      layout: 'card', position: { anchor: 'bottom-right', x: -40, y: -50, width: 760 },
      colors: { bg: '#1a1030', bg2: '#4a2a6a', gradient: true, angle: 180, heading: '#ff6fae', title: '#ffd29a', text: '#b9a7e6', pillBg: '#5fe1e1', pill: '#1a1030', border: '#5fe1e1', borderWidth: 2, radius: 2, glow: 'rgba(255,111,174,.35)', glowSize: 24 },
      fonts: { heading: 'DotGothic16', title: 'DotGothic16', body: 'DotGothic16', headingSize: 16, titleSize: 32, bodySize: 18, letterSpacing: 3, weight: 400 },
      decor: { pattern: 'bayer', color: '#5fe1e1', opacity: 0.22, frame: 'none' },
      badge: { shape: 'square', ring: true, size: 92, filter: 'none' },
      animation: { in: 'blur', inMs: 900, out: 'fade', outMs: 700, easing: 'ease-out', hold: 6000 },
      effects: { shine: false, particleShape: 'stars', confettiColors: '#ff6fae,#5fe1e1,#ffd29a' },
      sound: { synth: 'fmbell', volume: 0.7 }
    },
    overlay: { font: 'DotGothic16', fontSize: 20, color: '#ffd29a', accent: '#ff6fae', panelColor: 'rgba(26,16,48,0.92)', radius: 2, decor: 'bayer', decorColor: '#5fe1e1', decorOpacity: 0.1, frame: 'none', barColor: '#5fe1e1' }
  });

  add({
    id: 'redvisor', era: '3D & Y2K', name: 'Red Visor 3D', tagline: 'A 90s stereoscopic headset: red-on-black only, a deep wireframe horizon and a laser zap.',
    swatch: ['#000000', '#3a0000', '#a00000', '#ff1a1a', '#ff8080'],
    copy: { unlock: 'Target Locked', big: 'Direct Hit!', subset: 'Hidden Depth Found', beaten: 'Mission Clear', mastery: 'Perfect Depth', setMastery: 'Hidden Depths Cleared', batch: '{count} Targets Cleared' },
    base: {
      layout: 'stacked', position: { anchor: 'center', y: -40, width: 600 },
      colors: { bg: '#000000', gradient: false, heading: '#ff1a1a', title: '#ff8080', text: '#a00000', pillBg: '#ff1a1a', pill: '#000000', border: '#ff1a1a', borderWidth: 2, radius: 0, glow: 'rgba(255,26,26,.45)', glowSize: 26 },
      fonts: { heading: 'Orbitron', title: 'Orbitron', body: 'Exo 2', headingSize: 14, titleSize: 28, bodySize: 16, letterSpacing: 5 },
      decor: { pattern: 'horizon', color: '#ff1a1a', opacity: 0.6, frame: 'none' },
      badge: { shape: 'square', ring: true, size: 100, filter: 'grayscale' },
      animation: { in: 'zoom', inMs: 600, out: 'zoom', outMs: 400, easing: 'cubic-bezier(.2,.8,.2,1)' },
      effects: { shine: false, particleShape: 'sparks', confettiColors: '#ff1a1a,#ff8080,#a00000' },
      sound: { synth: 'laser', volume: 0.6 },
      customCss: '.ce-badge img{filter:grayscale(1) sepia(1) hue-rotate(-50deg) saturate(6) brightness(.8)}'
    },
    overlay: { font: 'Orbitron', fontSize: 18, color: '#ff8080', accent: '#ff1a1a', panelColor: 'rgba(0,0,0,0.94)', radius: 0, decor: 'grid', decorColor: '#ff1a1a', decorOpacity: 0.12, frame: 'neon', borderColor: '#ff1a1a', barColor: '#ff1a1a' }
  });

  add({
    id: 'blackgrid', era: '16-bit', name: 'Black Grid Box Art', tagline: 'Early-90s cartridge box: black graph-paper grid, a red diagonal sash and an FM brass stab.',
    swatch: ['#0a0a0a', '#ffffff', '#e8202a', '#1a5aff', '#ffcc00'],
    copy: { unlock: 'Achievement Unlocked', big: 'Blast Bonus!', subset: 'Hidden Zone', beaten: 'Mission Accomplished', mastery: 'Total Victory', setMastery: 'Hidden Zones Conquered', batch: '{count}x Bonus Blast' },
    base: {
      layout: 'card', position: { anchor: 'top-right', x: -30, y: 30, width: 720 },
      colors: { bg: '#0a0a0a', gradient: false, heading: '#e8202a', title: '#ffffff', text: '#c8c8c8', pillBg: '#ffcc00', pill: '#0a0a0a', border: '#ffffff', borderWidth: 2, radius: 0, glowSize: 0 },
      fonts: { heading: 'Russo One', title: 'Russo One', body: 'Exo 2', headingSize: 15, titleSize: 30, bodySize: 17, letterSpacing: 3 },
      decor: { pattern: 'grid', color: 'rgba(255,255,255,.22)', opacity: 1, frame: 'none' },
      badge: { shape: 'square', ring: false, size: 90 },
      animation: { in: 'slide-left', inMs: 300, out: 'slide-right', outMs: 260, easing: 'cubic-bezier(.1,.9,.2,1)' },
      effects: { shine: true, particleShape: 'sparks', confettiColors: '#e8202a,#ffffff,#ffcc00,#1a5aff' },
      sound: { synth: 'fmbrass', volume: 0.6 },
      customCss: '.ce-alert::after{content:"";position:absolute;right:-40px;top:0;bottom:0;width:120px;background:repeating-linear-gradient(-60deg,#e8202a 0 14px,transparent 14px 22px);opacity:.85;z-index:0}.ce-title{font-style:italic}'
    },
    overlay: { font: 'Russo One', fontSize: 20, color: '#ffffff', accent: '#e8202a', panelColor: 'rgba(10,10,10,0.94)', radius: 0, decor: 'grid', decorColor: '#ffffff', decorOpacity: 0.1, frame: 'none', barColor: '#e8202a' }
  });

  add({
    id: 'versus', era: 'Arcade', name: 'Versus Mode', tagline: 'Head-to-head arcade fighter: split red-versus-blue banner, gold lettering and a brass stab.',
    swatch: ['#c0101a', '#1a3cc8', '#ffd400', '#ffffff', '#120808'],
    copy: { unlock: 'Winner!', big: 'Perfect Round!', subset: 'Secret Challenger', beaten: 'Champion!', mastery: 'Undefeated!', setMastery: 'Every Challenger Beaten', batch: '{count} Win Streak!' },
    base: {
      layout: 'banner', position: { anchor: 'top-center', y: 50, width: 940 },
      colors: { bg: '#c0101a', bg2: '#1a3cc8', gradient: true, angle: 100, heading: '#ffd400', title: '#ffffff', text: '#ffe9e9', pillBg: '#ffd400', pill: '#120808', border: '#ffd400', borderWidth: 3, radius: 0, glow: 'rgba(255,212,0,.4)', glowSize: 30 },
      fonts: { heading: 'Bangers', title: 'Black Ops One', body: 'Rubik', headingSize: 32, titleSize: 30, bodySize: 17, letterSpacing: 3, outline: '#120808', outlineSize: 1.5 },
      decor: { pattern: 'rays', color: 'rgba(255,255,255,.12)', opacity: 1, frame: 'notched' },
      badge: { shape: 'square', ring: false, size: 84 },
      animation: { in: 'pop', inMs: 420, out: 'zoom', outMs: 300 },
      effects: { shine: true, shake: true, flash: true, particleShape: 'sparks', confettiColors: '#ffd400,#ffffff,#ff5a00' },
      sound: { synth: 'fmbrass', volume: 0.7 },
      customCss: '.ce-alert{background:linear-gradient(100deg,#c0101a 0 49%,#120808 49% 51%,#1a3cc8 51%)!important}'
    },
    masterySynth: 'impact',
    overlay: { font: 'Black Ops One', fontSize: 20, color: '#ffffff', accent: '#ffd400', panelColor: 'rgba(18,8,8,0.92)', radius: 0, decor: 'none', frame: 'notched', barColor: '#ffd400' }
  });

  add({
    id: 'bullet', era: 'Arcade', name: 'Bullet Curtain', tagline: 'Late-90s bullet-hell shooter: neon bullet rings, a multiplying score and a laser chime.',
    swatch: ['#06000e', '#2a003a', '#ff3caa', '#3cc8ff', '#fff07a'],
    copy: { unlock: 'Bonus ×1', big: 'Hyper Bonus ×8', subset: 'Hidden Loop Bonus', beaten: 'All Clear', mastery: '1CC — No Continues', setMastery: 'Second Loop Cleared', batch: '{count}-Hit Chain!' },
    base: {
      layout: 'banner', position: { anchor: 'top-left', x: 30, y: 30, width: 820 },
      colors: { bg: '#06000e', bg2: '#2a003a', gradient: true, angle: 180, heading: '#fff07a', title: '#ffffff', text: '#c8a0ff', pillBg: '#ff3caa', pill: '#ffffff', border: '#3cc8ff', borderWidth: 2, radius: 0, glow: 'rgba(255,60,170,.5)', glowSize: 30 },
      fonts: { heading: 'Orbitron', title: 'Audiowide', body: 'Exo 2', headingSize: 16, titleSize: 28, bodySize: 16, letterSpacing: 4 },
      decor: { pattern: 'bullets', color: '#ff3caa', opacity: 0.55, frame: 'notched' },
      animation: { in: 'slide-down', inMs: 380, out: 'slide-up', outMs: 300, easing: 'cubic-bezier(.2,.8,.2,1)' },
      effects: { shine: true, particleShape: 'stars', confettiColors: '#ff3caa,#3cc8ff,#fff07a' },
      sound: { synth: 'laser', volume: 0.6 }
    },
    overlay: { font: 'Audiowide', fontSize: 18, color: '#ffffff', accent: '#fff07a', panelColor: 'rgba(6,0,14,0.9)', radius: 0, decor: 'bullets', decorColor: '#ff3caa', decorOpacity: 0.2, frame: 'notched', barColor: '#ff3caa' }
  });

  add({
    id: 'saveroom', era: '3D & Y2K', name: 'Safe Room', tagline: 'Late-90s survival horror: a quiet room, typewritten notes, dim vignette and a typewriter bell.',
    swatch: ['#0b0906', '#2a2016', '#cbb98a', '#7a1a12', '#e8e0c8'],
    copy: { unlock: 'Item obtained.', big: 'Something important…', subset: 'A hidden file.', beaten: 'You escaped.', mastery: 'Every file. Every room.', setMastery: 'All hidden files found.', batch: '{count} items obtained.' },
    base: {
      layout: 'card', position: { anchor: 'bottom-center', y: -60, width: 820 },
      colors: { bg: '#0b0906', bg2: '#2a2016', gradient: true, angle: 180, heading: '#7a1a12', title: '#e8e0c8', text: '#cbb98a', pillBg: 'transparent', pill: '#cbb98a', border: '#3a2e20', borderWidth: 2, radius: 0, glowSize: 0, shadow: 'rgba(0,0,0,.8)' },
      fonts: { heading: 'Special Elite', title: 'Special Elite', body: 'Special Elite', headingSize: 18, titleSize: 32, bodySize: 18, letterSpacing: 1, uppercaseHeading: false, weight: 400, textShadow: false },
      decor: { pattern: 'crt', color: '#000000', opacity: 0.7, frame: 'none' },
      text: { pill: '', footer: '{game}' },
      badge: { shape: 'square', ring: false, size: 88, filter: 'sepia' },
      animation: { in: 'fade', inMs: 900, out: 'fade', outMs: 900, easing: 'ease-in-out', hold: 6500 },
      effects: { shine: false, typewriter: true, particleShape: 'embers', confettiColors: '#7a1a12,#cbb98a' },
      sound: { synth: 'typewriter', volume: 0.7 }
    },
    kinds: { big: { effects: { shake: false, confetti: false } }, mastery: { effects: { confetti: false } } },
    overlay: { font: 'Special Elite', fontSize: 20, color: '#e8e0c8', accent: '#cbb98a', panelColor: 'rgba(11,9,6,0.92)', radius: 0, decor: 'crt', decorColor: '#000000', decorOpacity: 0.4, frame: 'none', barColor: '#7a1a12' }
  });

  add({
    id: 'antigrav', era: '3D & Y2K', name: 'Anti-Grav League', tagline: 'Mid-90s techno racer graphic design: acid yellow, tiny technical type, sponsor-sticker blocks.',
    swatch: ['#f2f2ee', '#0a0a0a', '#e6ff00', '#00b4ff', '#ff3a1a'],
    copy: { unlock: 'Class A Unlock', big: 'Record Lap // New Best', subset: 'Prototype Class', beaten: 'Championship Complete', mastery: 'Elite Licence Granted', setMastery: 'Prototype Class Mastered', batch: '{count} Laps Logged' },
    base: {
      layout: 'card', position: { anchor: 'top-left', x: 30, y: 30, width: 760 },
      colors: { bg: '#f2f2ee', gradient: false, heading: '#0a0a0a', title: '#0a0a0a', text: '#3a3a3a', pillBg: '#e6ff00', pill: '#0a0a0a', border: '#0a0a0a', borderWidth: 0, radius: 0, glowSize: 0, shadow: 'rgba(0,0,0,.35)' },
      fonts: { heading: 'Michroma', title: 'Michroma', body: 'Inter', headingSize: 11, titleSize: 24, bodySize: 15, letterSpacing: 4, weight: 400 },
      decor: { pattern: 'none', frame: 'notched' },
      text: { footer: '// {game} — {console}', pill: '+{points}' },
      badge: { shape: 'square', ring: false, size: 86 },
      animation: { in: 'slide-right', inMs: 260, out: 'slide-left', outMs: 220, easing: 'cubic-bezier(.1,.9,.2,1)' },
      effects: { shine: false, particleShape: 'confetti', confettiColors: '#e6ff00,#00b4ff,#ff3a1a,#0a0a0a' },
      sound: { synth: 'techno', volume: 0.65 },
      customCss: '.ce-alert{border-left:14px solid #e6ff00!important}.ce-heading::before{content:"■ ";color:#00b4ff}.ce-alert::after{content:"AG-01";position:absolute;right:14px;bottom:8px;font:9px Michroma;letter-spacing:2px;color:#9a9a9a}'
    },
    overlay: { font: 'Michroma', fontSize: 15, color: '#0a0a0a', accent: '#0a0a0a', panelColor: 'rgba(242,242,238,0.95)', radius: 0, decor: 'none', frame: 'notched', barColor: '#e6ff00', barBg: 'rgba(0,0,0,0.12)' }
  });

  add({
    id: 'graffiti', era: '3D & Y2K', name: 'Graffiti Skate', tagline: 'Turn-of-the-millennium street style: spray-paint lettering, halftone dots and a record scratch.',
    swatch: ['#ffe600', '#00d26a', '#ff2f9a', '#111111', '#ffffff'],
    copy: { unlock: 'Tag! Achievement', big: 'Huge Combo!', subset: 'Secret Spot Tagged', beaten: 'City Painted', mastery: 'All City King', setMastery: 'Every Secret Spot', batch: '{count}-Trick Combo!' },
    base: {
      layout: 'card', position: { anchor: 'bottom-left', x: 40, y: -50, width: 720 },
      colors: { bg: '#ffe600', bg2: '#00d26a', gradient: true, angle: 120, heading: '#ff2f9a', title: '#111111', text: '#222222', pillBg: '#111111', pill: '#ffe600', border: '#111111', borderWidth: 4, radius: 20, glowSize: 0, shadow: 'rgba(0,0,0,.45)' },
      fonts: { heading: 'Permanent Marker', title: 'Bungee', body: 'Rubik', headingSize: 26, titleSize: 28, bodySize: 17, letterSpacing: 1, uppercaseHeading: false, outline: '#ffffff', outlineSize: 0 },
      decor: { pattern: 'halftone', color: 'rgba(0,0,0,.18)', opacity: 1, frame: 'none' },
      badge: { shape: 'rounded', ring: false, size: 92 },
      animation: { in: 'spin', inMs: 520, out: 'slide-left', outMs: 300, easing: 'cubic-bezier(.2,.9,.3,1.3)' },
      effects: { shine: false, confetti: true, confettiCount: 60, particleShape: 'paint', confettiColors: '#ff2f9a,#00d26a,#111111,#ffffff' },
      sound: { synth: 'scratch', volume: 0.65 },
      customCss: '.ce-alert{transform:rotate(-2deg)}.ce-heading{transform:rotate(-3deg);display:inline-block}'
    },
    overlay: { font: 'Bungee', fontSize: 18, color: '#111111', accent: '#ff2f9a', panelColor: 'rgba(255,230,0,0.95)', radius: 18, decor: 'halftone', decorColor: '#000000', decorOpacity: 0.12, frame: 'none', barColor: '#ff2f9a', barBg: 'rgba(0,0,0,0.15)' }
  });

  add({
    id: 'aero', era: '3D & Y2K', name: 'Aqua Gloss', tagline: 'Glossy 2000s console menus: aqua glass, sky gradients, floating bubbles and soft pops.',
    swatch: ['#0a6fd8', '#3cc8ff', '#b8f2ff', '#ffffff', '#6ad16a'],
    copy: { unlock: 'Achievement Unlocked', big: 'Wonderful!', subset: 'Bonus Channel Found', beaten: 'All Done — Great Job!', mastery: 'Gold Star Collection', setMastery: 'Bonus Channel Complete', batch: '{count} New Stars!' },
    base: {
      layout: 'card', position: { anchor: 'bottom-right', x: -40, y: -50, width: 700 },
      colors: { bg: '#0a6fd8', bg2: '#3cc8ff', gradient: true, angle: 170, heading: '#ffffff', title: '#ffffff', text: '#e6faff', pillBg: '#ffffff', pill: '#0a6fd8', border: 'rgba(255,255,255,.85)', borderWidth: 2, radius: 30, glow: 'rgba(60,200,255,.6)', glowSize: 30 },
      fonts: { heading: 'Varela Round', title: 'Varela Round', body: 'Nunito', headingSize: 15, titleSize: 30, bodySize: 17, letterSpacing: 1, uppercaseHeading: false, weight: 400 },
      decor: { pattern: 'bubbles', color: 'rgba(255,255,255,.7)', opacity: 0.5, frame: 'none' },
      badge: { shape: 'circle', ring: true, size: 96 },
      animation: { in: 'pop', inMs: 520, out: 'zoom', outMs: 360, easing: 'cubic-bezier(.2,.9,.3,1.2)' },
      effects: { shine: true, confetti: true, confettiCount: 50, particleShape: 'bubbles', confettiColors: '#ffffff,#b8f2ff' },
      sound: { synth: 'bubble', volume: 0.6 },
      customCss: '.ce-alert::before{content:"";position:absolute;left:0;right:0;top:0;height:48%;background:linear-gradient(rgba(255,255,255,.55),rgba(255,255,255,.08));border-radius:30px 30px 60% 60%/30px 30px 18px 18px;z-index:0}.ce-title{text-shadow:0 2px 6px rgba(0,60,120,.45)}'
    },
    overlay: { font: 'Varela Round', fontSize: 20, color: '#ffffff', accent: '#b8f2ff', panelColor: 'rgba(10,111,216,0.85)', radius: 26, decor: 'bubbles', decorColor: '#ffffff', decorOpacity: 0.25, frame: 'none', barColor: '#6ad16a', barBg: 'rgba(255,255,255,0.25)' }
  });

  add({
    id: 'fog64', era: '3D & Y2K', name: 'Primary Fog', tagline: 'Late-90s 3D platformer: bold primary colours, chunky rounded type, soft distance fog and a bright fanfare.',
    swatch: ['#e8202a', '#ffd400', '#1a5aff', '#2ab43c', '#dfeaf2'],
    copy: { unlock: 'Got a Star!', big: 'Big Star Get!', subset: 'Secret Star!', beaten: 'Final Boss Down!', mastery: '100% Collection!', setMastery: 'All Secret Stars!', batch: '{count} Stars!' },
    base: {
      layout: 'stacked', position: { anchor: 'top-center', y: 30, width: 560 },
      colors: { bg: '#1a5aff', bg2: '#dfeaf2', gradient: true, angle: 180, heading: '#ffd400', title: '#ffffff', text: '#0a2a6a', pillBg: '#e8202a', pill: '#ffffff', border: '#ffd400', borderWidth: 5, radius: 26, glow: 'rgba(255,212,0,.45)', glowSize: 24 },
      fonts: { heading: 'Lilita One', title: 'Lilita One', body: 'Fredoka', headingSize: 24, titleSize: 36, bodySize: 17, letterSpacing: 1, weight: 400, outline: '#0a2a6a', outlineSize: 2 },
      decor: { pattern: 'none', frame: 'none' },
      badge: { shape: 'rounded', ring: true, size: 110 },
      animation: { in: 'bounce', inMs: 800, out: 'spin', outMs: 450 },
      effects: { shine: true, confetti: true, particleShape: 'stars', confettiColors: '#ffd400,#ffffff,#e8202a,#2ab43c' },
      sound: { synth: 'jingle64', volume: 0.7 }
    },
    overlay: { font: 'Lilita One', fontSize: 22, color: '#ffffff', accent: '#ffd400', panelColor: 'rgba(26,90,255,0.88)', radius: 22, decor: 'none', frame: 'none', outlineColor: '#0a2a6a', outlineSize: 1, barColor: '#ffd400' }
  });

  add({
    id: 'pocketcolor', era: 'Handheld', name: 'Pocket Color', tagline: 'The colourful handheld years: grape and teal shells, crisp pixel type and a bright blip.',
    swatch: ['#5a2a8a', '#1ab4b4', '#ffd23c', '#ff5a7a', '#f4f0e0'],
    copy: { unlock: 'Got it!', big: 'Rare Catch!', subset: 'Bonus Area!', beaten: 'Journey Complete!', mastery: 'Collection Complete!', setMastery: 'Bonus Area Complete!', batch: '{count} New Entries!' },
    base: {
      layout: 'card', position: { anchor: 'bottom-center', y: -50, width: 660 },
      colors: { bg: '#f4f0e0', gradient: false, heading: '#5a2a8a', title: '#2a1a3a', text: '#5a4a6a', pillBg: '#ff5a7a', pill: '#ffffff', border: '#5a2a8a', borderWidth: 5, radius: 14, glowSize: 0, shadow: 'rgba(90,42,138,.45)' },
      fonts: { heading: 'Silkscreen', title: 'Pixelify Sans', body: 'Pixelify Sans', headingSize: 14, titleSize: 28, bodySize: 18, letterSpacing: 1 },
      decor: { pattern: 'lcd', color: 'rgba(90,42,138,.12)', opacity: 1, frame: 'none' },
      badge: { shape: 'rounded', ring: false, size: 88 },
      animation: { in: 'slide-up', inMs: 380, out: 'slide-down', outMs: 320, easing: 'steps(6)' },
      effects: { shine: false, particleShape: 'pixels', confettiColors: '#1ab4b4,#ffd23c,#ff5a7a,#5a2a8a' },
      sound: { synth: 'blip', volume: 0.7 },
      customCss: '.ce-alert{box-shadow:0 0 0 5px #1ab4b4,0 10px 24px rgba(0,0,0,.35)!important}'
    },
    overlay: { font: 'Pixelify Sans', fontSize: 20, color: '#2a1a3a', accent: '#5a2a8a', panelColor: 'rgba(244,240,224,0.96)', radius: 14, decor: 'lcd', decorColor: '#5a2a8a', decorOpacity: 0.08, frame: 'none', barColor: '#1ab4b4', barBg: 'rgba(90,42,138,0.15)' }
  });

  add({
    id: 'pinball', era: 'Arcade', name: 'Dot-Matrix Pinball', tagline: 'A 90s pinball backbox: glowing orange dot-matrix lettering, a JACKPOT banner and ringing bells.',
    swatch: ['#000000', '#1a0a00', '#ff6a00', '#ffb060', '#ffd9a8'],
    copy: { unlock: 'Shot Made!', big: 'Jackpot!', subset: 'Skill Shot!', beaten: 'Wizard Mode!', mastery: 'Super Jackpot!', setMastery: 'Extra Ball Earned!', batch: '{count}× Multiball!' },
    base: {
      layout: 'card', position: { anchor: 'top-center', y: 30, width: 820 },
      colors: { bg: '#000000', gradient: false, heading: '#ff6a00', title: '#ffb060', text: '#ff8a30', pillBg: '#ff6a00', pill: '#000000', border: '#3a1a00', borderWidth: 6, radius: 6, glow: 'rgba(255,106,0,.35)', glowSize: 24 },
      fonts: { heading: 'Tiny5', title: 'Silkscreen', body: 'Tiny5', headingSize: 26, titleSize: 30, bodySize: 20, letterSpacing: 3, weight: 400 },
      decor: { pattern: 'dmd', color: 'rgba(255,106,0,.25)', opacity: 1, frame: 'none' },
      badge: { shape: 'square', ring: false, size: 88, filter: 'grayscale' },
      animation: { in: 'flip', inMs: 420, out: 'flip', outMs: 320, easing: 'steps(8)' },
      effects: { shine: false, flash: true, particleShape: 'stars', confettiColors: '#ff6a00,#ffb060,#ffffff' },
      sound: { synth: 'pinball', volume: 0.65 },
      customCss: '.ce-heading,.ce-title,.ce-body,.ce-footer{text-shadow:0 0 6px rgba(255,106,0,.8)}.ce-badge img{filter:grayscale(1) sepia(1) saturate(5) hue-rotate(-15deg) brightness(.9)}'
    },
    overlay: { font: 'Silkscreen', fontSize: 18, color: '#ffb060', accent: '#ff6a00', panelColor: 'rgba(0,0,0,0.95)', radius: 6, decor: 'dmd', decorColor: '#ff6a00', decorOpacity: 0.2, frame: 'none', barColor: '#ff6a00' }
  });

  add({
    id: 'parchment', era: '16-bit', name: 'Parchment Quest', tagline: 'Old fantasy RPG maps: aged parchment, brown ink, illuminated capitals and a lute arpeggio.',
    swatch: ['#e9d8b0', '#c9ae7a', '#5a3a1a', '#8a2a1a', '#2a4a2a'],
    copy: { unlock: 'Quest Log Updated', big: 'A Legendary Deed', subset: 'A Side Tale Told', beaten: 'The Tale Is Told', mastery: 'Hero of the Realm', setMastery: 'All Side Tales Told', batch: '{count} Deeds Recorded' },
    base: {
      layout: 'card', position: { anchor: 'bottom-center', y: -50, width: 840 },
      colors: { bg: '#e9d8b0', bg2: '#d8bf8c', gradient: true, angle: 160, heading: '#8a2a1a', title: '#3a2410', text: '#5a3a1a', pillBg: '#5a3a1a', pill: '#e9d8b0', border: '#5a3a1a', borderWidth: 2, radius: 4, glowSize: 0, shadow: 'rgba(40,20,0,.5)' },
      fonts: { heading: 'Cinzel', title: 'Cinzel', body: 'Georgia', headingSize: 15, titleSize: 30, bodySize: 18, letterSpacing: 3, weight: 700, textShadow: false },
      decor: { pattern: 'parchment', color: '#8a6a3a', opacity: 0.5, frame: 'double' },
      badge: { shape: 'rounded', ring: false, size: 90, filter: 'sepia' },
      animation: { in: 'drop', inMs: 700, out: 'fade', outMs: 600, easing: 'cubic-bezier(.2,.8,.2,1)', hold: 6000 },
      effects: { shine: false, typewriter: true, particleShape: 'embers', confettiColors: '#c9ae7a,#8a2a1a' },
      sound: { synth: 'lute', volume: 0.7 },
      customCss: '.ce-title::first-letter{color:#8a2a1a;font-size:1.35em}'
    },
    kinds: { big: { effects: { shake: false } } },
    masterySynth: 'fanfare',
    overlay: { font: 'Cinzel', fontSize: 18, color: '#3a2410', accent: '#8a2a1a', panelColor: 'rgba(233,216,176,0.96)', radius: 4, decor: 'parchment', decorColor: '#8a6a3a', decorOpacity: 0.3, frame: 'double', borderColor: '#5a3a1a', barColor: '#8a2a1a', barBg: 'rgba(90,58,26,0.2)' }
  });

  add({
    id: 'rally', era: 'Arcade', name: 'Checkpoint Rally', tagline: 'Sunny 90s arcade racing: blue skies, chequered flags, a racing italic and an engine rev.',
    swatch: ['#2a8cff', '#bfe4ff', '#ffffff', '#111111', '#ff4a1a'],
    copy: { unlock: 'Checkpoint!', big: 'Time Extended!', subset: 'Shortcut Found!', beaten: 'Goal!', mastery: 'Course Record!', setMastery: 'Every Shortcut Found!', batch: '{count} Checkpoints!' },
    base: {
      layout: 'banner', position: { anchor: 'top-center', y: 40, width: 900 },
      colors: { bg: '#2a8cff', bg2: '#bfe4ff', gradient: true, angle: 180, heading: '#ff4a1a', title: '#ffffff', text: '#0a2a5a', pillBg: '#111111', pill: '#ffffff', border: '#ffffff', borderWidth: 3, radius: 10, glowSize: 0, shadow: 'rgba(0,40,100,.45)' },
      fonts: { heading: 'Racing Sans One', title: 'Racing Sans One', body: 'Exo 2', headingSize: 30, titleSize: 30, bodySize: 17, letterSpacing: 1, weight: 400, outline: '#0a2a5a', outlineSize: 1.5 },
      decor: { pattern: 'none', frame: 'none' },
      animation: { in: 'slide-left', inMs: 300, out: 'slide-right', outMs: 260, easing: 'cubic-bezier(.1,.9,.2,1)', hold: 4500 },
      effects: { shine: true, particleShape: 'confetti', confettiColors: '#111111,#ffffff,#ff4a1a' },
      sound: { synth: 'rally', volume: 0.6 },
      customCss: '.ce-alert::after{content:"";position:absolute;left:0;right:0;bottom:0;height:12px;background:repeating-conic-gradient(#111 0 25%,#fff 0 50%) 0 0/12px 12px;z-index:0}.ce-heading,.ce-title{font-style:italic}'
    },
    overlay: { font: 'Racing Sans One', fontSize: 20, color: '#ffffff', accent: '#ff4a1a', panelColor: 'rgba(42,140,255,0.88)', radius: 10, decor: 'none', frame: 'none', outlineColor: '#0a2a5a', outlineSize: 1, barColor: '#ff4a1a', barBg: 'rgba(255,255,255,0.3)' }
  });

  add({
    id: 'amber', era: 'Computers', name: 'Amber Terminal', tagline: 'A text adventure on an amber monitor: > commands, terse replies and clacking keys.',
    swatch: ['#100800', '#2a1600', '#ffb000', '#ffd060', '#7a5000'],
    copy: { unlock: '> TAKE ACHIEVEMENT', big: '> EXAMINE TREASURE', subset: '> OPEN SECRET DOOR', beaten: '> QUIT', mastery: '> SCORE', setMastery: '> SCORE (SECRETS)', batch: '> TAKE ALL ({count})' },
    base: {
      layout: 'card', position: { anchor: 'bottom-left', x: 30, y: -40, width: 760 },
      colors: { bg: '#100800', bg2: '#2a1600', gradient: true, angle: 180, heading: '#ffb000', title: '#ffd060', text: '#c88a00', pillBg: 'transparent', pill: '#ffb000', border: '#7a5000', borderWidth: 1, radius: 6, glow: 'rgba(255,176,0,.25)', glowSize: 18 },
      fonts: { heading: 'VT323', title: 'VT323', body: 'VT323', headingSize: 26, titleSize: 36, bodySize: 24, letterSpacing: 1, uppercaseHeading: true, weight: 400 },
      decor: { pattern: 'crt', color: '#000000', opacity: 0.8, frame: 'none' },
      text: { title: 'Taken: {title}', body: '{description}', footer: 'Your score has gone up by {points} points.', pill: '' },
      badge: { show: false },
      animation: { in: 'none', inMs: 0, out: 'fade', outMs: 300, hold: 6500 },
      effects: { shine: false, typewriter: true, confetti: false },
      sound: { synth: 'keyclick', volume: 0.6 },
      customCss: '.ce-heading,.ce-title,.ce-body,.ce-footer{text-shadow:0 0 7px rgba(255,176,0,.7)}'
    },
    kinds: {
      big: { effects: { confetti: false, shake: false } }, beaten: { effects: { confetti: false }, text: { title: 'You have won {game}.', body: '{earned}/{total} achievements.', footer: 'Would you like to RESTART, RESTORE or QUIT?' } },
      mastery: { layout: 'card', effects: { confetti: false, flash: false }, text: { title: 'Your score is {gamePoints} of a possible {gamePoints}.', body: '{game} — every achievement.', footer: 'You are a Grand Master Adventurer.' } },
      'set-mastery': { layout: 'card', effects: { confetti: false, flash: false } }, batch: { effects: { confetti: false } }
    },
    overlay: { font: 'VT323', fontSize: 24, color: '#ffd060', accent: '#ffb000', panelColor: 'rgba(16,8,0,0.94)', radius: 6, decor: 'crt', decorColor: '#000000', decorOpacity: 0.4, frame: 'none', barColor: '#ffb000' }
  });

  add({
    id: 'hazard', era: '3D & Y2K', name: 'Hazard Hangar', tagline: 'A 90s mecha briefing: yellow-and-black hazard stripes, condensed stencil type and a klaxon.',
    swatch: ['#ffc400', '#111111', '#ff3a1a', '#e8e8e8', '#3a3a3a'],
    copy: { unlock: 'Unit Upgraded', big: 'Critical Sortie Success', subset: 'Classified Sortie', beaten: 'Operation Complete', mastery: 'Ace Pilot Certified', setMastery: 'Classified Sorties Cleared', batch: '{count} Sorties Logged' },
    base: {
      layout: 'card', position: { anchor: 'top-right', x: -30, y: 30, width: 740 },
      colors: { bg: '#1a1a1a', gradient: false, heading: '#ffc400', title: '#e8e8e8', text: '#a8a8a8', pillBg: '#ff3a1a', pill: '#ffffff', border: '#ffc400', borderWidth: 3, radius: 0, glowSize: 0 },
      fonts: { heading: 'Teko', title: 'Teko', body: 'Exo 2', headingSize: 24, titleSize: 44, bodySize: 16, letterSpacing: 3, weight: 700 },
      decor: { pattern: 'grid', color: 'rgba(255,196,0,.08)', opacity: 1, frame: 'notched' },
      badge: { shape: 'square', ring: false, size: 92 },
      animation: { in: 'slide-left', inMs: 280, out: 'slide-right', outMs: 240, easing: 'cubic-bezier(.1,.9,.2,1)' },
      effects: { shine: false, flash: true, particleShape: 'sparks', confettiColors: '#ffc400,#ff3a1a,#ffffff' },
      sound: { synth: 'alarm', volume: 0.55 },
      customCss: '.ce-alert::before{content:"";position:absolute;left:0;right:0;top:0;height:10px;background:repeating-linear-gradient(-45deg,#ffc400 0 12px,#111 12px 24px);z-index:0}.ce-alert::after{content:"";position:absolute;left:0;right:0;bottom:0;height:10px;background:repeating-linear-gradient(-45deg,#ffc400 0 12px,#111 12px 24px);z-index:0}'
    },
    overlay: { font: 'Teko', fontSize: 26, color: '#e8e8e8', accent: '#ffc400', panelColor: 'rgba(26,26,26,0.94)', radius: 0, decor: 'grid', decorColor: '#ffc400', decorOpacity: 0.06, frame: 'notched', barColor: '#ffc400' }
  });

  add({
    id: 'lightgun', era: 'Arcade', name: 'Light Gun Range', tagline: 'Arcade light-gun cabinets: crosshairs, ejecting shells, a red RELOAD flash and a shot + reload.',
    swatch: ['#0e0e0e', '#2a0a0a', '#ff2a2a', '#ffe14a', '#ffffff'],
    copy: { unlock: 'Bullseye!', big: 'Headshot Bonus!', subset: 'Hidden Target!', beaten: 'Stage Clear!', mastery: 'Sharpshooter!', setMastery: 'Every Hidden Target!', batch: '{count} Hits — Reload!' },
    base: {
      layout: 'card', position: { anchor: 'center', y: -80, width: 700 },
      colors: { bg: '#0e0e0e', bg2: '#2a0a0a', gradient: true, angle: 135, heading: '#ff2a2a', title: '#ffffff', text: '#d0d0d0', pillBg: '#ffe14a', pill: '#0e0e0e', border: '#ff2a2a', borderWidth: 3, radius: 0, glow: 'rgba(255,42,42,.4)', glowSize: 26 },
      fonts: { heading: 'Black Ops One', title: 'Black Ops One', body: 'Rubik', headingSize: 26, titleSize: 30, bodySize: 17, letterSpacing: 3 },
      decor: { pattern: 'crosshair', color: 'rgba(255,42,42,.25)', opacity: 1, frame: 'none' },
      badge: { shape: 'circle', ring: true, size: 96 },
      animation: { in: 'zoom', inMs: 260, out: 'fade', outMs: 260, easing: 'cubic-bezier(.2,.9,.3,1.3)' },
      effects: { shine: false, shake: true, flash: true, confetti: true, confettiCount: 24, particleShape: 'shells', confettiColors: '#ffe14a,#d8a020' },
      sound: { synth: 'gunshot', volume: 0.6 }
    },
    overlay: { font: 'Black Ops One', fontSize: 18, color: '#ffffff', accent: '#ff2a2a', panelColor: 'rgba(14,14,14,0.92)', radius: 0, decor: 'crosshair', decorColor: '#ff2a2a', decorOpacity: 0.1, frame: 'none', barColor: '#ffe14a' }
  });

  const STUDIO = { id: 'studio', era: 'Moods', name: 'Studio (default)', tagline: 'The original clean look: gold cards, rare-unlock and big-point styles.', swatch: ['#1b1d2a', '#2b2f4a', '#f5c542', '#4dd4ff', '#ff7ad9'], overlay: {} };

  const ERAS = ['8-bit', '16-bit', '3D & Y2K', 'Arcade', 'Computers', 'Handheld', 'Moods'];
  function list() { return [STUDIO].concat(T); }
  function get(id) { return list().find(t => t.id === id); }
  function stylesFor(id) { return id === 'studio' ? D.presetStyles() : styles(get(id)); }
  // Overlay look: the theme's patch over the defaults' common settings (layout-specific settings are kept).
  function overlayPatch(id) {
    const t = get(id); const base = clone(D.commonOverlay);
    ['background', 'transparent', 'padding'].forEach(k => delete base[k]);
    return Object.assign(base, t.overlay || {}, { theme: id });
  }
  return { list, get, stylesFor, overlayPatch, ERAS };
});
