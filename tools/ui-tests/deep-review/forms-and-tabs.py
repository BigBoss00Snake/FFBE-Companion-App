from common import *
with sync_playwright() as p:
    br,pg=start(p); imp(pg)
    u=pg.evaluate("""async()=>{const C=await import('/app/copies.js'),B=await import('/app/box.js'),U=await import('/app/units.js');B.writeBox({v:1,units:{},vcs:{},added:{}});
      const ui=await U.unitIndex();for(const c of C.saveCopies()){const r=ui.byId.get(c.uid);if(!r||!c.fid||c.uid.startsWith('eo-'))continue;const f=B.formsFor(r.rarity,r.maxRarity);const o=f.find(x=>x!==c.f&&!x.startsWith('NV'));if(o&&f.includes(c.f)){C.copySaveToBox('linked',[c.key]);return [c.uid,c.key,c.f,o]}}}""")
    print(u); star=u[3]
    go(pg,'#/unit/'+u[0]); pg.click('.boxbtn'); pg.wait_for_selector('dialog.boxdlg .copy-forms')
    pg.locator('.copy-forms button',has_text=star).first.click()
    c=pg.evaluate("u=>JSON.parse(localStorage.getItem('ffbe:offline.box')).units[u][0]",u[0]); ok('R7 editor: new star drops old form id','fid' not in c,(c.get('f'),c.get('fid')))
    pg.evaluate("document.querySelector('dialog').close()")
    go(pg,'#/account?tab=save')
    pg.route('**/data/units/*.json',lambda r:(time.sleep(.02),r.continue_()))
    pg.evaluate("""()=>{const b=t=>[...document.querySelectorAll('.cp-tab')].find(x=>x.textContent.trim()===t);b('Party').click();b('Records').click()}""")
    pg.wait_for_timeout(5000)
    sel=pg.inner_text('.cp-tab[aria-selected=true]'); ok('R12 last pressed Account tab stays',sel.strip().lower()=='records',(sel,pg.evaluate('location.hash')))
    pg.unroute('**/data/units/*.json'); go(pg,'#/about')
    tier=u[2].replace('★','') if '★' in u[2] else 'NV0'
    pg.evaluate("""async([uid,key,f,o,t])=>{const C=await import('/app/copies.js');const c=C.getCopy(key);
      localStorage.setItem('ffbe:offline.team.last',JSON.stringify({u:uid+'~'+t+',,,,',pool:'save',ff:'0'}));
      localStorage.setItem('ffbe:offline.team.party',JSON.stringify({i:9,sign:'x'}));localStorage.removeItem('ffbe:offline.team.fromSave');
      localStorage.setItem('ffbe:offline.team.loadout',JSON.stringify([{id:uid,src:'save',ck:key,cp:{f:c.f,fid:c.fid,lv:c.lv},builds:c.builds,b:0}]))}""",u+[tier])
    go(pg,'#/team'); pg.locator('.tslot').first.click(); pg.wait_for_selector('.tsheet .bld')
    pg.locator('.tsheet [aria-label="Star"] button',has_text=star).click(); pg.wait_for_timeout(900)
    pg.locator('.tsheet-foot button',has_text='Save to the unit').click()
    e=pg.evaluate("k=>JSON.parse(localStorage.getItem('ffbe:offline.save.edits'))[k.slice(2)]",u[1]); ok('R8 save to unit: star and form agree', e['f']==star and not e.get('fid'),(e['f'],e.get('fid')))
    # event tests again on this server
    br.close()
