# 🧩 Build your own map while you play — real-browser check: the app page takes pictures from the pretend OBS
# (test/mock-obs.js) while the "player" pans across its generated map (/mock/pos), stitches them, saves the map as an
# own map (it shows in 🔎 Find a map as "Yours" and matches the real map), continues it, and 📍 finds you on it.
# Run the app against the mocks first (config.obs = { enabled: true, host: '127.0.0.1', port: <OBS_WS> },
# OBS_WS=<port> node test/mock-obs.js), then:  python3 test/map_stitch_browser.py
# Env: CHEEVO_TEST_URL (default http://127.0.0.1:5000), OBS_WS (5005), CHROME_PATH (/usr/bin/google-chrome), SHOTS (folder for screenshots).
import json, os, time, urllib.parse, urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get('CHEEVO_TEST_URL', 'http://127.0.0.1:5000')
OBS = 'http://127.0.0.1:' + os.environ.get('OBS_WS', '5005')
SHOTS = os.environ.get('SHOTS', '/tmp')
LABEL = 'Stitch test %d' % int(time.time())
MAPIMG = BASE + '/api/map/img?u=' + urllib.parse.quote(OBS + '/map.png', safe='')  # the real map, through the app (same origin: the canvas can be read)

def post(path, body):
    r = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), headers={'content-type': 'application/json'}, method='POST')
    return json.load(urllib.request.urlopen(r))
def get(url):
    return json.load(urllib.request.urlopen(url))

def go(page, x, y):  # move the player, then wait until the page has stitched a picture taken after the move
    get(OBS + '/mock/pos?x=%d&y=%d&hud=0&stretch=0&bars=0' % (x, y))
    n = page.evaluate('MapStitch.status().frames')
    page.wait_for_function('(n) => MapStitch.status().frames >= n + 2 && !MapStitch.K.busy', arg=n, timeout=15000)

# where the saved picture sits on the real map, and how sure (map-locate on the generated map)
MATCH = '''async ([src, mapSrc]) => {
  const load = s => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = s; });
  const px = im => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
  const A = px(await load(src + '?t=' + Date.now())), Mp = px(await load(mapSrc)), a = MapLocate.gray(A.data, A.width, A.height), m = MapLocate.gray(Mp.data, Mp.width, Mp.height);
  const r = MapLocate.locate(new MapLocate.MapIndex(m, 1), a, { nativeW: a.w, nativeH: a.h, trim: false, minConf: 0.3 });
  const x0 = Math.round(r.cx - a.w / 2), y0 = Math.round(r.cy - a.h / 2);
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0; // correlation where something was built (see-through parts left out)
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { if (!A.data[(y * a.w + x) * 4 + 3]) continue; const u = a.d[y * a.w + x], v = m.d[(y + y0) * m.w + x + x0]; n++; sa += u; sb += v; saa += u * u; sbb += v * v; sab += u * v; }
  return { w: a.w, h: a.h, conf: Math.round((sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n)) * 1000) / 1000, filled: Math.round(n / (a.w * a.h) * 100), x0, y0 };
}'''

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH', '/usr/bin/google-chrome'), headless=True)
    try:
        post('/api/config', {'mapGuide': {'stitch': {'every': 0.3, 'show': True, 'hudTop': 0, 'hudBottom': 0}, 'here': {'enabled': False, 'area': 'auto', 'source': ''}}})
        get(OBS + '/mock/pos?x=200&y=500&hud=0&stretch=0&bars=0')
        page = b.new_page(viewport={'width': 1500, 'height': 1200})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(BASE + '/#overlays'); page.wait_for_timeout(800)
        page.click('#overlay-picker button[data-id=map]')
        page.wait_for_selector('.mst-start')
        page.fill('.mst-name', LABEL)
        page.click('.mst-start')
        page.wait_for_function('() => MapStitch.status().used >= 1', timeout=15000)
        for x in range(260, 861, 60): go(page, x, 500)   # pan right …
        for y in range(470, 349, -30): go(page, 860, y)  # … and up
        st = page.evaluate('MapStitch.status()'); print('built:', {k: st[k] for k in ('state', 'size', 'used', 'frames', 'pos')})
        assert st['state'] == 'run', st
        assert st['size'] == {'w': 660 + 256, 'h': 150 + 224}, st['size']
        assert st['pos'] == {'x': 660, 'y': -150}, st['pos']
        page.eval_on_selector('.mst-prev', 'e => e.closest(".mgui-sec").scrollIntoView()'); page.wait_for_timeout(300)
        assert page.is_visible('.mst-prev') and 'Map 916×374' in page.inner_text('.mst-stat')
        page.click('.mst-pause'); page.wait_for_timeout(200); assert 'Resume' in page.inner_text('.mst-pause'); page.click('.mst-pause')
        page.screenshot(path=os.path.join(SHOTS, 'stitch-building.png'))
        page.click('.mst-save')
        page.wait_for_function('() => !MapStitch.status().on', timeout=15000)
        st = get(BASE + '/api/map'); assert st['map']['label'] == LABEL and st['map']['source'] == 'Yours' and st['visible'], st['map']
        url = st['map']['url']; assert url.startswith('/api/map/own/236-stitch-test-'), url
        m = page.evaluate(MATCH, [BASE + url, MAPIMG]); print('saved map vs the real map:', m)
        assert (m['w'], m['h']) == (916, 374) and m['conf'] > 0.97 and abs(m['x0'] - 200) <= 1 and abs(m['y0'] - 350) <= 1, m
        # 🔎 Find a map lists it as one of yours
        page.click('#mg-all')
        page.wait_for_function('(l) => [...document.querySelectorAll(".mgui-res")].some(b => b.textContent.includes(l) && b.textContent.includes("Yours"))', arg=LABEL, timeout=15000)
        # ➕ Continue building it: found where you are, grows to the right, saved over the same file (same address)
        get(OBS + '/mock/pos?x=500&y=420')
        page.click('.mst-from')
        idx = page.eval_on_selector_all('.mst-from option', '(os, l) => os.find(o => o.textContent === l).value', LABEL)
        page.select_option('.mst-from', idx)
        page.click('.mst-cont')
        page.wait_for_function('() => MapStitch.status().on && MapStitch.status().state === "run" && MapStitch.status().pos', timeout=15000)
        st2 = page.evaluate('MapStitch.status()'); print('continued:', st2['msg'], st2['pos']); assert st2['pos'] == {'x': 300, 'y': 70}, st2['pos']
        for x in range(560, 1081, 65): go(page, x, 420)
        page.click('.mst-save'); page.wait_for_function('() => !MapStitch.status().on', timeout=15000)
        st = get(BASE + '/api/map'); assert st['map']['url'] == url, (st['map'], url)
        m2 = page.evaluate(MATCH, [BASE + url, MAPIMG]); print('continued map:', m2)
        assert (m2['w'], m2['h']) == (1080 - 200 + 256, 374) and m2['conf'] > 0.95 and abs(m2['x0'] - 200) <= 1, m2
        # 📍 you are here on the built map (Test now)
        post('/api/config', {'mapGuide': {'here': {'enabled': True, 'every': 30}}})
        get(OBS + '/mock/pos?x=700&y=400')
        page.reload(); page.wait_for_timeout(800); page.click('#overlay-picker button[data-id=map]'); page.wait_for_selector('#mg-htest')
        page.click('#mg-htest')
        page.wait_for_function('() => /Found you|Not found/.test(document.querySelector(".mgui-htest").textContent)', timeout=20000)
        txt = page.inner_text('.mgui-htest'); print('📍', txt); assert 'Found you' in txt, txt
        page.eval_on_selector('.mst-start', 'e => e.closest(".mgui-sec").scrollIntoView()'); page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(SHOTS, 'stitch-idle.png'))
        assert not errors, errors
        print('ALL OK')
    finally:
        post('/api/config', {'mapGuide': {'here': {'enabled': False}, 'stitch': {'every': 0.7}}})
        b.close()
