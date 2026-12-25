// Run via node tests/production-access22.cjs --turn. Reuse the signed artifact loader.
'use strict';
const assert=require('node:assert/strict');
module.exports=async function turn(p,url,profiles,problems){
 const cdp=await p.context().newCDPSession(p);
 const board=()=>p.evaluate(()=>AreaUI.vault.current.board);
 const focus=()=>p.evaluate(()=>{let e=document.activeElement;while(e.shadowRoot?.activeElement)e=e.shadowRoot.activeElement;return e.dataset.tac||e.dataset.do||e.id||e.localName});
 const back=()=>p.evaluate(()=>window.briarBack());
 const check=(ok,text)=>{if(!ok){problems.push(text);console.log('GAP',text)}};
 const turns=[];
 await p.addInitScript(()=>{
   const original=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=1832,a):original(a);
 });
 for(const large of [false,true]){
   const action=async selector=>{
     const loc=p.locator(selector).first();
     if(!large)return loc.tap();
     await loc.focus();await p.keyboard.press('Enter');
   };
   const tac=id=>action('[data-tac="'+id+'"]');
   const row='[data-do=spell][data-id=magic-missile]';
   const text=large?'large, keyboard':'default, tap';
   const aim=async()=>{
     await tac('spells');await action(row);
     await action('[data-do=cast]');await action('.t-field .sq-cell[data-unit=guardian]');
     await p.waitForFunction(()=>!!AreaUI.vault.current.board.battle.aim?.targets?.length);
   };
   async function sizes([width,height,insets,cut],keyboard=false){
     if(keyboard)height-=cut;
     await p.setViewportSize({width,height});
     await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
     await p.waitForFunction(([w,h,top])=>innerWidth===w&&innerHeight===h&&parseInt(getComputedStyle(document.querySelector('#tactics')).paddingTop,10)===top,[width,height,insets.top]);
     await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   }
   async function measure(title,selector,editing=false){
     for(const profile of profiles){
       for(const keyboard of editing?[false,true]:[false]){
         await sizes(profile,keyboard);
         const b=await p.evaluate(([selector,safe])=>{
           const root=document.querySelector('.t-overlay>div')?.shadowRoot||document;
           const nodes=[...root.querySelectorAll(selector)].filter(x=>x.getBoundingClientRect().width);
           const issues=[],visible=[];
           for(const el of nodes){
             el.scrollIntoView({block:'center',behavior:'instant'});
             const key=el.id||el.dataset.tac||el.dataset.id||el.dataset.do||el.dataset.dm||el.className;
             const r=el.getBoundingClientRect(),pt=root.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
             visible.push(r);
             if(!el.contains(pt))issues.push(key+' center obscured');
             const clearance=[r.left-safe.left,r.top-safe.top,innerWidth-safe.right-r.right,innerHeight-safe.bottom-r.bottom].map(Math.floor);
             if(Math.min(...clearance)<0)issues.push(key+' inset l/t/r/b '+clearance.join('/'));
             if(el.scrollWidth>el.clientWidth+1||el.tagName==='BUTTON'&&el.scrollHeight>el.clientHeight+1)issues.push(key+' overflow');
           }
           return {view:[innerWidth,innerHeight],count:visible.length,top:Math.floor(Math.min(...visible.map(r=>r.top))),
             bottom:Math.ceil(Math.max(...visible.map(r=>r.bottom))),issues};
         },[selector,profile[2]]);
         assert(b.count>0);
         const desc=[text,title,b.view.join('×'),b.count+' controls','y '+b.top+'–'+b.bottom].join(' ');
         if(b.issues.length)check(false,desc+' '+b.issues.join(', '));
         else console.log('PASS',desc);
       }
     }
     await sizes(profiles[0]);
   }
   if(large)await p.evaluate(()=>localStorage.clear());
   await p.goto(url+'?turn='+(large?1:0));
   for(const id of ['beginQuest','pause','adventures'])await p.locator('#'+id).tap();
   if(large)for(const id of ['areaLibraryMenu','areaLarge','areaBack'])await p.locator('#'+id).tap();
   assert.equal(await p.evaluate(()=>AreaUI.vault.data.large),large);
   await p.locator('#beacon').tap();await p.locator('[data-sq=engage]').tap();
   await p.waitForFunction(()=>AreaUI.vault.current.board.battle?.active==='hero');
   const before=await board();await p.reload();await p.waitForSelector('[data-tac=spells]');
   assert.deepEqual(await board(),before);
   assert.equal(await p.evaluate(()=>AreaUI.vault.data.muted),true);
   const turnLabel=await p.locator('.t-title').ariaSnapshot();
   assert.match(turnLabel,/Your turn/);
   console.log('AX',text,'turn',turnLabel.trim().replace(/\s+/g,' '));
   await tac('ask');await p.locator('#sqText').fill('Check the available actions.');
   await measure('battle ask','.sq-dm button,.sq-dm textarea',true);
   await back();assert.deepEqual(await board(),before);
   const ask=await focus();
   await tac('items');await p.waitForSelector('.t-drawer');
   await p.evaluate(()=>Promise.all(document.querySelector('.t-drawer').getAnimations().map(a=>a.finished)));
   await measure('items','.t-drawer button');
   const items=await p.locator('.t-drawer').ariaSnapshot();
   assert.match(items,/potion/i);
   await back();assert.deepEqual(await board(),before);
   const item=await focus();
   await tac('spells');await action(row);await p.waitForSelector('[data-do=cast]');
   const spell=await p.getByRole('dialog',{name:'Magic Missile'}).ariaSnapshot();
   assert.match(spell,/Spend one slot/);
   await measure('slot selection','[role=dialog] button');
   await back();await p.waitForSelector(row);const spellRow=await focus();
   await back();assert.deepEqual(await board(),before);
   const caster=await focus();
   console.log('TRACE',text,'Back focus after Ask, Items, spell choice, spell list',[ask,item,spellRow,caster]);
   for(const [expected,actual] of [['ask',ask],['items',item],['spell',spellRow],['spells',caster]])
     check(expected===actual,text+' Back from '+expected+' landed on '+actual);
   await aim();const first=await board();
   await measure('target and cost','.t-prompt,.t-row button');
   const target=await p.locator('.t-prompt').innerText();assert.match(target,/Lv 1/);
   const cost=await p.locator('.t-prompt').ariaSnapshot();
   assert.match(cost,/Lv 1/);
   console.log('AX',text,'cost',cost.trim().replace(/\s+/g,' '));
   await tac('cancel');const cancelled=await board();
   assert.deepEqual(cancelled.actors,before.actors);assert.equal(cancelled.battle.active,before.battle.active);
   assert(!cancelled.battle.aim);assert.deepEqual(cancelled.battle.rolls,before.battle.rolls);
   await aim();const reopened=await board();
   assert.deepEqual(reopened.battle.aim,first.battle.aim);
   assert.equal(await p.locator('.t-prompt').innerText(),target);
   await tac('confirm');const cast=await board();
   assert.equal(cast.actors.hero.slots[0],before.actors.hero.slots[0]-1);
   await tac('end');const end=await board();
   turns.push({cast,end});
   console.log('PASS',text,'revisions',...[before,first,cancelled,reopened,cast,end].map(b=>b.revision),
     'same aim and cost, one slot spent, next actor',end.battle?.active);
 }
 assert.deepEqual(turns[0],turns[1]);
 console.log('PASS keyboard and tap turns identical including target, hit points, rolls and positions.');
};
