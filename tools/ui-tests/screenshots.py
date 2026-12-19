import sys
from playwright.sync_api import sync_playwright
B='http://ffbe-companion/'
with sync_playwright() as p:
  for name,w,h in (('firefox',1536,864),('chromium',390,844)):
    b=getattr(p,name).launch()
    for l in sys.argv[1].split(','):
      c=b.new_context(viewport={'width':w,'height':h},service_workers='block');g=c.new_page();er=[]
      g.on('pageerror',lambda e:er.append(str(e)[:160]))
      g.goto(f'{B}?lang={l}');g.evaluate(f"localStorage.setItem('lang','{l}')");g.wait_for_timeout(2500)
      for n,r in (('home','#/'),('unit','#/unit/100000102'),('skill','#/skill/Thundaga'),('skills','#/skills'),('hb','#/handbook/chaining'),('team','#/team'),('item','#/item/e301000100')):
        if len(sys.argv)>2 and n not in sys.argv[2].split(','): continue
        g.evaluate('r=>{location.hash=r}',r);g.wait_for_timeout(2200)
        g.screenshot(path=f'/t/l-{l}-{w}-{n}.png')
      print(l,name,er[:3]);c.close()
    b.close()
