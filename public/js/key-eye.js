// 👁 An eye button in every key box: click to see the key, click again to hide it. A saved key is fetched only when
// asked for, and hides itself again after half a minute.
(function () {
  const HIDE_MS = 30000, dots = v => String(v || '').startsWith('••');
  const svg = off => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>${off ? '<path d="M4 4l16 16"/>' : ''}</svg>`;
  // input: the box · key: which saved key it holds (see key-reveal.js) · id: for the extra Discord webhooks
  function attach(input, key, id) {
    if (!input || input._eye || input.readOnly || input.disabled) return input && (input._eye || input); // only boxes you type a key into
    const UI = () => window.CheevoUI;
    const wrap = document.createElement('span'); wrap.className = 'key-box' + (input.classList.contains('dh-url') ? ' dh-url' : '');
    if (input.style.flex) { wrap.style.flex = input.style.flex; wrap.style.minWidth = input.style.minWidth; input.style.flex = ''; input.style.minWidth = ''; }
    if (input.parentNode) input.replaceWith(wrap);
    input.type = 'password'; input.autocomplete = 'new-password'; input.spellcheck = false;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'key-eye';
    wrap.append(input, b);
    let timer, was = null, shown = null; // was: what the box held before · shown: the saved key put in it
    const paint = () => { const on = input.type === 'text'; b.innerHTML = svg(on); b.title = on ? 'Hide' : 'Show this key'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', on); };
    const hide = () => {
      clearTimeout(timer); input.type = 'password';
      if (shown !== null && input.value === shown) input.value = was; // not changed: back to the dots
      was = shown = null; paint();
    };
    b.onclick = async e => {
      e.preventDefault(); e.stopPropagation();
      if (input.type === 'text' && !dots(input.value)) return hide();
      const saved = !input.value || dots(input.value), before = input.value;
      b.disabled = true;
      try {
        let r = await UI().api('/api/key/show', { key, id, typed: !saved });
        if (r.live) { if (!await UI().ask('You’re live right now. If this window is on your stream, viewers will see this key. Show it anyway?', 'Show it')) return; r = await UI().api('/api/key/show', { key, id, typed: !saved, sure: true }); }
        if (saved && input.value !== before) return; // changed while we were asking
        if (saved) { if (!r.value) return UI().toast('Nothing saved in this box yet'); was = before; shown = r.value; input.value = r.value; }
        input.type = 'text'; input.focus(); paint(); clearTimeout(timer); timer = setTimeout(hide, HIDE_MS);
      } catch (err) { UI().toast(err.message); } finally { b.disabled = false; }
    };
    paint();
    return input._eye = wrap;
  }
  window.KeyEye = { attach };
})();
