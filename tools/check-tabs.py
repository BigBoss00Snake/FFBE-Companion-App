"""Presses tabs, chips, steps and menus and watches the page frame by frame: what jumps and comes back, a picture that goes
blank or is built anew, a pressed button that slides away. Run by check.mjs tabs, on tools/cache/check-tabs.json.

Read after each paint (a message sent from requestAnimationFrame), so only what could be seen counts. Panels off the screen
are left out: browsers settle their heights later (content-visibility).
ONLY=firefox-1536 (or another browser-width): that part alone, so parts can run side by side. STILL=1: with reduced motion.
BOUNCE=1: fold-outs overshoot on purpose: the check must report them.
OLD=<folder>: serves those files in place of the site's app files, to see that the check still finds an old fault.
"""
import json, os, sys
from playwright.sync_api import sync_playwright

LIST = json.load(open('/c/check-tabs.json', encoding='utf-8'))
HOST = 'http://localhost/'
SEL = 'main button[aria-pressed], main [role=tab], main summary, main .bxu-step, main select'
# at most four of a group; nothing that adds, removes or folds
PICK = """(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent && !e.matches('.morechip, .fav, .more-btn')
  && !/new copy|new build|favou?rite|clear|remove|delete/i.test(e.textContent + (e.getAttribute('aria-label') || ''))
  && [...e.parentElement.children].filter(x => x.tagName === e.tagName).indexOf(e) < 4))"""
REC = """async ([sel, k]) => {
  const pick = PICK, el = pick(sel)[k]; if (!el) return null;
  el.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 350));
  const txt = el.textContent.trim().slice(0, 24), same = () => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && e.textContent.trim().slice(0, 24) === txt);
  const nth = same().indexOf(el), y0 = el.getBoundingClientRect().top, sum = el.tagName === 'SUMMARY';
  const pic = () => document.querySelector('main .hero-stage > :not(.pic-next) .anim-fig img, main .es-stage > img:not(.pic-next)'), stand = p => p?.closest('.anim-slot')?.querySelector('.ustand')?.outerHTML;
  const look = () => {
    const o = { page: document.documentElement.scrollHeight };
    const put = (n, e) => { const r = e.getBoundingClientRect(); o[n] = r.top < innerHeight && r.bottom > 0 ? [r.left, r.top, r.width].map(Math.round) : null; };
    document.querySelectorAll('main h1, main .sec').forEach((e, i) => { if (e.offsetParent) put((e.querySelector('h2') || e).textContent.trim().slice(0, 24) + '#' + i, e); });
    const p = pic(); if (p) o.picture = [p.getBoundingClientRect().width, p.getBoundingClientRect().height, p.complete && p.naturalWidth ? 1000 : 0].map(Math.round);
    return o; };
  const p0 = pic(), s0 = stand(p0), F = [look()], t0 = performance.now();
  if (el.tagName === 'SELECT') { el.selectedIndex = (el.selectedIndex + 1) % el.options.length; el.dispatchEvent(new Event('change', { bubbles: true })); } else el.click();
  while (performance.now() - t0 < 1300) { await new Promise(r => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); })); F.push(look()); }
  const A = F[0], B = F.at(-1), out = [], near = (x, y) => !x || !y || x.every((v, i) => Math.abs(v - y[i]) <= 3);
  // a fold-out slides open (app.css ::details-content): what is below may travel, but only one way and never past its end
  const turns = (F, n, a, b) => { let last = a; return a && b && F.find(f => { const v = f[n]; if (!v) return false; const bad = v.some((x, i) => { const d = Math.sign(b[i] - a[i]); return Math.abs(b[i] - a[i]) <= 3 ? Math.abs(x - a[i]) > 3 : (x - last[i]) * d < -3 || (x - b[i]) * d > 3 || (x - a[i]) * d < -3; }); last = v; return bad; }); };
  if (F.some(f => f.page < Math.min(A.page, B.page) * .9)) out.push(`the page shrank to ${Math.min(...F.map(f => f.page))} and grew back (${A.page} > ${B.page})`);
  for (const n of Object.keys(A)) if (n !== 'page' && n in B) { const m = F.find(f => f[n] && !near(f[n], A[n]) && !near(f[n], B[n])) && (sum ? turns(F, n, A[n], B[n]) : F.find(f => f[n] && !near(f[n], A[n]) && !near(f[n], B[n]))); if (m && A[n] && B[n]) out.push(`${n.split('#')[0]}: ${A[n]} > ${m[n]} > ${B[n]}`); }
  const now = el.isConnected ? el : same()[nth], end = scrollY + innerHeight > document.documentElement.scrollHeight - 3; // at the page's end there is nothing to hold it with
  if (!sum && !end && now && Math.abs(now.getBoundingClientRect().top - y0) > 3) out.push(`the button moved ${Math.round(y0)} > ${Math.round(now.getBoundingClientRect().top)}`);
  const p1 = pic(); if (p0 && p1 && p0 !== p1 && p0.src === p1.src && s0 === stand(p1)) out.push('the same picture was built anew');
  return [txt, out]; }""".replace('PICK', PICK)

old, bad, pressed, n = os.environ.get('OLD'), [], 0, 0
with sync_playwright() as p:
    for name in ('firefox', 'chromium'):
        br = getattr(p, name).launch()
        for w, hgt in ((1536, 864), (390, 844)):
            if os.environ.get('ONLY', f'{name}-{w}') != f'{name}-{w}': continue
            pg = br.new_context(viewport={'width': w, 'height': hgt}, service_workers='block', reduced_motion='reduce' if os.environ.get('STILL') else 'no-preference').new_page()  # its cache would answer before route()
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
            if old:
                def serve(route):
                    f = '/old/' + route.request.url.split('?')[0].split('/')[-1]
                    route.fulfill(path=f, content_type='text/javascript') if os.path.exists(f) else route.continue_()
                pg.route('**/app/*.js*', serve)
            pg.goto(HOST); pg.wait_for_timeout(900)
            for x in LIST:
                pg.evaluate("s => localStorage.setItem('ffbe:source', JSON.stringify(s))", x['side'])
                def go():
                    global n
                    n += 1
                    pg.goto(f"{HOST}?t={n}#/{x['route']}"); pg.wait_for_timeout(1500)
                    ok = pg.locator('dialog[open] button', has_text='Got it')
                    if ok.count(): ok.first.click()
                    add = pg.locator('main button', has_text='to my box') if x['route'].startswith('box/') else None
                    if add and add.count() and 'is not in your box' in pg.locator('main').inner_text(): add.first.click(); pg.wait_for_timeout(900)
                go()
                if os.environ.get('BOUNCE'): pg.add_style_tag(content='details:not(.cp-reg)[open]::details-content{transition:block-size .4s linear(0, 1.6 50%, 1), content-visibility .4s allow-discrete !important}')
                if x['route'].startswith('box/') and not x.get('two'): # a second copy, at another star
                    x2 = pg.locator('main .bxu-copyset .morechip'); x2.click(); pg.wait_for_timeout(600); pg.locator('#bld-star .chip').first.click(); pg.wait_for_timeout(800)
                for k in range(24):
                    try:
                        if pg.locator('dialog[open]').count(): pg.keyboard.press('Escape')
                        v = pg.evaluate(REC, [SEL, k])
                    except Exception as e:
                        bad.append((name, w, x['route'], k, str(e)[:120])); go(); continue
                    if not v: break
                    pressed += 1
                    if v[1]: bad.append((name, w, x['route'], v[0], '; '.join(v[1])[:260]))
                    if x['route'].split('?')[0] not in pg.url: go()
            if errs: bad.append((name, w, 'errors', errs[:3]))
            pg.close()
        br.close()
for b in bad[:60]: print('  ', *b, sep=' | ')
print(f'{pressed} presses, {len(bad)} that jump')
sys.exit(1 if bad else 0)
