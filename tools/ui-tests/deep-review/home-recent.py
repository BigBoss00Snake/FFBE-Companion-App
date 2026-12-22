from common import *
# espers and vision cards among "Recently viewed" (also in Firefox, wide and phone); no script errors
with sync_playwright() as p:
    for b in ('chromium','firefox'):
        br,pg=start(p,'offline',b); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        ids=pg.evaluate("""async()=>{const g=async f=>Object.keys((await (await fetch('/games/ffbe/data/'+f+'.json')).json()).rows);return [(await g('espers')).slice(0,2),(await g('visioncards')).slice(0,2)]}""")
        for i in ids[0]: go(pg,'#/esper/'+i)
        for i in ids[1]: go(pg,'#/vc/'+i)
        go(pg,'#/home'); n=pg.locator('.start').first.locator('a.tile').count()
        ok(b+' recently viewed shows them', n==4 and not errs,(n,errs))
        for w,h in ((1536,760),(390,844)):
            pg.set_viewport_size({'width':w,'height':h}); pg.wait_for_timeout(500); pg.locator('.start').first.scroll_into_view_if_needed()
            pg.wait_for_timeout(400); pg.screenshot(path=f'/out/home-{b}-{w}.png')
            ok(f'{b} {w} not too wide', pg.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        br.close()
