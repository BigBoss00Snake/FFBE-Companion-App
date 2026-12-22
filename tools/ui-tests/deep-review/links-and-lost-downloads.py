from common import *
with sync_playwright() as p:
    br,pg=start(p,'official')
    # R1 one failed download, then the page again
    n=[0]
    def h(r):
        n[0]+=1
        r.abort() if n[0]==1 else r.continue_()
    pg.route('**/data/units/100005905.json',h)
    go(pg,'#/unit/100005905'); t1=pg.inner_text('main h1')
    go(pg,'#/about'); go(pg,'#/unit/100005905'); t2=pg.inner_text('main h1')
    ok('R1 page recovers after a failed download','Aileen' in t2,(t1,t2))
    pg.evaluate("location.hash='#/skill/100%'"); pg.wait_for_timeout(2500)
    ok('R2 malformed address', not pg.evaluate("document.querySelector('main').hasAttribute('aria-busy')"), pg.evaluate("document.querySelector('main h1')?.textContent||'blank page'"))
    go(pg,'#/about'); pg.evaluate("location.hash='#/constructor'"); pg.wait_for_timeout(1200)
    ok('R2b #/constructor', 'failed' not in pg.inner_text('main').lower()[:300], pg.evaluate("document.querySelector('main h1')?.textContent||'blank page'"))
    # R9 event link takes over the stage of the last event
    ids=pg.evaluate("""async()=>{const ix=await (await fetch('/games/ffbe/data/team-events.json')).json();const out=[];
      for(const id of Object.keys(ix.rows).filter(x=>!/^(eo|q)-/.test(x)).slice(0,120)){const e=await (await fetch('/games/ffbe/data/team-events/'+id+'.json')).json();if(e.groups.length>2)out.push([id,e.groups.length]);if(out.length>2)break}return out}""")
    A,B=ids[0],ids[1]
    go(pg,f'#/team?ev={A[0]}&d=0'); d1=pg.evaluate("location.hash")
    go(pg,'#/about'); go(pg,f'#/team?ev={B[0]}'); 
    d=pg.evaluate("new URLSearchParams(location.hash.split('?')[1]).get('d')")
    ok('R9 event link opens its own default stage', d==str(B[1]-1), (d,'want',B[1]-1))
    # R10 a shared team link with no event must not bring the reader's own
    go(pg,'#/about'); go(pg,'#/team?u=100005905~7,,,,&goal=story&pool=all')
    h=pg.evaluate("location.hash"); ok('R10 shared link keeps only its own content','ev=' not in h,h)
    # R11 leader slot 1 chosen by hand survives leaving
    r=pg.evaluate("""()=>{const o=JSON.parse(localStorage.getItem('ffbe:team.last'));return Object.keys(o)}"""); 
    go(pg,'#/about'); pg.evaluate("()=>{const k='ffbe:team.last';const o=JSON.parse(localStorage.getItem(k));o.ld=0;localStorage.setItem(k,JSON.stringify(o))}")
    go(pg,'#/team'); ok('R11 leader slot 1 is remembered','ld=0' in pg.evaluate("location.hash"),pg.evaluate("location.hash"))
    br.close()
