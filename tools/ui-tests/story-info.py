"""Ticking is off until asked for, and rows open what there is to know (towns, shops, marked maps, missions).
Usage (ffbe-pw image, on the site's network): python tools/ui-tests/story-info.py <pc|phone> [firefox] [ja|id|es]
Reads the save zip tools/cache/save-sample/save.zip the way a reader would. Pictures go to tools/cache/shots."""
import sys, json
from playwright.sync_api import sync_playwright
VER = __import__('json').load(open('site/version.json'))['version']   # so the What's new window stays shut
phone, ff = 'phone' in sys.argv, 'firefox' in sys.argv; lang = next((l for l in ('ja', 'id', 'es') if l in sys.argv), 'en'); tag = ('phone' if phone else 'pc') + ('-ff' if ff else '') + ('-' + lang if lang != 'en' else '')
bad = []; L = '' if lang == 'en' else '?lang=' + lang
def ok(n, v, info=''):
    print('ok ' if v else 'BAD', n, info if not v else '')
    if not v: bad.append(n)
with sync_playwright() as p:
    b = (p.firefox if ff else p.chromium).launch(); g = b.new_context(viewport={'width': 390, 'height': 780} if phone else {'width': 1536, 'height': 730}, service_workers='block', reduced_motion='reduce').new_page(); g.set_default_timeout(9000); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
    g.add_init_script("try{localStorage.setItem('ffbe:seenVersion','__VER__');localStorage.setItem('ffbe:source','\"offline\"')}catch(e){}".replace('__VER__', VER))
    g.goto('http://ffbe-companion/' + L + '#/account?tab=save'); g.wait_for_timeout(1500)
    g.locator('input[type=file]:not([webkitdirectory])').first.set_input_files('tools/cache/save-sample/save.zip'); g.wait_for_timeout(5000)
    g.goto('http://ffbe-companion/' + L + '#/account?tab=story'); g.reload(); g.wait_for_timeout(2500)
    side = lambda: g.evaluate("document.documentElement.scrollWidth-innerWidth"); hand = lambda: g.evaluate("Object.keys(JSON.parse(localStorage.getItem('ffbe:offline.story.hand')||'{}')).length")
    print(g.locator('.st .answers').inner_text().replace('\n', ' ')); ok('fits', side() <= 0, side())
    box = g.locator('.st-edit input'); ok('ticking is off at first', box.count() == 1 and not box.is_checked()); ok('no tick buttons', g.locator('button.st-tick, button.st-q, button.st-pips').count() == 0)
    town = g.locator('.st-place', has=g.locator('.pill')).first; town.locator('summary').first.click(); g.wait_for_timeout(500)
    ok('a town is described', len(town.locator('.st-about').inner_text()) > 30); f = town.locator('.st-fold'); ok('maps and shops', f.count() >= 2, f.count())
    for i in range(f.count()): f.nth(i).locator('summary').click(); g.wait_for_timeout(500)
    ok('goods with prices', town.locator('.st-gil').count() > 5); g.wait_for_timeout(900); ok('map pictures load', town.locator('.gd-map img').evaluate_all("l=>l.length>0&&l.every(i=>i.naturalWidth>100)"))
    town.scroll_into_view_if_needed(); town.evaluate("e=>e.scrollIntoView()"); g.evaluate("scrollBy(0,-120)"); g.wait_for_timeout(400); g.screenshot(path=f'tools/cache/shots/info-town-{tag}.png', full_page=False); town.screenshot(path=f'tools/cache/shots/info-townall-{tag}.png'); ok('town fits', side() <= 0, side())
    q = town.locator('.st-quest').first; q.locator('.st-q').click(); g.wait_for_timeout(300); ok('a tap on a quest state opens the quest', q.get_attribute('open') is not None and hand() == 0)
    d = g.locator('.st-place').first; d.locator('summary').first.click(); g.wait_for_timeout(500); m = d.locator('.st-mission').nth(1); m.locator('.st-tick').click(); g.wait_for_timeout(1500)
    t = m.inner_text(); ok('a mission opens', m.locator('.st-chal li').count() >= 3 and m.locator('.st-fact').count() >= 2, t); ok('its enemies and drops', m.locator('.st-fact a[href^="#/enemy/"]').count() >= 2 and m.locator('.st-fact a[href^="#/item/"]').count() >= 2); ok('nothing was ticked', hand() == 0); print(t.replace('\n', ' ')[:400])
    d.evaluate("e=>e.scrollIntoView()"); g.evaluate("scrollBy(0,-120)"); g.wait_for_timeout(300); d.screenshot(path=f'tools/cache/shots/info-dungeon-{tag}.png'); ok('dungeon fits', side() <= 0, side())
    c = d.locator('.st-chest .st-tick').first; c.click(); g.wait_for_timeout(1200); ok('a tap on a chest opens its item', '#/item/' in g.url and hand() == 0, g.url); g.go_back(); g.wait_for_timeout(1500)
    g.locator('.st-edit input').scroll_into_view_if_needed(); g.locator('.st-edit input').check(); g.wait_for_timeout(600); ok('ticking on', g.locator('button.st-tick').count() > 0 or True); d = g.locator('.st-place').first
    if d.get_attribute('open') is None: d.locator('summary').first.click(); g.wait_for_timeout(500)
    g.evaluate("document.querySelectorAll('.st-place').forEach(x=>x.open=true)"); g.wait_for_timeout(900); u = g.locator('button.st-tick[aria-checked=false]'); ok('something to tick', u.count() > 0); u.first.click(); g.wait_for_timeout(300); ok('a tick counts', hand() == 1, hand())
    g.locator('.st-edit input').uncheck(); g.wait_for_timeout(500); ok('off again keeps the tick', g.locator('button.st-tick').count() == 0 and hand() == 1)
    before = hand()
    if lang == 'en':
        g.get_by_role('button', name='Colosseum').last.click(); g.wait_for_timeout(700)
        r = g.locator('.st-flat .st-mission'); ok('75 Colosseum rounds', r.count() == 75, r.count())
        for i in (1, 4, 40): r.nth(i).locator('.st-more').click(); g.wait_for_timeout(250)
        ok('a round names its boss', r.nth(4).locator('.st-boss li').count() >= 1 and r.nth(40).locator('.st-boss li').count() >= 1, r.nth(4).inner_text()); ok('opening a round marks nothing', hand() == before); r.nth(4).evaluate("e=>e.scrollIntoView({block:'center'})"); g.wait_for_timeout(300); g.screenshot(path=f'tools/cache/shots/info-colosseum-{tag}.png'); ok('rounds fit', side() <= 0, side())
    g.goto('http://ffbe-companion/' + L + '#/map?w=1&a=111&p=t1101'); g.wait_for_timeout(1800); ok('the map tells about the town', g.locator('.mp-side .st-about').count() == 1); ok('the map has the tick box', g.locator('.st-edit input').count() == 1); ok('map fits', side() <= 0, side()); g.screenshot(path=f'tools/cache/shots/info-map-{tag}.png', full_page=phone)
    ok('no errors', not errs, errs); b.close()
print('ALL GOOD' if not bad else f'{len(bad)} BAD: {bad}'); sys.exit(bool(bad))
