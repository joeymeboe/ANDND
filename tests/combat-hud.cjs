'use strict';
// COMBAT_UI=1 node tests/local-first-journey.cjs
const assert=require('node:assert/strict');
module.exports=async({page,loaded,ready,errors,trigger})=>{
 const tap=s=>page.tap(s,{timeout:3000});
 async function snap(file){
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
   if(process.env.HUD_SHOTS)await page.screenshot({path:process.env.HUD_SHOTS+'/'+file+'.png'});
   const data=await page.evaluate(()=>({
     same:before===document.querySelector('.rv-board'),offset:fixture.view.frame?.floor?.offset,lens:roomJourney.lens(),frame:Object.keys(fixture.view.frame||{}),lensCount:document.querySelectorAll('.ch-hud').length,
     encounter:fixture.view.encounter,active:fixture.view.actor,pending:!!fixture.view.pending,
     actions:fixture.view.actions.map(a=>a.label).filter(x=>/Withdraw/.test(x)),units:fixture.view.combat?.units?.map(u=>[u.id,u.point]),
     moves:fixture.view.combat?.moves.filter(m=>m.point).length,hud:document.querySelector('.ch-hud')?.innerText,
     count:document.querySelectorAll('.rv-board').length}));
   assert.equal(data.lensCount,Number(data.encounter));
   assert.deepEqual(errors,[]);
   assert(data.same&&data.frame.includes('floor')&&data.frame.includes('orbit')&&data.count===1);
   return data;
 }
 await page.evaluate(()=>{fixture.signal(false);window.before=document.querySelector('.rv-board')});
 const old=await snap('upper-hall');
 await page.evaluate(id=>document.querySelector('#session-action-'+fixture.view.actions.findIndex(a=>a.id===id)).click(),trigger);
 let rev=loaded.revision+2;
 await ready(rev);
 const start=await snap('combat');
 assert.deepEqual(old.lens.slice(0,3),start.lens.slice(0,3));
 assert(start.moves>5&&start.units.every(([,p])=>p));
 await tap('.ch-more');
 assert.doesNotMatch(await page.innerText('.ch-options'),/^Move (?:to |· )/m);
 await tap('.ch-close');
 await tap('.ct-card[data-unit=ally]');
 assert.equal(await page.getAttribute('.ct-card[data-unit=ally]','aria-pressed'),'true');
 await tap('.ct-card[data-unit=guardian]');
 await tap('.ch-main');await page.locator('.ch-pick').filter({hasText:/Shortsword/}).first().tap();await tap('.ct-card[data-unit=guardian]');await ready(++rev);
 let after=await snap('attack');
 if(after.pending){
   await tap(await page.isVisible('.roll-prompt .ar-main')?'.roll-prompt .ar-main':'.ch-options .ar-main');
   await ready(++rev);after=await snap('after-attack');
 }

 if(await page.isVisible('.ch-drawer'))await tap('.ch-close');
 await tap('.gl-slot .gl-outcome');
 assert.match(await page.innerText('.gl-detail .gl-text'),/20/);
 await tap('.gl-detail .gl-close');
 await tap('.gl-shortcut');
 await page.waitForSelector('.gl-history .gl-entry');
 await snap('game-log');
 const list=await page.innerText('.gl-list');
 assert.match(list,/Shortsword/i);
 assert.equal(list.split('You reach Upper hall.').length,2);
 assert.deepEqual(start.lens,after.lens);
 assert.match(list,/hall|Foyer|Portico/i);
 await tap('.gl-history .gl-close');
 await tap('.ch-book');
 await page.waitForSelector('.gl-history .gl-entry');
 assert.equal(await page.innerText('.gl-list'),list);
 await tap('.gl-history .gl-close');
 const [x,y]=await page.evaluate(()=>roomJourney.project([...fixture.view.combat.moves.find(m=>m.point?.[2]===0&&m.point[0]===-.5&&m.point[1]===.5).point.slice(0,2),.02]));
 await page.touchscreen.tap(x,y);
 await ready(++rev);
 const move=await snap('walk');
 if(move.pending){await tap('.ch-options .ar-main');await ready(++rev)}
 const moved=await snap('moved');
 assert.deepEqual(start.lens,moved.lens);
 assert.deepEqual(moved.units.find(([id])=>id==='hero')[1],[-.5,.5,0]);
 // Exercise a held, non-default lens through the automatic enemy turn.
 const client=await page.context().newCDPSession(page);
 const touch=(type,...pts)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],i)=>({x,y,id:i+1}))});
 await touch('touchStart',[120,340]);await touch('touchMove',[159,340]);await touch('touchEnd');
 const rotated=await snap('rotated');
 assert.notDeepEqual(rotated.lens[1],moved.lens[1]);
 assert.deepEqual(rotated.lens[0],moved.lens[0]);
 await touch('touchStart',[130,340],[230,340]);await touch('touchMove',[131,358],[251,358]);await touch('touchEnd');
 await client.detach();
 const zoom=await snap('zoom');
 assert(zoom.lens[0][0]>rotated.lens[0][0]*1.1);
 assert.notDeepEqual(zoom.lens[3],rotated.lens[3]);
 await tap('.ch-end');await ready(++rev);
 if(await page.evaluate(()=>fixture.view.pending)){await tap('.ch-options .ar-main');await ready(++rev)}
 const turn=await snap('next-turn');
 assert.equal(turn.active,'ally');
 assert.equal(await page.getAttribute('.gl-shortcut','data-more'),'+1');
 // A fresh observer can have a different coordinate origin. Compare
 // the physical projection of the same room, not unaligned raw origins.
 const normalized=({lens,offset})=>[...lens.slice(0,3),lens[3].map((v,i)=>Math.round((v-(offset[i]??0))*1e8))];
 assert.deepEqual(normalized(turn),normalized(zoom));
 if(await page.isVisible('.ch-drawer'))await tap('.ch-close');
 await tap('.gl-shortcut');
 await page.waitForSelector('.gl-history .gl-damage');
 await tap('.gl-history .gl-damage');
 assert.match(await page.innerText('.gl-detail .gl-text'),/\d/);
 await snap('damage');
 await tap('.gl-detail .gl-close');await tap('.gl-history .gl-close');
 await tap('.ch-grid');
 assert(await page.evaluate(()=>roomJourney.overhead()));
 await tap('.ch-grid');
 await page.setViewportSize({width:320,height:700});
 const small=await snap('turn-320');
 assert(await page.evaluate(()=>document.querySelector('.ch-sheet').scrollWidth<=320));
 assert(!small.pending);
 await page.setViewportSize({width:390,height:844});
 const leaving=await snap('back-390');
 await tap('.ch-more');
 await page.locator('.ch-options [id^="session-action-"]').filter({hasText:/^Withdraw/}).first().tap({timeout:3500});
 await ready(++rev);
 if((await snap('leaving')).pending){await tap('.ch-options .ar-main');await ready(++rev)}
 const returned=await snap('returned');
 assert(!returned.encounter);
 assert.deepEqual(normalized(leaving),normalized(returned));
 assert.equal(await page.locator('.gl-shortcut').count(),0);
 await tap('.oh-hud [aria-label="Game Log"]');
 await page.waitForSelector('.gl-history .gl-entry');
 assert.match(await page.innerText('.gl-list'),/Shortsword/i);
 await tap('.gl-history .gl-close');
 console.log('PASS · same room canvas, fixed scale and rotation on stairs, same lens through attack, move and withdrawal, both journals, earlier history, roll and post-combat log · revisions',loaded.revision,rev);
 return ready(rev);
};
