import json, sys, io, zipfile, time
from playwright.sync_api import sync_playwright
HOST='http://localhost/'
def ok(name, good, info=''): print(('PASS ' if good else 'FAIL ')+name+(' | '+str(info)[:260] if info!='' else ''), flush=True)
def zipsave():
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:
        for n in ('campaign.json','manifest.json'): z.write('/save/'+n,n)
    return b.getvalue()
def start(p, side='offline', browser='chromium', init=None):
    br=getattr(p,browser).launch(); cx=br.new_context(viewport={'width':1536,'height':760}, service_workers='block', bypass_csp=True)
    pg=cx.new_page(); pg.set_default_timeout(25000)
    pg.goto(HOST); pg.wait_for_selector('main h1')
    pg.evaluate("s=>{localStorage.setItem('ffbe:source',JSON.stringify(s));localStorage.setItem('ffbe:offline.split.v2','true')}", side)
    pg.reload(); pg.wait_for_selector('main h1')
    return br,pg
def imp(pg):
    return pg.evaluate("""async b=>{const S=await import('/app/save.js');const u=Uint8Array.from(atob(b),c=>c.charCodeAt(0));
      const r=await S.importSave([new File([u],'s.zip')]);return r.box}""", __import__('base64').b64encode(zipsave()).decode())
def go(pg,h,sel='main h1'):
    pg.evaluate("h=>{location.hash=h}",h); pg.wait_for_function("()=>!document.querySelector('main').hasAttribute('aria-busy')"); pg.wait_for_selector(sel)
