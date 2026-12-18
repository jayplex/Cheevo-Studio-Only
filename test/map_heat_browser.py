# 💀🏆 Playwright check for map-heat (run by test/map-heat.test.js with the app already set up: 2 deaths at 25 % / 30 %
# and one unlock at 70 % / 60 % of the map on screen). Checks that the badge and the heat glow sit on those spots of the
# map picture — whole map, then zoomed in (💀 icons with a count) — and the app's 💀🏆 section.
# env: APP_URL, MAP_URL, CHROME. Prints "passed".
import json, os, sys, urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get('APP_URL', 'http://127.0.0.1:4980')
MAP = os.environ.get('MAP_URL', '')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
SHOTS = os.environ.get('HEAT_SHOTS', '')

def post(p, body):
    r = urllib.request.Request(BASE + p, data=json.dumps(body).encode(), headers={'content-type': 'application/json'}, method='POST')
    return json.loads(urllib.request.urlopen(r).read() or b'{}')

def fail(msg):
    print('FAIL:', msg); sys.exit(1)

# Where things are: the picture's shown box, the badge's centre, the canvas' box, and the glow's strength (alpha 0–255)
# at a few spots given in % of the map.
PROBE = '''(spots) => {
  const img = document.querySelector('.mg-img'), r = img.getBoundingClientRect(), cv = document.querySelector('.mh-heat');
  const c = cv && cv.style.display !== 'none' ? cv.getBoundingClientRect() : null;
  const a = [...document.querySelectorAll('.mh-ach')].map(e => { const b = (e.querySelector('img') || e.querySelector('i')).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, t: (e.querySelector('span') || {}).textContent || '' }; });
  const k = [...document.querySelectorAll('.mh-skull')].map(e => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, n: (e.querySelector('b') || {}).textContent || '1' }; });
  let alpha = null;
  if (c) { const g = cv.getContext('2d'); alpha = spots.map(([x, y]) => g.getImageData(Math.min(cv.width - 1, Math.round(x / 100 * cv.width)), Math.min(cv.height - 1, Math.round(y / 100 * cv.height)), 1, 1).data[3]); }
  return { img: { x: r.left, y: r.top, w: r.width, h: r.height }, canvas: c && { x: c.left, y: c.top, w: c.width, h: c.height }, op: cv && cv.style.opacity, badges: a, skulls: k, alpha };
}'''

def near(a, b, tol, what):
    if abs(a - b) > tol: fail(f'{what}: {a:.1f} vs {b:.1f}')

with sync_playwright() as p:
    br = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': 1920, 'height': 1080})
    pg.goto(BASE + '/overlay/map')
    pg.wait_for_function('() => { const i = document.querySelector(".mg-img"); return i && i.naturalWidth > 0 && document.querySelector(".mh-ach") && document.querySelector(".mh-heat") && document.querySelector(".mh-heat").style.display === "block"; }', timeout=20000)
    pg.wait_for_timeout(900)  # the box slides in
    s = pg.evaluate(PROBE, [[25, 30], [70, 60], [5, 95]])
    I = s['img']
    if SHOTS: pg.screenshot(path=SHOTS + '-whole.png')
    # 🏆 the badge sits on 70 % / 60 % of the picture, with its title
    if len(s['badges']) != 1: fail('one badge expected: %r' % s['badges'])
    b = s['badges'][0]
    near(b['x'], I['x'] + .70 * I['w'], 2, 'badge x'); near(b['y'], I['y'] + .60 * I['h'], 2, 'badge y')
    if b['t'] != 'No Hits on Kraid': fail('badge title: %r' % b['t'])
    # 💀 the heat canvas covers the picture exactly, hot at the deaths, clear elsewhere
    C = s['canvas']
    if not C: fail('no heat layer')
    for k in 'xywh': near(C[k], I[k], 1.5, 'heat layer ' + k)
    if s["alpha"][0] < 100: fail('no glow at the deaths: %r' % s['alpha'])
    if s['alpha'][1] > 5 or s['alpha'][2] > 5: fail('glow where nobody died: %r' % s['alpha'])
    if abs(float(s['op']) - 0.8) > 0.01: fail('opacity setting not used: %r' % s['op'])
    if s['skulls']: fail('no 💀 icons on the whole map (auto)')
    # zoomed in on the deaths: 💀 with the count, still on the spot; the glow moves with the picture
    post('/api/map/view', {'x': 25, 'y': 30, 'zoom': 8})
    pg.wait_for_function('() => document.querySelector(".mh-skull")', timeout=8000)
    pg.wait_for_timeout(300)
    s = pg.evaluate(PROBE, [[25, 30]]); I = s['img']; C = s['canvas']
    if SHOTS: pg.screenshot(path=SHOTS + '-zoom.png')
    if len(s['skulls']) != 1 or s['skulls'][0]['n'] != '2': fail('one 💀 with 2 expected: %r' % s['skulls'])
    near(s['skulls'][0]['x'], I['x'] + .25 * I['w'], 3, 'skull x'); near(s['skulls'][0]['y'], I['y'] + .30 * I['h'], 3, 'skull y')
    for k in 'xywh': near(C[k], I[k], 2, 'zoomed heat layer ' + k)
    # a new death on a fresh spot shows up by itself
    post('/api/map/here', {'map': MAP, 'ok': True, 'x': 26, 'y': 31, 'conf': 0.95, 'rect': {'x': 21, 'y': 26, 'w': 10, 'h': 10}})
    post('/api/map/heat-death', {})
    pg.wait_for_function('() => [...document.querySelectorAll(".mh-skull")].reduce((n, e) => n + +((e.querySelector("b") || {}).textContent || 1), 0) === 3', timeout=8000)
    post('/api/map/view', {'x': 50, 'y': 50, 'zoom': 1})
    # the app page: the 💀🏆 section with its stats line
    ctl = br.new_page(viewport={'width': 1500, 'height': 1000})
    ctl.goto(BASE + '/#overlays'); ctl.wait_for_timeout(800)
    ctl.click('#overlay-picker button[data-id=map]')
    ctl.wait_for_function('() => /3<\\/b> deaths on this map/.test((document.querySelector(".mh-stats") || {}).innerHTML || "")', timeout=10000)
    txt = ctl.inner_text('.mh-stats')
    if '1 unlock here' not in txt or 'spot is known' not in txt: fail('stats line: ' + txt)
    if SHOTS:
        ctl.eval_on_selector('.mh-sec', 'e => e.scrollIntoView()'); ctl.wait_for_timeout(300)
        ctl.screenshot(path=SHOTS + '-app.png')
    br.close()
print('passed')
