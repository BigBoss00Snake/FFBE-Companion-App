# the language feature from a reader's side: switching, staying, searching, the other pages
from playwright.sync_api import sync_playwright
B='http://ffbe-companion/'
with sync_playwright() as p:
  for name,w,h in (('firefox',1536,864),('chromium',390,844)):
    b=getattr(p,name).launch();c=b.new_context(viewport={'width':w,'height':h},service_workers='block');g=c.new_page();er=[]
    g.on('pageerror',lambda e:er.append(str(e)[:200]))
    g.goto(B+'#/unit/100000102');g.wait_for_timeout(2500);print(name,'EN title',g.locator('h1').first.inner_text(),'| lang',g.evaluate('document.documentElement.lang'))
    for i,(l,word,q2) in enumerate((('ja','サンダガ','火属性耐性'),('id','Permen','resistansi api'),('es','Poción','resistencia al fuego'))):
      g.locator('.lang-btn').click();g.screenshot(path=f'/t/menu-{w}-{l}.png');g.locator(f'.lang-menu button[lang={l}]').click();g.wait_for_timeout(3000)
      print(' ',l,'kept page',g.evaluate('location.hash'),'title',g.locator('h1').first.inner_text(),'| lang',g.evaluate('document.documentElement.lang'))
      g.reload();g.wait_for_timeout(2500);print('   after reload',g.evaluate('document.documentElement.lang'))
      s=g.locator('header input[type=search]').first;s.fill(word);g.wait_for_timeout(1800);print('   suggestions for',word,':',g.locator('.sg-n').all_inner_texts()[:5]);s.fill('');g.keyboard.press('Escape')
      g.evaluate("location.hash='#/items'");g.wait_for_timeout(2500);x=g.locator('main input[type=search]').first;x.fill(q2);g.wait_for_timeout(1500);print('   items for',q2,':',g.locator('.status-line').first.inner_text()[:120],g.locator('.itile-n').all_inner_texts()[:4])
      g.evaluate("location.hash='#/skills'");g.wait_for_timeout(2500);x=g.locator('main input[type=search]').first;x.fill(word if l=='ja' else 'recupera vit' if l=='es' else 'memulihkan hp');g.wait_for_timeout(1500);print('   skills:',g.locator('.skc-n').all_inner_texts()[:4])
      g.evaluate("location.hash='#/handbook'");g.wait_for_timeout(2000);x=g.locator('.hb-search');x.fill('チェイン' if l=='ja' else 'despertar' if l=='es' else 'kebangkitan');g.wait_for_timeout(900);print('   guides:',g.locator('.hb-results .hb-t').all_inner_texts()[:4])
      g.evaluate("location.hash='#/skill/Thundaga'");g.wait_for_timeout(2000);g.locator('.sk-whob').last.click();g.wait_for_timeout(500);print('   +3 units',g.locator('tr.sk-who:not([hidden]) a').count())
      g.evaluate("location.hash='#/unit/100000102'");g.wait_for_timeout(1500)
    g.locator('.lang-btn').click();g.keyboard.press('ArrowUp');g.keyboard.press('Escape');print(' menu closed by Escape',g.locator('.lang-menu').is_hidden())
    g.locator('.lang-btn').click();g.locator('.lang-menu button[lang=en]').click();g.wait_for_timeout(2500);print(' back to',g.evaluate('document.documentElement.lang'),g.locator('h1').first.inner_text(),'errors',er[:4]);b.close()
