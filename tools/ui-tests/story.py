"""The story tracker and map with a real save: python tools/ui-tests/story.py <pc|phone> [firefox] [lang]
Needs a save export (campaign.json and manifest.json) in tools/cache/save-sample. Pictures go to tools/cache/shots."""
import sys, json
from playwright.sync_api import sync_playwright
VER = __import__('json').load(open('site/version.json'))['version']   # so the What's new window stays shut
size = sys.argv[1] if len(sys.argv) > 1 else 'pc'
ff, lang = 'firefox' in sys.argv, next((a for a in sys.argv[2:] if a in ('ja', 'id', 'es')), 'en')
H, bad, errs = 'http://ffbe-companion/', [], []
def ok(name, v, got=''):
    print(('ok  ' if v else 'BAD ') + name, got if not v else '')
    if not v: bad.append(name)
with sync_playwright() as p:
    b = (p.firefox if ff else p.chromium).launch()
    c = b.new_context(viewport={'width': 1536, 'height': 730} if size == 'pc' else {'width': 390, 'height': 780}, service_workers='block', reduced_motion='reduce', **({} if ff or size == 'pc' else {'has_touch': True, 'is_mobile': True}))
    c.add_init_script("localStorage.setItem('ffbe:source','\"offline\"');localStorage.setItem('ffbe:seenVersion','__VER__')".replace('__VER__', VER))
    g = c.new_page(); g.set_default_timeout(6000); g.on('pageerror', lambda e: errs.append(str(e)) if 'localStorage' not in str(e) else None); g.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Cross-Origin-Opener' not in m.text else None)
    L = f'?lang={lang}' if lang != 'en' else ''
    shot = lambda n, full=False: g.screenshot(path=f'tools/cache/shots/{n}-{size}{"-ff" if ff else ""}{"-" + lang if lang != "en" else ""}.png', full_page=full)
    def go(h):
        g.goto('about:blank'); g.goto(H + L + h); g.wait_for_selector('main h1', timeout=20000); g.wait_for_timeout(900)
        for x in g.query_selector_all('dialog[open] button'): x.click(); break
    side = lambda: g.evaluate("document.documentElement.scrollWidth - innerWidth")
    # without a save: everything can be ticked by hand, only the first place is open
    go('#/account?tab=story'); ok('no save: tracker shows', g.locator('.st-place').count() == 1, g.locator('.st-place').count())
    ok('no save: later seasons hidden', g.locator('.cp-worlds .chip', has_text='???').count() == 5, g.locator('.cp-worlds').inner_text())
    go('#/account?tab=save'); g.locator('input[type=file]:not([webkitdirectory])').first.wait_for(state='attached')
    g.locator('input[type=file]').nth(1).evaluate("e => { e.removeAttribute('webkitdirectory'); e.multiple = true }"); g.locator('input[type=file]').nth(1).set_input_files(['tools/cache/save-sample/campaign.json', 'tools/cache/save-sample/manifest.json'], timeout=20000); g.wait_for_timeout(3500)
    acc = json.loads(g.evaluate("localStorage.getItem('ffbe:offline.account')") or 'null'); ok('save read', bool(acc and acc.get('story')))
    go('#/account?tab=story'); print(g.locator('.st .answers').inner_text().replace('\n', ' ')); shot('story', True); ok('story fits', side() <= 0, side())
    S = json.load(open('site/games/ffbe/data/story.json')); C = json.load(open('site/games/ffbe/data/campaign.json'))
    text = g.locator('main').inner_text()
    ok('no spoiler names', not any(w['name'] in text for w in C['worlds'][1:6]), [w['name'] for w in C['worlds'][1:6] if w['name'] in text])
    if lang == 'en':
        for q, want in [('Bleeder', 'Bleeder of the Pack'), ('mitra', 'Town of Mitra')]:
            g.fill('.st-find input', q); g.wait_for_timeout(500); ok(f'find {q}', want in g.locator('.st-out').inner_text())
        g.fill('.st-find input', 'Hess'); g.wait_for_timeout(500); ok('a hidden place is not found', 'Hess' not in g.locator('.st-out').inner_text()); g.fill('.st-find input', ''); g.wait_for_timeout(400)
    for i in range(1, 8):
        g.locator('.st .fg-chips').first.locator('.chip').nth(i).click(); g.wait_for_timeout(250); n = g.locator('.st-out .st-row, .st-out .st-place').count(); ok(f'list {i}', n > 0, n); ok(f'list {i} fits', side() <= 0, side())
        if i == 4: shot('boxes')
    g.locator('.st .fg-chips').first.locator('.chip').first.click(); g.wait_for_timeout(300)
    d = g.locator('.st-place').nth(1); d.locator('summary').first.click(); g.wait_for_timeout(300); d.scroll_into_view_if_needed()
    if d.locator('.st-quest').count(): d.locator('.st-quest > summary .st-n').first.click(); g.wait_for_timeout(200)
    shot('place')
    g.locator('.st-edit input').check(); g.wait_for_timeout(500); t = g.locator('.st-chest .st-tick[aria-checked=false]')
    if not t.count(): g.evaluate("document.querySelectorAll('.st-place').forEach(d=>d.open=true)"); g.wait_for_timeout(500)
    ok('a chest to tick', t.count() > 0)
    if t.count(): t.first.click(); g.wait_for_timeout(200); ok('ticked by hand', len(json.loads(g.evaluate("localStorage.getItem('ffbe:offline.story.hand')"))) == 1)
    # the map
    go('#/map'); shot('map-world'); ok('map fits', side() <= 0, side()); print('world pins', g.locator('.mp-pin').all_inner_texts())
    g.locator('.mp-pin').first.click(); g.wait_for_timeout(600); shot('map-region'); print('region pins', g.locator('.mp-pin').all_inner_texts())
    g.locator('.mp-pin').first.click(); g.wait_for_timeout(800); shot('map-area'); print('area pins', len(g.locator('.mp-pin').all()))
    go('#/map?w=1&a=111&p=t1101'); shot('map-place', True); ok('place shown', g.locator('.mp-side .st-sec, .st-alldone').count() > 0); ok('map place fits', side() <= 0, side())
    far = g.locator('.cp-worlds .chip', has_text='???'); n0 = far.count(); far.first.click(); g.wait_for_timeout(200); ok('hidden season stays hidden', '???' in g.locator('.mp-h').inner_text())
    g.locator('.st-spoil').first.click(); g.wait_for_timeout(300); dlg = g.locator('dialog[open]'); ok('warning asked', dlg.count() == 1); shot('spoil-ask'); dlg.locator('button').first.click(); g.wait_for_timeout(300); ok('refused: still hidden', g.locator('.cp-worlds .chip', has_text='???').count() == n0)
    g.locator('.st-spoil').first.click(); g.wait_for_timeout(300); g.locator('dialog[open] button.gold').click(); g.wait_for_timeout(700); ok('accepted: names shown', g.locator('.cp-worlds .chip', has_text='???').count() == 0)
    broken = []
    if size == 'pc' and not ff and lang == 'en': # every map: picture there, each pin on it
        for w in C['worlds']:
            for r in w['regions']:
                for s in r['subs']:
                    if 'area_' + s['id'] not in S['maps']: continue
                    g.evaluate("h => { location.hash = h }", f"#/map?w={w['id']}&a={s['id']}"); g.wait_for_timeout(160)
                    try: g.wait_for_function("k => { const i = document.querySelector('.mp-pic'); return i && i.src.includes(k + '.webp') && i.complete && i.naturalWidth > 0 }", arg='area_' + s['id'], timeout=6000)
                    except Exception: broken.append(s['id'])
        ok('every area map opens', not broken, broken)
    go('#/map?w=3'); shot('map-spoil')
    g.locator('.st-spoil').first.click(); g.wait_for_timeout(300); ok('hidden again', g.locator('.cp-worlds .chip', has_text='???').count() == n0)
    ok('no page errors', not errs, errs[:5]); b.close()
print('ALL GOOD' if not bad else f'{len(bad)} BAD: {bad}')
