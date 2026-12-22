from common import *
import sys
with sync_playwright() as p:
  for b in ('chromium','firefox'):
    br,pg=start(p,'offline',b); print(b,imp(pg))
    # R6 storage nearly full: is the reader told?
    r=pg.evaluate("""async()=>{const C=await import('/app/copies.js'),B=await import('/app/box.js');
      const used=()=>Object.keys(localStorage).reduce((n,k)=>n+k.length+localStorage[k].length,0);const u0=used();
      B.writeBox({v:1,units:{},vcs:{},added:{}});let pad='x'.repeat(1e6),n=0;try{for(;;n++)localStorage.setItem('pad'+n,pad)}catch{}
      let small=0;try{for(;;small++)localStorage.setItem('q'+small,'x'.repeat(50000))}catch{}
      const r=C.copySaveToBox('mirror');await new Promise(r=>setTimeout(r,300));
      return {u0,said:r.added,stored:Object.values(B.readBox().units).flat().length,toast:document.querySelector('.toast')?.textContent||document.querySelector('dialog')?.textContent||''}}""")
    ok(b+' R6 full storage is said, not hidden', r['stored']==r['said'] or bool(r['toast']), r)
    br.close()
