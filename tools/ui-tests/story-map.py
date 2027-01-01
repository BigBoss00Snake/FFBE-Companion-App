"""Moving about on the story map: drag, wheel, buttons, keyboard, pinch, Back, and spoilers off again.
Usage (ffbe-pw image, on the site's network): python tools/ui-tests/story-map.py [firefox]"""
import sys
from playwright.sync_api import sync_playwright
VER = __import__('json').load(open('site/version.json'))['version']   # so the What's new window stays shut
bad = []
def ok(n, v, info=''):
    print('ok ' if v else 'BAD', n, info if not v else '')
    if not v: bad.append(n)
with sync_playwright() as p:
    ff = 'firefox' in sys.argv
    b = (p.firefox if ff else p.chromium).launch()
    c = b.new_context(viewport={'width': 1536, 'height': 730}, **({} if ff else {'has_touch': True}))
    c.add_init_script("try{localStorage.setItem('ffbe:seenVersion','__VER__');localStorage.setItem('ffbe:src','offline')}catch(e){}".replace('__VER__', VER))
    g = c.new_page(); g.set_default_timeout(8000); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
    g.goto('http://ffbe-companion/#/map'); g.wait_for_timeout(2500)
    if not g.locator('.mp-pin').count(): g.locator('text=/^Exvius Offline$/i').first.click(); g.wait_for_timeout(1500); g.goto('http://ffbe-companion/#/map'); g.wait_for_timeout(1500)
    pin = g.locator('.mp-pin[data-state=part], .mp-pin[data-state=none]').first
    pos = lambda: pin.evaluate("e=>{const r=e.getBoundingClientRect();return [r.x,r.y]}")
    k = lambda: g.evaluate("+getComputedStyle(document.querySelector('.mp-pin').parentElement).getPropertyValue('--k')")
    g.locator('.mp-pin').first.wait_for(); g.wait_for_timeout(700)
    pic = g.locator('.mp-pic'); stage = pic.locator('xpath=ancestor::*[contains(@class,"mp-stage")]').first
    stage.scroll_into_view_if_needed(); bx = stage.bounding_box(); cx, cy = bx['x'] + 120, bx['y'] + 90; url = g.url
    a = pos(); g.mouse.move(cx, cy); g.mouse.down(); g.mouse.move(cx + 40, cy + 30, steps=5); g.mouse.up(); g.wait_for_timeout(200); z = pos()
    ok('drag moves the map', abs(z[0] - a[0]) + abs(z[1] - a[1]) > 15, (a, z)); ok('a drag opens nothing', g.url == url, g.url)
    k0 = k(); y0 = g.evaluate('scrollY'); g.mouse.move(cx, cy); g.mouse.wheel(0, -300); g.wait_for_timeout(300); ok('wheel zooms', k() > k0, (k0, k())); ok('page stays put', g.evaluate('scrollY') == y0)
    btn = stage.locator('xpath=..').locator('button:not(.mp-pin)')
    k1 = k(); g.get_by_role('button', name='Zoom out').click(); g.wait_for_timeout(400); ok('zoom out button', k() < k1, (k1, k()))
    k2 = k(); g.get_by_role('button', name='Zoom in').click(); g.wait_for_timeout(400); ok('zoom in button', k() > k2)
    g.get_by_role('button', name='Show the whole map').click(); g.wait_for_timeout(400); r = pic.bounding_box(); s = stage.bounding_box(); ok('whole map fits', r['width'] <= s['width'] + 2 and r['height'] <= s['height'] + 2, (r, s))
    if not ff:
        k3 = k(); cd = c.new_cdp_session(g); mx, my = s['x'] + s['width'] / 2, s['y'] + s['height'] / 2 - 60
        T = lambda d: [{'x': mx - d, 'y': my, 'id': 1}, {'x': mx + d, 'y': my, 'id': 2}]
        cd.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': T(30)})
        for d in (45, 60, 80, 100): cd.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': T(d)})
        cd.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); g.wait_for_timeout(300); ok('pinch zooms', k() > k3 * 1.3, (k3, k()))
    pin.focus(); g.keyboard.press('Enter'); g.wait_for_timeout(900); ok('Enter opens a pin', g.url != url, g.url); u2 = g.url; n2 = g.locator('.mp-pin').count()
    g.locator('.mp-pin[data-state=part], .mp-pin[data-state=none]').first.click(); g.wait_for_timeout(700); u3 = g.url; ok('a click goes deeper', u3 != u2)
    g.go_back(); g.wait_for_timeout(1200); ok('Back goes up one step', g.url == u2, g.url); ok('and shows that level', g.locator('.mp-pin').count() == n2, (g.locator('.mp-pin').count(), n2))
    g.goto('http://ffbe-companion/#/map'); g.wait_for_timeout(900); far = g.locator('.mp-pin[data-state=far]'); n = far.count(); ok('future places are ???', n > 0 and all('???' in t for t in far.all_inner_texts()))
    html = g.locator('main').inner_html(); ok('no hidden name in the page', 'Olderion' not in html and 'Dirnado' not in html and 'Paladia' not in html)
    g.get_by_role('button', name='Show future places').click(); g.get_by_role('button', name='Keep hidden').click(); g.wait_for_timeout(300); ok('Keep hidden keeps them', g.locator('.mp-pin[data-state=far]').count() == n and 'Paladia' not in g.locator('main').inner_text())
    g.get_by_role('button', name='Show future places').click(); g.get_by_role('button', name='Show spoilers').click(); g.wait_for_timeout(700); ok('spoilers on', 'Paladia' in g.locator('main').inner_text())
    g.get_by_role('button', name='Hide future places').click(); g.wait_for_timeout(700); ok('and off again', 'Paladia' not in g.locator('main').inner_text())
    ok('no errors', not errs, errs); b.close()
print('ALL GOOD' if not bad else f'{len(bad)} BAD: {bad}'); sys.exit(bool(bad))
