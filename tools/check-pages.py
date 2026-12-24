"""Opens the pages tools/check.mjs asks for (tools/cache/check-pages.json) and says which ones go wrong.

A plain entry { kind, side, route }: on a computer (1536x695) and a phone (390x844): errors, "failed to load", "isn't here",
undefined / NaN / [object Object] in the text, pictures that don't load, a page wider than the screen.
An entry with "drop" (and "of"): the record's file is answered without that field (of every entry of the list "of"), then
with null in it; the page must still come up.
Run by check.mjs in the ffbe-pw image, inside the ffbe-companion container's network.
"""
import re
import json, sys
from playwright.sync_api import sync_playwright

L = json.load(open('/c/check-pages.json', encoding='utf-8'))
HOST = 'http://localhost/'
bad, n = [], 0
LOOK = """() => {
  const m = document.querySelector('main'), t = m ? m.innerText : '', o = [];
  if (!m || !m.querySelector('h1')) o.push('no title');
  if (/This page failed to load/.test(t)) o.push('failed: ' + t.slice(0, 160).replace(/\\n/g, ' '));
  if (/That page isn.t here/i.test(t)) o.push('not here');
  const w = t.match(/.{0,30}(\\bundefined\\b|\\bNaN\\b|\\[object \\w+\\]).{0,20}/); if (w) o.push('text: ' + w[0]);
  if (document.documentElement.scrollWidth > innerWidth) o.push('wider than the screen');
  const p = [...m.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth && i.getAttribute('src')).map(i => i.getAttribute('src')); if (p.length) o.push('picture ' + p[0]);
  return o; }"""


def cut(body, drop, of, null, inside=None):  # inside: the record's id, in a file that holds many (tools/groups.mjs)
    d = json.loads(body)
    at = [d[inside] if inside else d]
    for step in (of or '').split('.') if of else []:  # a list's entries, an object inside, or an object in every entry
        at = [y for x in at if isinstance(x, dict) for y in (x.get(step) if isinstance(x.get(step), list) else [x.get(step)])]
    for x in at:
        if isinstance(x, dict):
            if null:
                x[drop] = None
            else:
                x.pop(drop, None)
    return json.dumps(d)


with sync_playwright() as p:
    br = p.chromium.launch()
    for w, h in ((390, 844),) if any('drop' in x for x in L) else ((1536, 695), (390, 844)):
        for side in ('official', 'offline'):
            todo = [x for x in L if x['side'] == side]
            if not todo:
                continue
            cx = br.new_context(viewport={'width': w, 'height': h}, service_workers='block')
            pg = cx.new_page()
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
            pg.on('response', lambda r: errs.append(f'{r.status} {r.url[-70:]}') if r.status >= 400 and not (r.status == 404 and re.search(r'/data/(battles|team-events)/', r.url)) else None)  # an event may have no battles or team file: load() gives null
            pg.goto(HOST)
            pg.wait_for_selector('main h1')
            pg.evaluate("s => { localStorage.setItem('ffbe:source', JSON.stringify(s)); localStorage.setItem('ffbe:seen.version', '\"9\"'); }", side)
            for x in todo:
                for null in (False, True) if 'drop' in x else (None,):
                    n += 1
                    errs.clear()
                    if 'drop' in x:
                        used = []

                        def answer(route):
                            r = route.fetch()
                            route.fulfill(response=r, body=cut(r.text(), x['drop'], x.get('of'), null, x.get('inside')))
                            used.append(1)
                        pg.route('**/' + x['file'], answer)
                    out = []
                    if x.get('box'):  # two units in My Box, as the app stores them
                        pg.evaluate("""s => localStorage.setItem('ffbe:' + (s === 'offline' ? 'offline.' : '') + 'box', JSON.stringify({ v: 1, units: { 100000102: [{ f: '6★' }], 216000207: [{ f: 'NV', ex: 1 }, { f: 'NV+' }] }, vcs: {}, added: {} }))""", side)
                    try:
                        pg.goto(f'{HOST}?n={n}#/{x["route"]}')
                        # (wait_for_function would be stopped by the app's own content security policy: no eval)
                        for _ in range(120):
                            if pg.evaluate("() => !!document.querySelector('main h1') && document.querySelector('main').getAttribute('aria-busy') !== 'true'"):
                                break
                            pg.wait_for_timeout(100)
                        pg.wait_for_timeout(120 if 'drop' in x else 450)
                        out = pg.evaluate(LOOK)
                    except Exception as e:
                        out = ['did not come up: ' + str(e).split('\n')[0][:120]]
                    out += list(dict.fromkeys(errs))[:2]
                    if x.get('expect') and not any(x['expect'].lower() in t.lower() for t in [pg.evaluate("() => document.querySelector('main')?.innerText || ''")]):
                        out.append('does not show ' + x['expect'])
                    if 'drop' in x:
                        pg.unroute('**/' + x['file'])
                        if not used:
                            out.append('the page never read ' + x['file'] + ': this proves nothing')
                        out = [o for o in out if o != 'wider than the screen']
                    if out:
                        bad.append((x['kind'], side, w, x['route'], (f'without {x.get("of", "")}{" › " if x.get("of") else ""}{x["drop"]}' + (' (null)' if null else '')) if 'drop' in x else '', out))
            cx.close()
    br.close()
print(f'{n} pages opened, {len(bad)} with a problem')
same = {}  # the same trouble on many pages: once, with the pages it is on
for kind, side, w, route, what, out in bad:
    same.setdefault((kind, ' | '.join(out)), []).append(f'{side} {w} #/{route} {what}'.strip())
for (kind, out), on in sorted(same.items(), key=lambda x: -len(x[1]))[:40]:
    print(f'  {len(on)} x {kind}: {out[:300]}\n      ' + '\n      '.join(on[:6]))
sys.exit(1 if bad else 0)
