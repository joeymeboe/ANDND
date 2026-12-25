'use strict';
// HARVEST_UI=1 node tests/local-first-journey.cjs
const assert=require('node:assert/strict');
module.exports=async({page,loaded,ready,trigger})=>{
 const tap=s=>page.tap(s,{timeout:3000});
 await page.evaluate(()=>fixture.signal(false));
 await page.evaluate(id=>document.querySelector('#session-action-'+fixture.view.actions.findIndex(a=>a.id===id)).click(),trigger);
 let rev=loaded.revision+2;
 await ready(rev);
 const before=await page.evaluate(()=>fixture.view.combat.units.find(u=>u.id==='guardian').hp);
 await tap('.ch-main');
 const harvest=page.locator('.ch-pick').filter({hasText:'Soul Harvest'});
 assert.equal(await harvest.count(),1);
 const aim=async()=>{
   await harvest.tap({timeout:2000});
   const costs=page.locator('.ch-specific button').filter({hasText:/psi/});
   assert.equal(await costs.count(),2);
   await costs.filter({hasText:'2 psi'}).tap({timeout:2000});
   assert(await page.isVisible('.ct-card.ch-legal[data-unit=guardian]'));
 };
 await aim();await tap('.ch-cancel');
 assert.equal(await page.evaluate(()=>fixture.view.revision),rev);
 await tap('.ch-main');await aim();
 await tap('.ct-card[data-unit=guardian]');await ready(++rev);
 if(await page.evaluate(()=>fixture.view.pending)){
   await tap(await page.isVisible('.roll-prompt .ar-main')?'.roll-prompt .ar-main':'.ch-options .ar-main');
   await ready(++rev);
 }
 const v=await page.evaluate(()=>fixture.view);
 assert.equal(before-v.combat.units.find(u=>u.id==='guardian').hp,14);
 assert.equal(v.sheet.counters.find(x=>x.id==='psi').left,2);
 assert(v.combat.unavailable.some(x=>x.name==='Soul Harvest'&&x.reason==='Action spent.'));
 console.log('PASS · cancel, two costs, armor target, 14 damage, 2 psi, spent reason');
 return ready(rev);
};
