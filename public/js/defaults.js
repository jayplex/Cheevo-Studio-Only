// Shared defaults for the server (require) and the browser (window.Defaults).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Defaults = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FONTS = [
    'Rubik', 'Inter', 'Montserrat', 'Poppins', 'Nunito', 'Oswald', 'Bebas Neue', 'Anton',
    'Press Start 2P', 'Silkscreen', 'VT323', 'Pixelify Sans', 'Jersey 10', 'Tiny5',
    'Orbitron', 'Audiowide', 'Russo One', 'Bungee', 'Exo 2', 'Teko', 'Righteous',
    'Lilita One', 'Fredoka', 'Permanent Marker', 'Black Ops One', 'Zen Dots',
    'DotGothic16', 'Cinzel', 'UnifrakturMaguntia', 'Monoton', 'Bangers', 'Racing Sans One',
    'Special Elite', 'Michroma', 'Varela Round', 'Chakra Petch', 'Share Tech Mono',
    'Arial', 'Verdana', 'Georgia', 'Courier New', 'Impact'
  ];
  const SYSTEM_FONTS = ['Arial', 'Verdana', 'Georgia', 'Courier New', 'Impact'];

  const TOKENS = {
    title: 'Achievement title (game title for mastery/beaten)',
    description: 'Achievement description',
    points: 'Points', trueRatio: 'RetroPoints (true ratio)',
    game: 'Game title', console: 'Console name', set: 'Set name ("Core", or the bonus / specialty / exclusive set\'s name)',
    setType: 'core / bonus / specialty / exclusive',
    type: 'progression / win_condition / missable / (blank)',
    unlockRate: 'Hardcore unlock rate, % of players',
    earned: 'Achievements earned (in the mastered set for set mastery)', total: 'Achievements in the game / set',
    percent: 'Completion %', gamePoints: 'Total points in the game / set',
    count: 'Batch: number of unlocks', totalPoints: 'Batch: points from the unlocks',
    user: 'Your username', rank: 'Your rank', userPoints: 'Your total points'
  };

  const ANIMS_IN = ['none', 'fade', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'zoom', 'pop', 'bounce', 'drop', 'flip', 'spin', 'blur', 'expand', 'glitch'];
  const ANIMS_OUT = ['none', 'fade', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'zoom', 'shrink', 'flip', 'spin', 'blur', 'glitch'];
  const LAYOUTS = ['card', 'banner', 'stacked', 'toast', 'pixel', 'pill'];
  const ANCHORS = ['top-left', 'top-center', 'top-right', 'middle-left', 'center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right'];
  const KINDS = ['achievement', 'mastery', 'beaten', 'batch'];
  // Decorations drawn inside the card / overlay panel (CSS + generated SVG, all original artwork).
  const PATTERNS = [['none', 'None'], ['scanlines', 'CRT scanlines'], ['crt', 'CRT glow + flicker'], ['bricks', 'Bricks'], ['stone', 'Castle stone'], ['stars', 'Starfield'],
    ['grid', 'Grid'], ['horizon', 'Neon horizon grid'], ['circuit', 'Circuit board traces'], ['stripes', 'Racing stripes'], ['checker', 'Checkerboard'], ['lcd', 'Handheld LCD pixels'], ['dither', 'Dither'], ['blocks', 'Falling blocks'], ['rays', 'Impact rays'], ['leaves', 'Leaves'],
    ['bands', 'Colour bands'], ['raster', 'Raster bars'], ['clash', 'Colour-clash blocks'], ['bayer', 'Ordered dither fade'], ['bullets', 'Bullet curtain'],
    ['halftone', 'Halftone dots'], ['bubbles', 'Bubbles'], ['dmd', 'Dot-matrix display'], ['parchment', 'Parchment'], ['crosshair', 'Crosshairs']];
  const FRAMES = [['none', 'None'], ['rpg', 'RPG window'], ['pixel', 'Pixel corners'], ['notched', 'Sci-fi notched'], ['neon', 'Neon tube'], ['double', 'Double line']];
  const PARTICLES = [['confetti', 'Confetti'], ['pixels', 'Pixel blocks'], ['stars', 'Sparkle stars'], ['sparks', 'Sparks'], ['embers', 'Rising embers'], ['smoke', 'Drifting smoke'], ['bubbles', 'Bubbles'], ['shells', 'Bullet shells'], ['paint', 'Paint splats']];
  const BADGE_FILTERS = [['none', 'None'], ['grayscale', 'Greyscale'], ['pocket', 'Green handheld'], ['sepia', 'Sepia'], ['vector', 'Vector glow']];
  // Built-in sounds (synthesised live, no files needed), grouped for the picker.
  const SOUND_GROUPS = [
    { group: 'Bells & chimes', items: [['ding', 'Ding'], ['doorbell', 'Doorbell ding-dong'], ['chime', 'Chiptune chime'], ['glock', 'Glockenspiel'], ['musicbox', 'Music box'], ['windchimes', 'Wind chimes'],
      ['xylophone', 'Xylophone'], ['marimba', 'Marimba'], ['kalimba', 'Kalimba'], ['celesta', 'Celesta sparkle'], ['crystal', 'Crystal'], ['fmbell', 'FM bell'], ['churchbell', 'Church bell'], ['gong', 'Gong']] },
    { group: 'Musical stingers', items: [['tada', 'Ta-da!'], ['harp', 'Harp glissando'], ['piano', 'Piano chord'], ['levelup', 'Level up'], ['victory', 'Victory fanfare'], ['fanfare', 'Quest fanfare'],
      ['fanfare8', '8-bit fanfare'], ['jingle64', 'Bright 3D fanfare'], ['steeldrum', 'Steel drum'], ['orchhit', 'Orchestra hit'], ['fmbrass', 'FM brass stab'], ['lute', 'Lute arpeggio'], ['organ', 'Pipe organ'], ['smooth', 'Smooth jazz chord']] },
    { group: 'Arcade & game', items: [['coin', 'Coin'], ['oneup', 'Extra life'], ['powerup', 'Power-up'], ['jingle', 'Item jingle'], ['secret', 'Secret found'], ['blip', 'Handheld blip'], ['laser', 'Laser'],
      ['zap', 'Vector zap'], ['speed', 'Speed ring'], ['clear', 'Line clear'], ['pinball', 'Pinball jackpot'], ['slots', 'Slot machine win'], ['register', 'Cash register'], ['impact', 'Impact']] },
    { group: 'Retrowave & synthwave', items: [['synthwave', 'Synthwave sunset'], ['neonarp', 'Neon arpeggio'], ['supersaw', 'Supersaw stab'], ['sunsetpad', 'Sunset pad sweep'], ['nightdrive', 'Night drive'],
      ['outrunlead', 'Outrun lead'], ['gridrise', 'Grid rise + crash'], ['stadium', 'Stadium power chord'], ['epiano', '80s electric piano'], ['chromebass', 'Chrome bass sweep'], ['gatedsnare', 'Gated snare'],
      ['lasertoms', 'Laser toms'], ['vhs', 'VHS rewind'], ['netrunner', 'Netrunner glitch'], ['neuralsync', 'Neural sync']] },
    { group: 'Retro computers & consoles', items: [['woodgrain', 'Woodgrain console bloop'], ['sid', 'Home-computer arpeggio'], ['beeper', '1-bit beeper'], ['pcspeaker', 'PC speaker'], ['adventure', 'Adventure jingle'],
      ['keyclick', 'Key clicks'], ['radio', 'Radio beeps'], ['techno', 'Techno pulse']] },
    { group: 'Trains', items: [['steamwhistle', 'Steam whistle'], ['choochoo', 'Choo-choo (chugs + whistle)'], ['trainbell', 'Locomotive bell'], ['dieselhorn', 'Diesel horn'], ['clickety', 'Clickety-clack tracks']] },
    { group: 'Sound effects', items: [['notify', 'Notification'], ['sparkle', 'Magic sparkle'], ['pop', 'Pop'], ['bubble', 'Bubble pops'], ['whoosh', 'Whoosh'], ['swoosh', 'Swoosh up'], ['drumroll', 'Drum roll + crash'],
      ['applause', 'Applause'], ['scratch', 'Record scratch'], ['typewriter', 'Typewriter + bell'], ['shutter', 'Camera shutter'], ['sonar', 'Sonar ping'], ['rally', 'Engine rev'], ['gunshot', 'Shot + reload'], ['alarm', 'Klaxon']] },
    { group: 'Ambient & mood', items: [['pad', 'Dreamy pad'], ['nightsky', 'Night sky'], ['lofi', 'Lo-fi chord'], ['dub', 'Dub chill'], ['spooky', 'Spooky theremin'], ['ambient', 'Ominous ambience'], ['heartbeat', 'Heartbeat'], ['thunder', 'Thunder']] }
  ];
  const SYNTHS = [['', 'None'], ['random', 'Random (different every alert)']].concat(...SOUND_GROUPS.map(g => g.items));
  const SYNTH_OPTIONS = [['', 'None'], ['random', 'Random (different every alert)']].concat(SOUND_GROUPS);
  // none | chroma (green/blue/any colour screen) | black (luma key: drop dark bg) | white (drop light bg) | screen (blend mode, for glows on black)
  // LaunchBox artwork kinds (see launchbox.js).
  const LB_ART = [['box', 'Box front'], ['box3d', '3D box'], ['back', 'Box back'], ['logo', 'Clear logo'], ['cart', 'Cart / disc'], ['disc', 'Disc'],
    ['fanart', 'Fanart background'], ['screenshot', 'Gameplay screenshot'], ['title', 'Title screen'], ['banner', 'Banner'], ['marquee', 'Marquee'], ['square', 'Square icon']];
  const KEY_MODES = ['none', 'chroma', 'black', 'white', 'screen'];

  function baseStyle() {
    return {
      id: 'style', name: 'New alert', enabled: true, hideCard: false,
      match: { kind: 'achievement', minPoints: 0, maxPoints: 0, types: [], set: 'any', maxUnlockRate: 0 },
      layout: 'card',
      // fitX/fitY/fitScale: nudge and size applied on top of 'Fit alert to canvas' (canvas pixels / multiplier).
      position: { anchor: 'bottom-center', x: 0, y: -80, scale: 1, width: 660, fitX: 0, fitY: 0, fitScale: 1 },
      colors: {
        bg: '#1b1d2a', bg2: '#2b2f4a', gradient: true, angle: 135,
        heading: '#f5c542', title: '#ffffff', text: '#c9cbe0',
        pill: '#1b1d2a', pillBg: '#f5c542',
        border: '#f5c542', borderWidth: 2, radius: 14,
        shadow: 'rgba(0,0,0,0.55)', glow: 'rgba(245,197,66,0.35)', glowSize: 24, opacity: 1
      },
      fonts: {
        heading: 'Rubik', title: 'Rubik', body: 'Rubik',
        headingSize: 15, titleSize: 30, bodySize: 18,
        weight: 700, uppercaseHeading: true, letterSpacing: 2,
        outline: '#000000', outlineSize: 0, textShadow: true
      },
      text: { heading: 'Achievement Unlocked', title: '{title}', body: '{description}', footer: '{game}', pill: '{points}' },
      badge: { show: true, size: 96, shape: 'rounded', ring: true, filter: 'none' },
      gameArt: { image: 'none', placement: 'right', size: 110, background: 'none', bgOpacity: 0.35 },
      animation: { delayMs: 0, in: 'slide-up', inMs: 600, hold: 5000, out: 'fade', outMs: 450, easing: 'cubic-bezier(.2,.9,.3,1.15)' },
      effects: { confetti: false, particleShape: 'confetti', confettiCount: 140, confettiColors: '#f5c542,#ffffff,#ff6b6b,#4dd4ff,#9b6bff', shine: true, pulse: false, shake: false, flash: false, typewriter: false },
      decor: { pattern: 'none', color: '#ffffff', opacity: 0.25, animate: true, frame: 'none' },
      sound: { url: '', synth: '', volume: 0.7, delayMs: 0, startMs: 0, lengthMs: 0, fadeInMs: 0, fadeOutMs: 0, loop: false },
      // Uploaded animation (webm/mp4/gif/png/webp). key = background remover applied live in a WebGL shader.
      media: {
        // follow: 'card' = x/y are offsets from the alert card's centre (moves with it); 'screen' = from the screen centre.
        url: '', x: 0, y: 0, scale: 1, follow: 'card', pixelated: false, layer: 'behind', contentInMs: 0, contentOutMs: 0, loop: false,
        // checked: the background was analysed once, so turning the remover off later sticks.
        key: { mode: 'none', color: '#00ff00', auto: true, checked: false, similarity: 0.3, smoothness: 0.08, spill: 0.6, threshold: 0.12, softness: 0.1, feather: 0 }
      },
      customCss: ''
    };
  }

  function merge(target, src) {
    for (const k of Object.keys(src || {})) {
      const v = src[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) merge(target[k], v);
      else target[k] = v;
    }
    return target;
  }
  function makeStyle(over) {
    const s = merge(baseStyle(), JSON.parse(JSON.stringify(over || {})));
    // Animator compositions (.anim.json) only play in the full Cheevo Studio: a style imported from it drops the link.
    if (s.media && /\.anim\.json(\?|$)/i.test(String(s.media.url || ''))) s.media.url = '';
    return s;
  }

  function legendaryStyle(maxRate) {
    return makeStyle({
      id: 'legendary', name: `💎 Legendary ultra-rare (≤ ${maxRate || 1}% of players)`,
      match: { kind: 'achievement', maxUnlockRate: maxRate || 1 },
      layout: 'stacked',
      position: { anchor: 'center', y: -40, width: 700 },
      colors: { bg: '#1a0630', bg2: '#3d0a2e', angle: 160, heading: '#ff4fd8', title: '#ffffff', text: '#ffd6f5', border: '#ff4fd8', borderWidth: 3, glow: 'rgba(255,79,216,0.75)', glowSize: 70, pillBg: '#ffd84f', pill: '#2a0a1f' },
      fonts: { heading: 'Audiowide', headingSize: 18, titleSize: 36, letterSpacing: 4 },
      text: { heading: '💎 Legendary Unlock 💎', footer: 'Only {unlockRate}% of players have this', pill: '{points}' },
      badge: { size: 150, shape: 'circle' },
      decor: { pattern: 'stars', color: '#ffffff', opacity: 0.35 },
      animation: { in: 'zoom', inMs: 900, hold: 9000, out: 'blur', outMs: 700 },
      effects: { confetti: true, particleShape: 'stars', confettiCount: 260, confettiColors: '#ff4fd8,#ffd84f,#ffffff,#9b6bff,#4dd4ff', shine: true, pulse: true, shake: true, flash: true },
      sound: { synth: 'secret', volume: 0.75 }
    });
  }

  function presetStyles() {
    return [
      // The flashiest one, for unlocks almost nobody has. Its threshold is its own “≤ this % of players” rule.
      legendaryStyle(),
      makeStyle({
        id: 'rare', name: 'Ultra rare (≤ 3% of players)',
        match: { kind: 'achievement', maxUnlockRate: 3 },
        layout: 'stacked',
        position: { anchor: 'center', y: -60, width: 620 },
        colors: { bg: '#2a0f3d', bg2: '#0d1a3d', heading: '#ff7ad9', border: '#ff7ad9', glow: 'rgba(255,122,217,0.6)', glowSize: 50, pillBg: '#ff7ad9', pill: '#1a0726' },
        text: { heading: '✦ Ultra Rare ✦', footer: 'Only {unlockRate}% of players have this' },
        badge: { size: 128, shape: 'circle' },
        animation: { in: 'pop', inMs: 700, hold: 6500, out: 'zoom', outMs: 500 },
        effects: { confetti: true, confettiColors: '#ff7ad9,#ffffff,#9b6bff,#4dd4ff', shake: true, flash: true }
      }),
      makeStyle({
        id: 'big', name: 'Big points (25+)',
        match: { kind: 'achievement', minPoints: 25 },
        layout: 'stacked',
        position: { anchor: 'center', y: -40, width: 600 },
        colors: { bg: '#10243f', bg2: '#1c0f3f', heading: '#4dd4ff', border: '#4dd4ff', glow: 'rgba(77,212,255,0.5)', glowSize: 40, pillBg: '#4dd4ff', pill: '#061826' },
        fonts: { heading: 'Orbitron', title: 'Orbitron', titleSize: 30 },
        text: { heading: 'Big Unlock!', pill: '+{points}' },
        badge: { size: 120, shape: 'rounded' },
        animation: { in: 'bounce', inMs: 800, hold: 6000, out: 'slide-up', outMs: 500 },
        effects: { confetti: true, confettiColors: '#4dd4ff,#ffffff,#9b6bff' }
      }),
      makeStyle({
        id: 'subset', name: 'Bonus set unlock',
        match: { kind: 'achievement', set: 'subset' },
        colors: { bg: '#1a1530', bg2: '#2a1f4d', heading: '#b48cff', border: '#b48cff', glow: 'rgba(180,140,255,0.4)', pillBg: '#b48cff', pill: '#140d26' },
        text: { heading: 'Bonus Set Unlock', footer: '{set} · {game}' }
      }),
      makeStyle({ id: 'classic', name: 'Classic gold card' }),
      makeStyle({
        id: 'pixel', name: 'Retro pixel box', enabled: false,
        layout: 'pixel',
        position: { anchor: 'top-center', y: 40, width: 700 },
        colors: { bg: '#000000', gradient: false, heading: '#ffd800', title: '#ffffff', text: '#a8a8ff', border: '#ffffff', borderWidth: 4, radius: 0, glowSize: 0, pillBg: '#ffd800', pill: '#000000' },
        fonts: { heading: 'Press Start 2P', title: 'Press Start 2P', body: 'VT323', headingSize: 12, titleSize: 20, bodySize: 24, letterSpacing: 0 },
        text: { heading: 'ACHIEVEMENT GET!', pill: '{points}PTS' },
        badge: { shape: 'square', ring: false, size: 88 },
        animation: { in: 'drop', inMs: 500, out: 'slide-up', easing: 'steps(8)' },
        effects: { shine: false }
      }),
      makeStyle({
        id: 'toast', name: 'Minimal toast', enabled: false,
        layout: 'toast',
        position: { anchor: 'top-right', x: -30, y: 30, width: 460 },
        colors: { bg: 'rgba(15,17,26,0.92)', gradient: false, border: 'rgba(255,255,255,0.12)', borderWidth: 1, radius: 999, glowSize: 0, heading: '#9aa0b8' },
        fonts: { heading: 'Inter', title: 'Inter', body: 'Inter', titleSize: 20, headingSize: 12 },
        text: { heading: 'Unlocked', body: '', footer: '' },
        badge: { size: 56, shape: 'circle', ring: false },
        animation: { in: 'slide-left', inMs: 450, hold: 4000, out: 'slide-right', outMs: 400, easing: 'cubic-bezier(.2,.8,.2,1)' },
        effects: { shine: false }
      }),
      makeStyle({
        id: 'pill', name: 'Console-style pill', enabled: false,
        layout: 'pill',
        position: { anchor: 'bottom-center', y: -90, width: 560 },
        colors: { bg: '#232323', bg2: '#3a3a3a', heading: '#ffffff', title: '#ffffff', text: '#bdbdbd', border: '#107c10', borderWidth: 0, radius: 999, glowSize: 0, pillBg: '#107c10', pill: '#ffffff' },
        fonts: { heading: 'Montserrat', title: 'Montserrat', body: 'Montserrat', titleSize: 22, headingSize: 13 },
        text: { heading: 'Achievement unlocked', title: '{points}G – {title}', body: '', footer: '', pill: '' },
        badge: { size: 72, shape: 'circle', ring: false },
        animation: { in: 'expand', inMs: 900, hold: 4500, out: 'shrink', outMs: 500, easing: 'cubic-bezier(.3,.7,.2,1)' },
        effects: { shine: false }
      }),
      makeStyle({
        id: 'beaten', name: 'Game beaten',
        match: { kind: 'beaten' },
        layout: 'banner',
        position: { anchor: 'top-center', y: 60, width: 900 },
        colors: { bg: '#0f2a1a', bg2: '#123d2a', heading: '#5cff9d', border: '#5cff9d', glow: 'rgba(92,255,157,0.4)', pillBg: '#5cff9d', pill: '#062012' },
        text: { heading: 'Game Beaten!', title: '{game}', body: '{console}', footer: '{earned}/{total} achievements · {percent}%', pill: '' },
        animation: { in: 'slide-down', inMs: 700, hold: 6000, out: 'slide-up' },
        effects: { confetti: true, confettiColors: '#5cff9d,#ffffff,#f5c542' }
      }),
      makeStyle({
        id: 'mastery', name: 'Mastery spotlight',
        match: { kind: 'mastery', set: 'core' },
        layout: 'stacked',
        position: { anchor: 'center', width: 720 },
        colors: { bg: '#2b1d00', bg2: '#4a3200', heading: '#ffd75e', border: '#ffd75e', borderWidth: 3, glow: 'rgba(255,215,94,0.6)', glowSize: 60 },
        fonts: { titleSize: 38 },
        text: { heading: '★ Mastered ★', title: '{game}', body: '{console} · {total} achievements · {gamePoints} points', footer: '', pill: '' },
        badge: { size: 160, shape: 'rounded' },
        animation: { in: 'zoom', inMs: 900, hold: 8000, out: 'fade', outMs: 800 },
        effects: { confetti: true, confettiCount: 260, confettiColors: '#ffd75e,#ffffff,#ffb000', flash: true, pulse: true }
      }),
      makeStyle({
        id: 'subset-mastery', name: 'Bonus set mastered',
        match: { kind: 'mastery', set: 'subset' },
        layout: 'stacked',
        position: { anchor: 'center', width: 680 },
        colors: { bg: '#1d0f3a', bg2: '#3a1f6b', heading: '#c9a6ff', border: '#c9a6ff', borderWidth: 3, glow: 'rgba(201,166,255,0.6)', glowSize: 55 },
        fonts: { titleSize: 36 },
        text: { heading: '★ Set Mastered ★', title: '{set}', body: '{game} · {total} achievements · {gamePoints} points', footer: '', pill: '' },
        badge: { size: 140, shape: 'rounded' },
        animation: { in: 'zoom', inMs: 900, hold: 7000, out: 'fade', outMs: 700 },
        effects: { confetti: true, confettiCount: 200, confettiColors: '#c9a6ff,#ffffff,#7b5cff', flash: true, pulse: true }
      }),
      makeStyle({
        id: 'batch', name: 'Unlock streak (batched)',
        match: { kind: 'batch' },
        layout: 'banner',
        position: { anchor: 'top-center', y: 60, width: 820 },
        colors: { heading: '#ff9f43', border: '#ff9f43', glow: 'rgba(255,159,67,0.45)', pillBg: '#ff9f43' },
        text: { heading: 'Unlock Streak!', title: '{count} achievements unlocked', body: '{game}', footer: '', pill: '+{totalPoints}' },
        animation: { in: 'slide-down', hold: 5500, out: 'slide-up' },
        effects: { confetti: true }
      })
    ];
  }

  function label(text) { return { text, show: true }; }
  const commonOverlay = {
    background: '#00ff00', transparent: true, font: 'Rubik', fontSize: 22, color: '#ffffff', accent: '#f5c542',
    outlineColor: '#000000', outlineSize: 0, panel: true, panelColor: 'rgba(15,17,28,0.85)', radius: 12, padding: 16,
    decor: 'none', decorColor: '#ffffff', decorOpacity: 0.15, frame: 'none', borderColor: '#ffffff', theme: '', switchAnim: '', switchOwn: false,
    textAlign: 'left', headingAlign: 'same', vAlign: 'top', picPos: 'left', lineHeight: 1.3, letterSpacing: 0, textTransform: 'none', headingSize: 1, headingUpper: true, textShadow: 'none'
  };

  function overlayDefaults() {
    const o = (extra) => Object.assign(JSON.parse(JSON.stringify(commonOverlay)), extra);
    return {
      focus: o({ autoFit: true, fitFill: 92, showSet: true, mode: 'manual', showBadge: true, badgeSize: 96, showPoints: true, showDescription: true, heading: 'Current target', size: '640x160' }),
      recent: o({ showSet: true, max: 8, autoScroll: true, scrollSec: 20, showDate: true, showDescription: true, badgeSize: 56, heading: 'Recent unlocks', size: '520x600' }),
      list: o({ showTitle: true, showCount: true, sets: 'grouped', badgeSize: 48, gap: 6, sort: 'display', showLocked: true, grayscaleLocked: true, unlockedBorder: 'ra', ubHardcore: '#e5b143', ubSoftcore: '#b8c0cc', ubWidth: 3, ubGlow: false, highlightRecent: true, autoScroll: true, scrollSec: 40, panel: false, size: '520x400',
        unlockMotion: 'pop', unlockEffect: 'burst', unlockMove: 'fly', unlockMoveWhen: 'after', unlockEffect2: 'none', unlockText: '+{points}', unlockTextColor: '', unlockColor: '', unlockColors: '', unlockSpeed: 1, unlockSize: 1, particleCount: 24,
        unlockDelaySec: 0, highlightSec: 6, highlightStyle: 'outline', scrollToNew: true, unlockSound: '', unlockVolume: 0.6 }),
      user: o({ showAvatar: true, layout: 'rows', size: '440x290', labels: {
        name: label('User'), rank: label('Rank'), points: label('Points'), truePoints: label('RetroPoints'), softPoints: label('Softcore'), ratio: label('Retro Ratio')
      } }),
      game: o({ showIcon: true, iconSource: 'ra', background: 'none', bgOpacity: 0.35, layout: 'rows', size: '560x320', labels: {
        title: label('Game'), console: label('Console'), developer: label('Developer'), publisher: label('Publisher'), genre: label('Genre'), released: label('Released')
      } }),
      // setLabels: per bonus set, keyed by set id: { show, text } (rename / hide).
      progress: o({ showSets: true, setBars: true, setsHeading: '', hideMasteredSets: false, hideEmptySets: false, maxSets: 0, setLabels: {}, autoScroll: true, scrollSec: 20, showBar: true, barColor: '#f5c542', barBg: 'rgba(255,255,255,0.12)', layout: 'rows', size: '420x220', labels: {
        achievements: label('Achievements'), points: label('Points'), truePoints: label('RetroPoints'), percent: label('Completion')
      } }),
      presence: o({ prefix: '', marquee: true, align: 'left', size: '800x80' }),
      // Achievement hunt (/overlay/hunt): the achievements picked on the Focus tab, ticked off live.
      hunt: o({ heading: '🎯 Achievement hunt', progress: 'count', progressPos: 'heading', showBadge: true, badgeSize: 48, showPoints: true, showDescription: false, showSet: true,
        doneStyle: 'strike', doneColor: '#5cff9d', check: 'box', doneOrder: 'keep', grayscaleTodo: false, numbered: false, rowGap: 6, barColor: '#5cff9d', barBg: 'rgba(255,255,255,0.12)',
        tickMotion: 'stamp', tickEffect: 'sparkle', tickSound: 'coin', tickVolume: 0.6, tickText: '', highlightSec: 8,
        completeFx: 'fireworks', completeText: '🏆 Hunt complete!', completeSound: 'victory', emptyText: 'No hunt set up yet', autoScroll: true, scrollSec: 25, size: '520x420' }),
      // Session goal (/overlay/goal): a progress bar towards the goal set on the Focus tab.
      goal: o({ heading: '', showLabel: true, showNumbers: true, showPercent: true, numbersPos: 'right', barStyle: 'rounded', barHeight: 26, barColor: '#5cff9d', barColor2: '#4dd4ff', barBg: 'rgba(255,255,255,0.12)',
        barShine: true, reachedColor: '#ffd84f', reachedText: '🎉 Goal reached!', celebrateFx: 'confetti', celebrateFx2: 'fireworks', celebrateSound: 'tada', celebrateVolume: 0.7, celebrateSec: 8, keepGlow: true,
        emptyText: 'No goal set', size: '800x130' }),
      media: o({ image: 'boxart', fallback: 'boxart', cycleTypes: 'box,box3d,logo,cart', cycleSec: 8, fit: 'contain', pixelated: false, panel: false, size: '400x400' })
    };
  }

  function config() {
    return {
      username: '', apiKey: '', pollSeconds: 30, presenceSeconds: 15, hardcoreOnly: true, autoStart: true, trackSubsets: true,
      focusId: 0,
      // presetsAdded: built-in styles that came in an update and were already offered once (so deleting one sticks).
      alerts: { gapMs: 600, batchThreshold: 4, muted: false, canvas: { width: 1280, height: 720, fit: false, padding: 20 }, styles: presetStyles(), presetsAdded: ['legendary'] },
      // Achievement hunt lists: { gameId: [achievement ids] }, changed only through /api/hunt.
      // 📢 Read alerts out loud (alert-voice.js).
      alertVoice: {enabled: false,source: "browser",engine: "openai",url: "",apiKey: "",model: "kokoro",voice: "af_heart",speed: 1,volume: 0.9,browserVoice: "",delayMs: 1200,readMessages: true,minBits: 100,minTip: 1,maxChars: 200,skipLinks: true,blocked: [],kinds: {achievement: {on: false,text: "Achievement unlocked: {title}!"},rare: {on: true,text: "Rare achievement! {title}. Only {unlockRate} percent of players have it."},mastery: {on: true,text: "{game}, mastered! Every achievement unlocked."},beaten: {on: true,text: "{game} beaten!"}}},
      huntLists: {},
      // 🗺️ Map & guide (/overlay/map, guide.js keeps the same defaults). maps: { gameId: [{ label, url }] } — your own maps.
      mapGuide: {follow: true,autoShow: true,followHold: true,sources: {own: true,vgmaps: true},showSec: 0,autoPan: true,panSec: 30,position: "right",width: 42,height: 70,theme: "dark",anim: "slide",radius: 16,border: "#8a6bff",showCredit: true,showLabel: true,guideCard: true,guideChars: 600,stepsCard: true,pinStyle: "pulse",maps: {},here: {enabled: false,source: "",every: 3,nativeW: 0,nativeH: 0,minConf: 0.6,marker: "pin",emoji: "🎮",color: "#ff4f6b",size: 40,label: "YOU",spotlight: false,trail: true,trailLen: 15,follow: true,screens: 4,searching: true,hideLost: true,hideAfter: 10,sprite: true,battle: true,ignoreTop: 0,ignoreBottom: 0,area: "auto",areaL: 0,areaR: 0,areaT: 0,areaB: 0,scanMaps: true,scanAfter: 3},herePos: {},track: {doors: true,hud: true,aiPick: true,fastSec: 0.6,mem: false,memHost: "127.0.0.1",memPort: 55355,memEvery: 0.5},heat: {enabled: true,deaths: "stream",unlocks: true,style: "auto",opacity: 0.65,size: 1,titles: 3,max: 500,lostSec: 30,trigger: "!death",perm: "mods",statsTrigger: "!deaths",format: "💀 {count} deaths in {map}{near}"},target: {enabled: true,autoFocus: true,color: "#3ddcff",size: 34,route: true,routeAnim: true,edge: true,miss: true,missSec: 12,missChallenge: false,missOnly: false,missBoss: true,missSecret: true,missPower: true,missPos: "map"},stitch: {every: 0.7,shotW: 768,minConf: 0.7,hudTop: 0,hudBottom: 0,autoHud: true,nativeW: 0,nativeH: 0,flips: true,maxSide: 8192,undoSec: 10,show: true}},
      // Session goal: counted from the start of the session (achievements, points, RetroPoints) or the game's completion.
      goal: { enabled: false, type: 'achievements', target: 10, label: 'Tonight’s goal', gapHours: 4 },
      overlays: overlayDefaults(), theme: 'studio',
      launchbox: { enabled: false, dir: '', overrides: {} }, // off = images come from the RetroAchievements website
      updates: { auto: true },
      // Setup tab → Pre-stream check: which samples to play (id → false to leave one out) and the wait between them.
      prestream: { gapMs: 7000, items: {} },
      // Game-switch animation for every data overlay (each overlay can pick its own on the Overlays tab).
      overlayFx: { switchAnim: 'cycle', speed: 1, pool: [], onLoad: false },
      // OBS (obs-websocket v5, built into OBS 28+): scene autopilot, BRB when idle, alert volume per scene. See obs.js.
      // rules: { id, enabled, event, scene, seconds, rareAt (%) }
      // volumes: { scene, percent } — alert loudness on that OBS scene; other scenes use defaultVolume.
      obs: { enabled: false, host: 'localhost', port: 4455, password: '', onlyLive: false, rules: [],
        idle: { enabled: false, scene: '', minutes: 10, onlyLive: true, returnOnActivity: true },
        volumes: [], defaultVolume: 100 }
    };
  }

  return { FONTS, SYSTEM_FONTS, TOKENS, ANIMS_IN, ANIMS_OUT, LAYOUTS, ANCHORS, KINDS, KEY_MODES, PATTERNS, FRAMES, PARTICLES, BADGE_FILTERS, SYNTHS, SOUND_GROUPS, SYNTH_OPTIONS, LB_ART, commonOverlay, baseStyle, makeStyle, presetStyles, legendaryStyle, overlayDefaults, config, merge };
});
