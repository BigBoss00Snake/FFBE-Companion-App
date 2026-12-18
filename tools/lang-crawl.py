# lang-crawl.py: opens every kind of page in a language, presses what opens more text, and lists the texts still in English
# (owner, 2026-12-18). Run in the Playwright image on the app's Docker network (see README, "Languages").
#   python lang-crawl.py <ja|id> <out.json> [shots folder]
import json, sys
from playwright.sync_api import sync_playwright
lang, out, shots = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else None)
B = 'http://ffbe-companion/'
def first(d, n, step=1):
    r = []
    for k in d:
        r.append(k)
    return [r[i * max(1, len(r) // n)] for i in range(min(n, len(r)))]
with sync_playwright() as p:
    b = p.firefox.launch(); c = b.new_context(viewport={'width': 1536, 'height': 864}, service_workers='block'); g = c.new_page(); errs = []
    g.on('pageerror', lambda e: errs.append([g.url, str(e)[:200]]))
    g.goto(f'{B}?lang={lang}&trlog=1'); g.wait_for_timeout(2500)
    g.evaluate(f"localStorage.setItem('lang','{lang}')")
    # a box with a build, so My Box and the Team Builder show everything they can say
    g.evaluate("""() => { const b = { v: 1, units: { '100043607': [{ id: 'z1', f: 'NV+', builds: [{ n: 'Build 1', eq: { 1: '311002000' }, en: { 1: ['451010', '100170', '417030'] } }], b: 0 }], '100000102': [{ id: 'z2', f: '6★', builds: [{ n: 'Build 1', eq: { 1: '302005100' }, mat: ['504101080'] }], b: 0 }] }, vcs: {}, added: {} }; for (const k of ['ffbe:box', 'ffbe:offline.box']) localStorage.setItem(k, JSON.stringify(b)); }""")
    J = lambda u: g.evaluate("async u => (await fetch('games/ffbe/data/' + u)).json()", u)
    ids = lambda u, n: first(list(J(u)['rows'].keys()), n)
    nav = g.evaluate("[...document.querySelectorAll('a[href^=\"#/\"]')].map(a => a.getAttribute('href'))")
    skills = [r[0] for r in J('skills.json')['rows']]
    hb = [x['id'] for x in J('handbook.json')['guides']]
    routes = list(dict.fromkeys(['#/'] + nav + ['#/unit/' + x for x in ids('units.json', 14)] + ['#/item/' + x for x in ids('items.json', 24)]
      + ['#/skill/' + g.evaluate('encodeURIComponent', skills[i * len(skills) // 8]) for i in range(8)] + ['#/skill/Thundaga', '#/box/100043607', '#/box/100000102', '#/account', '#/collection'] + ['#/handbook/' + x for x in hb]))
    misses = {}; seen = {}
    for mode in ('official', 'offline'):
        if mode == 'offline':
            g.goto(f'{B}?trlog=1#/'); g.wait_for_timeout(1200); g.locator('.mode-btn').last.click(); g.wait_for_timeout(1500)
        todo = list(routes); done = set()
        while todo and len(done) < 120:
            r = todo.pop(0)
            if r in done: continue
            done.add(r); g.evaluate('r => { location.hash = r }', r); g.wait_for_timeout(700)
            # pages linked from here, a few of each kind
            for a in g.evaluate("[...document.querySelectorAll('main a[href^=\"#/\"]')].map(a => a.getAttribute('href'))"):
                kind = a.split('/')[1] if '/' in a else a
                if a not in done and a not in todo and seen.get((mode, kind), 0) < 7: seen[(mode, kind)] = seen.get((mode, kind), 0) + 1; todo.append(a)
            g.evaluate("""() => { document.querySelectorAll('main details:not([open])').forEach(d => d.open = true);
              [...document.querySelectorAll('main [role=tab], main button.chip, main .seg button')].slice(0, 14).forEach(x => { try { x.click() } catch {} }) }"""); g.wait_for_timeout(350)
            if g.locator('main button[aria-haspopup="dialog"], main .filt-btn').count():
                try: g.locator('main button[aria-haspopup="dialog"], main .filt-btn').first.click(timeout=800); g.wait_for_timeout(300); g.keyboard.press('Escape')
                except Exception: pass
            over = g.evaluate('document.documentElement.scrollWidth - innerWidth')
            if over > 1: errs.append([g.url, f'page wider than the window by {over}'])
            for t, n in g.evaluate('window.trMisses()'): misses.setdefault(t, [0, r]); misses[t][0] = max(misses[t][0], n)
        print(mode, len(done), 'pages')
    json.dump({'misses': misses, 'errors': errs}, open(out, 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    print(lang, len(misses), 'texts without a translation;', len(errs), 'errors', errs[:6]); b.close()
