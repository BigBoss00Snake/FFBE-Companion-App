# search-typos.py: every search box with misspelt and wrongly spaced names, in the browser (2026-12-31).
#   docker run --rm --network finalfantasybraveexviuscompanionapp_default -v "<project>:/work" -w /work ffbe-pw python tools/ui-tests/search-typos.py <pc|phone> [firefox]
import sys, os
from playwright.sync_api import sync_playwright
SIZE = sys.argv[1]; FX = 'firefox' in sys.argv; OUT = 'tools/cache/ui-search'; os.makedirs(OUT, exist_ok=True); BASE = 'http://ffbe-companion/'
W = {'pc': (1536, 864), 'phone': (390, 844)}[SIZE]; bad = []
PAGES = [('units', 'darkfina', 'Dark Fina'), ('units', 'laswell', 'Lasswell'), ('items', 'genjiglove', 'Genji Glove'), ('items', 'excaliber', 'Excalibur'), ('items', 'fire resistence', None), ('visioncards', 'bahamutt', 'Bahamut'),
  ('skills', 'dualweild', 'Dual Wield'), ('skills', 'curraja', 'Curaja'), ('bestiary', 'behemot h', 'Behemoth'), ('events', 'hallowen', 'Halloween'), ('banners', 'seabreze', 'Seabreeze'), ('tiers', 'sefiroth', 'Sephiroth'), ('handbook', 'chainning', None)]
with sync_playwright() as p:
  b = (p.firefox if FX else p.chromium).launch(); c = b.new_context(viewport={'width': W[0], 'height': W[1]}, service_workers='block'); pg = c.new_page()
  pg.on('pageerror', lambda e: bad.append(f'{pg.url}: {e}'))
  pg.goto(BASE); pg.wait_for_selector('main .search-in')
  for q, want in [('darkfina', 'Dark Fina'), ('dark fnia', 'Dark Fina'), ('ex calibur', 'Excalibur'), ('sefiroth', 'Sephiroth')]:
    pg.fill('main .search-in', ''); pg.locator('main .search-in').first.press_sequentially(q, delay=30); pg.wait_for_timeout(1200 if q == 'darkfina' else 500)
    first = pg.locator('main .suggest .sg-n').first.inner_text(timeout=8000)
    if want not in first: bad.append(f'home "{q}": first is {first}')
    if q == 'dark fnia': pg.screenshot(path=f'{OUT}/{SIZE}-home.png')
  pg.goto(f'{BASE}#/search?q=dark%20fnia'); pg.wait_for_selector('.sgroup'); print(pg.locator('main .status-line').first.inner_text())
  for route, q, want in PAGES:
    pg.goto(f'{BASE}#/{route}'); pg.wait_for_timeout(900); box = pg.locator('main input[type=search]').first
    try: box.wait_for(timeout=10000)
    except Exception: bad.append(f'{route}: no search box'); continue
    box.fill(q); pg.wait_for_timeout(1500); t = pg.evaluate("document.querySelector('main').textContent + [...document.querySelectorAll('main img, main a')].map(x => (x.alt || '') + ' ' + (x.getAttribute('aria-label') || x.title || '')).join(' ')"); 
    line = next((l for l in pg.inner_text('main').split('\n') if ' of ' in l), ''); print(route, q, '|', line)
    if (want and want.lower() not in t.lower()) or line.startswith('0 of') or 'No enemy matches' in t: bad.append(f'{route} "{q}": no {want}; {line}')
    if pg.evaluate('document.documentElement.scrollWidth > innerWidth + 1'): bad.append(f'{route}: wider than the screen')
    if q in ('darkfina', 'genjiglove'): pg.screenshot(path=f'{OUT}/{SIZE}-{route}.png')
    box.fill('')
  b.close()
print('PROBLEMS:' if bad else 'search boxes: all good', *bad, sep='\n  ')
