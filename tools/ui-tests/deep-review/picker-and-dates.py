from common import *
with sync_playwright() as p:
    br,pg=start(p); imp(pg)
    # R13 gear picker: an older, slower search must not replace the newer one
    uid=pg.evaluate("async()=>{const C=await import('/app/copies.js');const B=await import('/app/box.js');B.writeBox({v:1,units:{},vcs:{},added:{}});return C.addBoxCopy('100005905',{f:'7★'})}")
    go(pg,'#/box/100005905?c='+uid); pg.wait_for_selector('.bxu-pick')
    hold=[]; 
    pg.locator('.bxu-pick').first.click(); pg.wait_for_selector('.bxu-plist li')
    pg.wait_for_timeout(1200)
    state={'on':True}
    def rt(r):
        if state['on']: hold.append(r)
        else: r.continue_()
    pg.route('**/data/items/*.json',rt)
    q=pg.locator('dialog.bxu-picker input[type=search]'); q.fill('sword'); pg.wait_for_timeout(400); state['on']=False
    first=len(hold); q.fill('zzzz'); pg.wait_for_timeout(500); a=pg.inner_text('.bxu-plist')
    for r in hold: r.continue_()
    pg.wait_for_timeout(1200); b=pg.inner_text('.bxu-plist'); ok('R13 picker shows the last search',a==b,(first,a[:60],b[:60]))
    pg.evaluate("document.querySelector('dialog').close()")
    # R14 the day of an import is the reader's own day
    br.close(); br=p.chromium.launch(); cx=br.new_context(timezone_id='America/New_York',service_workers='block',bypass_csp=True); pg=cx.new_page(); pg.clock.install(time='2026-12-23T02:30:00Z')
    pg.goto(HOST); pg.wait_for_selector('main h1'); pg.evaluate("()=>{localStorage.setItem('ffbe:source','\"offline\"');localStorage.setItem('ffbe:offline.split.v2','true')}"); pg.reload(); pg.wait_for_selector('main h1'); imp(pg)
    go(pg,'#/account?tab=save'); t=pg.inner_text('main'); i=t.find('Imported '); ok('R14 import date is the local day','22 December' in t[i:i+60],t[i:i+50])
    br.close()
