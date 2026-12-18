# 🎯 Target pin / ➰ the way there / ⚠️ missable alarm — real-browser check (tracker edition): the pin is placed by a click on
# the app's map preview, the overlay draws it with the dotted line from 📍 you, the edge arrow + chip, and the ⚠️ card.
# Run the app against the mocks first (RA, OBS on OBS_WS; config obs = the mock), then:  python3 test/map_target_browser.py
# Env: CHEEVO_TEST_URL (default http://127.0.0.1:4966), OBS_WS (4965), CHROME_PATH (/usr/bin/google-chrome), SHOTS (folder for screenshots).
import json, os, urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get('CHEEVO_TEST_URL', 'http://127.0.0.1:4966')
OBS = 'http://127.0.0.1:' + os.environ.get('OBS_WS', '4965')
SHOTS = os.environ.get('SHOTS', '/tmp')

def post(path, body=None):
    r = urllib.request.Request(BASE + path, data=json.dumps(body or {}).encode(), headers={'content-type': 'application/json'}, method='POST')
    try: return json.load(urllib.request.urlopen(r, timeout=30))
    except urllib.error.HTTPError as e: raise Exception(e.read().decode())
def get(url): return json.load(urllib.request.urlopen(url))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH', '/usr/bin/google-chrome'), headless=True)
    try:
        post('/api/config', {'mapGuide': {'autoPan': False, 'here': {'enabled': True, 'every': 1, 'marker': 'pin', 'follow': False, 'trail': False, 'source': ''}, 'target': {'enabled': True, 'route': True, 'edge': True, 'miss': True, 'missSec': 30, 'missPos': 'map'}}})
        get(OBS + '/mock/pos?x=100&y=850&hud=0&stretch=0&bars=0')
        post('/api/map/open', {'url': OBS + '/map.png', 'label': 'Brinstar', 'source': 'Yours'})
        post('/api/map/here-forget'); post('/api/map/target-forget')
        page = b.new_page(viewport={'width': 1920, 'height': 1080})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(BASE + '/overlay/map')
        page.wait_for_function('() => { const h = window.cheevoMap.here(); return h && !h.lost && h.x != null; }', timeout=20000)
        # the app page: pick the achievement, ✋, click the preview → the 🎯 pin
        ctl = b.new_page(viewport={'width': 1500, 'height': 1100})
        cerr = []; ctl.on('pageerror', lambda e: cerr.append(str(e)))
        ctl.goto(BASE + '/#overlays'); ctl.wait_for_timeout(800)
        ctl.click('#overlay-picker button[data-id=map]')
        ctl.wait_for_selector('#mt-place'); ctl.wait_for_timeout(800)
        ctl.select_option('#mt-ach', '1007')
        ctl.click('#mt-place'); ctl.wait_for_timeout(900)
        bb = ctl.query_selector('.mgui-wrap img').bounding_box()
        ctl.mouse.click(bb['x'] + bb['width'] * 0.625, bb['y'] + bb['height'] * 0.41)
        ctl.wait_for_function('() => /Hundred Percent/.test(document.querySelector(".mt-stat").textContent)', timeout=8000)
        ctl.wait_for_selector('.mgui-dots .mt-dot'); ctl.wait_for_selector('.mgui-dots .mt-line')
        st = get(BASE + '/api/map')['target']; print('pin:', st)
        assert st['id'] == 1007 and abs(st['x'] - 62.5) < 1.5 and abs(st['y'] - 41) < 1.5, st
        ctl.eval_on_selector('#mt-place', 'e => e.closest(".mgui-sec").scrollIntoView()'); ctl.wait_for_timeout(400)
        ctl.screenshot(path=os.path.join(SHOTS, 'trk-target-control.png'))
        assert not cerr, cerr
        # the overlay: the pin on its spot, the dotted line from 📍 you
        page.wait_for_function('() => document.querySelector(".mt-route .ln") && document.querySelector(".mt-pin b")', timeout=8000)
        pos = page.evaluate('''() => { const im = document.querySelector('.mg-img').getBoundingClientRect(), b = document.querySelector('.mt-pin .bull').getBoundingClientRect(), T = window.cheevoMap.state().target;
          return { ex: im.left + T.x / 100 * im.width, ey: im.top + T.y / 100 * im.height, bx: b.left + b.width / 2, by: b.top + b.height / 2, label: document.querySelector('.mt-pin b').textContent }; }''')
        assert abs(pos['ex'] - pos['bx']) < 4 and abs(pos['ey'] - pos['by']) < 4 and pos['label'] == '🎯 Hundred Percent', pos
        page.wait_for_timeout(500); page.screenshot(path=os.path.join(SHOTS, 'trk-target-route.png'))
        # close follow: off-screen → the edge arrow and the chip
        post('/api/config', {'mapGuide': {'here': {'follow': True, 'screens': 1.5}}})
        page.wait_for_selector('.mt-edge svg', timeout=8000); page.wait_for_timeout(1200)
        chip = page.inner_text('.mt-chip'); print('chip:', chip)
        assert '→ right' in chip and '↑ up' in chip, chip
        # ⚠️ the missable alarm
        post('/api/map/target-miss-reset')
        post('/api/map/test-follow', {'text': "Samus is in Kraid's Lair"})
        page.wait_for_selector('.mt-miss .it', timeout=8000)
        txt = page.inner_text('.mt-miss'); print('alarm:', txt.replace('\n', ' | '))
        assert 'No Hits on Kraid' in txt, txt
        page.wait_for_timeout(600); page.screenshot(path=os.path.join(SHOTS, 'trk-target-miss.png'))
        assert not errors, errors
        print('ALL OK')
    finally:
        try: post('/api/config', {'mapGuide': {'here': {'enabled': False, 'follow': True, 'screens': 4}, 'autoPan': True}})
        except Exception: pass
        b.close()
