// Thumbnails that only load and play while you can see them. The control page can list dozens of videos: with plain
// <video autoplay> they'd all download and play at once, even on tabs that aren't open.
// Use <video data-lazy="url" class="lazy-media" …> (or <audio>): the file is loaded when the box scrolls into view,
// paused when it leaves, and let go of after a while.
(function () {
  if (!('IntersectionObserver' in window)) return;
  const live = document.getElementsByClassName('lazy-media'), LET_GO_MS = 20000;
  const drop = el => { if (el._seen || !el.hasAttribute('src') || (el.tagName === 'AUDIO' && !el.paused)) return; el.pause(); el.removeAttribute('src'); el.load(); };
  const io = new IntersectionObserver(items => {
    for (const { target: el, isIntersecting } of items) {
      el._seen = isIntersecting; clearTimeout(el._lzT);
      if (isIntersecting) {
        if (!el.hasAttribute('src')) { el.preload = el.tagName === 'AUDIO' ? 'metadata' : 'auto'; el.src = el.dataset.lazy; }
        if (el.tagName === 'VIDEO') el.play().catch(() => {});
      } else {
        if (el.tagName === 'VIDEO') el.pause();
        if (!el.isConnected) { io.unobserve(el); drop(el); } else el._lzT = setTimeout(() => drop(el), LET_GO_MS);
      }
    }
  }, { rootMargin: '150px' });
  let due = false;
  const scan = () => { due = false; for (const el of live) if (!el._lz) { el._lz = true; io.observe(el); } };
  new MutationObserver(() => { if (!due) { due = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
