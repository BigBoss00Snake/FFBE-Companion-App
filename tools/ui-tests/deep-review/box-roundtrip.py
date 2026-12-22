from common import *
with sync_playwright() as p:
    br,pg=start(p); print(imp(pg))
    r=pg.evaluate("""async()=>{const C=await import('/app/copies.js'),B=await import('/app/box.js');const out={};
      const s=C.saveCopies();const by={};for(const c of s)(by[c.uid]??=[]).push(c);const multi=Object.values(by).filter(l=>l.length>1);out.multi=multi.length;out.save=s.length;
      B.writeBox({v:1,units:{},vcs:{},added:{}});C.copySaveToBox('missing');out.missing=Object.values(B.readBox().units).flat().length;
      B.writeBox({v:1,units:{},vcs:{},added:{}});
      const c=s.find(x=>x.lv&&x.ex)||s.find(x=>x.lv);out.pick=[c.uid,c.f,c.ex,c.lv];
      C.copySaveToBox('linked',[c.key]);C.updateCopy(c.key,x=>{delete x.ex;delete x.lv;delete x.pots});
      C.copySaveToBox('linked',[c.key]);const b=B.readBox().units[c.uid][0];out.after=[b.ex??null,b.lv??null,b.pots??null];C.resetAllSave();
      const up=C.saveCopies().filter(x=>x.up?.length);out.up=up.length;
      return out}""")
    ok('R3 "Add new units" adds every copy of a missing unit', r['missing']==r['save'], (r['missing'],'of',r['save'],'units with 2+ copies',r['multi']))
    ok('R4 update from save clears what the save no longer has', r['after']==[None,None,None], r)
    # R5 export -> import (through the page's own file input)
    pg.evaluate("""async()=>{const C=await import('/app/copies.js'),B=await import('/app/box.js');B.writeBox({v:1,units:{},vcs:{},added:{}});C.copySaveToBox('mirror')}""")
    before=pg.evaluate("localStorage.getItem('ffbe:offline.box')"); bb=json.loads(before)
    pg.evaluate("""()=>localStorage.setItem('ffbe:offline.box',JSON.stringify({v:1,units:{},vcs:{},added:{}}))""")
    go(pg,'#/box'); pg.set_input_files('.boxtools input[type=file]',files=[{'name':'b.json','mimeType':'application/json','buffer':before.encode()}]); pg.wait_for_timeout(2500)
    aa=json.loads(pg.evaluate("localStorage.getItem('ffbe:offline.box')"))
    f=lambda b,k:sum(1 for l in b['units'].values() for c in l if c.get(k))
    for k in ('up','from','id','fid','builds'): ok(f'R5 backup keeps "{k}"', f(bb,k)==f(aa,k),(f(bb,k),f(aa,k)))
    ok('R5 backup keeps every unit',len(bb['units'])==len(aa['units']),(len(bb['units']),len(aa['units']),[u for u in bb['units'] if u not in aa['units']][:6]))
    ids=lambda b:{c.get('id') for l in b['units'].values() for c in l}
    ok('R5 backup keeps copy ids', ids(bb)==ids(aa))
    sz=pg.evaluate("()=>Object.keys(localStorage).map(k=>[k,localStorage[k].length]).sort((a,b)=>b[1]-a[1]).slice(0,6)"); print('SIZES',sz)
    br.close()
