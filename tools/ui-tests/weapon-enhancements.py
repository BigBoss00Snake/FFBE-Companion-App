# the Team Builder's pop-up, a build over its limit, swapping the weapon, and the other languages
from playwright.sync_api import sync_playwright
B='http://ffbe-companion/'
BOX={'v':1,'units':{'100000102':[{'id':'t2','f':'6★','builds':[{'n':'Over','eq':{'1':'302005100'},'en':{'1':['914051','100080','916043']},'mat':['504101080']}],'b':0}]},'vcs':{},'added':{'u:100000102':1}}
with sync_playwright() as p:
  for name,w,h in (('firefox',1536,864),('chromium',390,844)):
    b=getattr(p,name).launch();c=b.new_context(viewport={'width':w,'height':h},service_workers='block');g=c.new_page();er=[]
    g.on('pageerror',lambda e:er.append(str(e)[:300]))
    g.goto(B);g.wait_for_timeout(1500);g.evaluate("b=>localStorage.setItem('ffbe:box',JSON.stringify(b))",BOX)
    g.goto(B+'#/team');g.reload();g.wait_for_timeout(3500)
    g.locator('.tslot').first.click();g.wait_for_timeout(1200);g.locator('.tpick button, .tpick [role=button]').first.click();g.wait_for_timeout(1500)
    g.locator('.tslot').first.click();g.wait_for_timeout(2500)
    d=g.locator('dialog.tsheet');print(name,'popup enh rows',d.locator('.bld-enh').all_inner_texts(),'caps',d.locator('.cap-tbl tbody tr').nth(2).inner_text().replace('\n',' '))
    d.locator('.bld-enh').first.scroll_into_view_if_needed();g.wait_for_timeout(300);g.screenshot(path=f'/t/e-team-{w}.png')
    d.locator('.cap-tbl').scroll_into_view_if_needed();g.wait_for_timeout(300);g.screenshot(path=f'/t/e-team2-{w}.png')
    # its x takes the weapon off, and the enhancements with it
    n=d.locator('.bld-enh').count();d.locator('li.has-enh .copy-x').first.click();g.wait_for_timeout(1500);print(' after x',n,'->',d.locator('.bld-enh').count())
    g.goto(B+'#/box/100000102');g.reload();g.wait_for_timeout(3000);g.screenshot(path=f'/t/e-rain-{w}.png',full_page=True)
    print(' overflow',g.evaluate('document.documentElement.scrollWidth-innerWidth'),'errors',er[:3])
    for l in ('ja','id'):
      g.goto(f'{B}?lang={l}&trlog=1#/box/100000102');g.evaluate(f"localStorage.setItem('lang','{l}')");g.reload();g.wait_for_timeout(3500);g.locator('.bld-enh .morechip').first.click();g.wait_for_timeout(700);g.keyboard.press('Escape')
      if w>1000: print(l,[t for t,n in g.evaluate('trMisses()') if len(t)>3][:70])
    b.close()
