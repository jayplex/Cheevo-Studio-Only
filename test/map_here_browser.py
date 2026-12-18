# 📍 You are here — real-browser check: the map overlay grabs frames from the pretend OBS (test/mock-obs.js), finds
# them on the generated test map and puts the marker on the right spot of the map; the app page's "Test now" works.
# Run the app against the mocks first (OBS on OBS_WS, see NOTES.md), then:  python3 test/map_here_browser.py
# Env: CHEEVO_TEST_URL (default http://127.0.0.1:4900), OBS_WS (4908), CHROME_PATH (/usr/bin/google-chrome), SHOTS (folder for screenshots).
import json, os, sys, time, urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get('CHEEVO_TEST_URL', 'http://127.0.0.1:4900')
OBS = 'http://127.0.0.1:' + os.environ.get('OBS_WS', '4908')
SHOTS = os.environ.get('SHOTS', '/tmp')
MAP_W, MAP_H = 1536, 1120

def post(path, body):
    r = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), headers={'content-type': 'application/json'}, method='POST')
    return json.load(urllib.request.urlopen(r))
def get(url):
    return json.load(urllib.request.urlopen(url))

def check_marker(page, x, y, label):
    want = ((x + 128) / MAP_W * 100, (y + 112) / MAP_H * 100)
    page.wait_for_function('([x, y]) => { const h = window.cheevoMap.here(); return h && !h.lost && Math.abs(h.x - x) < 0.6 && Math.abs(h.y - y) < 0.6; }', arg=list(want), timeout=20000)
    page.wait_for_timeout(1600)  # the camera glides to the marker
    pos = page.evaluate('''() => { const im = document.querySelector('.mg-img').getBoundingClientRect(), me = document.querySelector('.mg-me > *').getBoundingClientRect(), v = document.querySelector('.mg-view').getBoundingClientRect(), h = window.cheevoMap.here();
      return { ex: im.left + h.x / 100 * im.width, ey: im.top + h.y / 100 * im.height, mx: me.left + me.width / 2, my: me.top + me.height / 2, inView: me.left > v.left && me.right < v.right && me.top > v.top && me.bottom < v.bottom, conf: h.conf, sw: im.width }; }''')
    # the marker sits on the spot of the map where the frame is (screen pixels of the drawn map)
    assert abs(pos['ex'] - pos['mx']) < 3 and abs(pos['ey'] - pos['my']) < 3, (label, pos)
    real = (pos['mx'] - page.evaluate("document.querySelector('.mg-img').getBoundingClientRect().left")) / pos['sw'] * MAP_W
    assert abs(real - (x + 128)) < 6, (label, real)
    assert pos['inView'], (label, 'marker scrolled out of view', pos)
    assert pos['conf'] > 0.8, (label, pos)
    print('ok', label, pos)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH', '/usr/bin/google-chrome'), headless=True)
    try:
        post('/api/config', {'mapGuide': {'here': {'enabled': True, 'every': 1, 'marker': 'dot', 'trail': True, 'follow': True, 'source': ''}}})
        post('/api/map/open', {'url': OBS + '/map.png', 'label': 'Test map', 'source': 'Yours'})
        post('/api/map/here-forget', {})
        get(OBS + '/mock/pos?x=512&y=448&hud=0&stretch=0&bars=0')
        page = b.new_page(viewport={'width': 1920, 'height': 1080})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(BASE + '/overlay/map')
        check_marker(page, 512, 448, 'first find (whole map)')
        get(OBS + '/mock/pos?x=560&y=470')
        check_marker(page, 560, 470, 'small move (near the last spot)')
        get(OBS + '/mock/pos?x=1100&y=60&stretch=1&bars=1')
        check_marker(page, 1100, 60, 'jump across the map, 4:3 capture with bars')
        page.screenshot(path=os.path.join(SHOTS, 'here-overlay.png'))
        # a picture that isn't on the map: the marker stays (faded) where it was
        post('/api/map/here', {'map': OBS + '/map.png', 'ok': False, 'conf': 0.1})
        page.wait_for_function('() => window.cheevoMap.here().lost === true || document.querySelector(".mg-me.lost")', timeout=5000)
        # styles: emoji, avatar fallback, box
        for m in ['emoji', 'box', 'ring']:
            post('/api/config', {'mapGuide': {'here': {'marker': m}}})
            page.wait_for_function('(m) => document.querySelector(".mg-me." + m)', arg=m, timeout=8000)
        page.screenshot(path=os.path.join(SHOTS, 'here-overlay-ring.png'))
        assert not errors, errors
        # the app page: the overlay preview gives way to the real overlay; Test now shows the frame and the result
        ctl = b.new_page(viewport={'width': 1500, 'height': 1100})
        cerr = []; ctl.on('pageerror', lambda e: cerr.append(str(e)))
        ctl.goto(BASE + '/#overlays'); ctl.wait_for_timeout(800)
        ctl.click('#overlay-picker button[data-id=map]')
        ctl.wait_for_selector('#mg-htest')
        ctl.click('#mg-htest')
        ctl.wait_for_function('() => /Found you|Not found/.test(document.querySelector(".mgui-htest").textContent)', timeout=20000)
        txt = ctl.inner_text('.mgui-htest'); print('test now:', txt)
        assert 'Found you' in txt, txt
        assert ctl.eval_on_selector('.mgui-hframe', 'i => i.naturalWidth') == 320
        opts = ctl.eval_on_selector_all('#mg-hsrc option', 'os => os.map(o => o.textContent)')
        assert any('RetroArch' in o for o in opts) and 'now: RetroArch' in opts[0], opts
        ctl.eval_on_selector('#mg-htest', 'e => e.closest(".mgui-sec").scrollIntoView()')
        ctl.wait_for_timeout(500)
        ctl.screenshot(path=os.path.join(SHOTS, 'here-control.png'))
        assert ctl.query_selector('.mgui-dots i.k-me'), 'marker on the app preview'
        assert not cerr, cerr
        # only the OBS overlay was given frames while it was open (the app page and the preview waited)
        print('ALL OK')
    finally:
        post('/api/config', {'mapGuide': {'here': {'enabled': False, 'marker': 'dot'}}})
        b.close()
