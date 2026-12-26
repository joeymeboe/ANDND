'use strict';
// Drive the signed-client HTML through the ordinary synthetic local-first bridge.
const assert=require('node:assert/strict');
module.exports=async function({page,loaded,ready,errors}){
 page.setDefaultTimeout(4500);
 const shot=async name=>{if(process.env.HUD_SHOTS)await page.screenshot({path:process.env.HUD_SHOTS+'/'+name+'.png'})};
 const tap=async k=>page.locator('[data-oh="'+k+'"]').tap();
 const overlay=page.locator('.oh-panel');
 const pose=()=>page.evaluate(()=>{
   const b=document.querySelector('.rv-board').getBoundingClientRect();
   return [b.x,b.y,b.width,b.height,...roomJourney.project([8,2,0])];
 });
 const table=async()=>{
   const [x,y]=await page.evaluate(()=>{
     const f=fixture.view.frame;
     const point=f.orbit.points[f.portals[f.picks.find(g=>g.label==='Dining table').portals[0]].point];
     return roomJourney.project(point.map((n,j)=>n+(f.floor.offset[j]||0)));
   });
   await page.touchscreen.tap(x,y);
   await shot('table');
   await overlay.waitFor();
   assert.equal(await overlay.getAttribute('aria-label'),'Dining table');
 };
 try{
   if(process.env.MARKER_UI==='1'){
     await page.evaluate(()=>fixture.signal(false));
     assert.equal(await page.evaluate(()=>roomJourney.markers()),0);
     await tap('eye');
     const silver=await page.evaluate(()=>{
       const f=fixture.view.frame,points=f.orbit.points,actor=points[f.actors[0]];
       const distance=p=>Math.hypot(...[0,1].map(i=>Math.floor(points[p.point][i])-Math.floor(actor[i])));
       const shown=f.portals.filter(p=>p.at!==null||distance(p)<=3);
       const pins=roomJourney.markerCenters(),i=shown.findIndex(p=>p.label==='Take silverware');
       return {count:pins.length,expected:shown.length,at:pins[i],distance:i>=0&&distance(shown[i])};
     });
     assert.equal(silver.count,silver.expected);
     assert(silver.distance>1&&silver.distance<=3&&silver.at,JSON.stringify(silver));
     await shot('dining');
     await page.touchscreen.tap(...silver.at);
     await overlay.waitFor();
     assert.equal(await overlay.getAttribute('aria-label'),'Dining table');
     await shot('silverware');
     await overlay.locator('.oh-row').filter({hasText:'Take silverware'}).tap();
     await ready(loaded.revision+1);
     assert.equal(await page.evaluate(()=>roomJourney.markers()),silver.count-1);
     assert(!await page.evaluate(()=>fixture.view.actions.some(a=>a.label==='Take silverware')));
     await tap('eye');assert.equal(await page.evaluate(()=>roomJourney.markers()),0);
     assert(!errors.length&&!await page.evaluate(()=>fixture.forbidden));
     console.log('Silverware marker from entry, targeted pickup, removal and eye toggle passed',silver.distance);
     return;
   }
   if(process.env.OBJECT_MENU!=='walk'){
     await shot('enter');
     for(const [width,height] of [[320,674],[412,828],[390,844]]){
       await page.setViewportSize({width,height});
       await page.waitForFunction(([w,h])=>{
         const b=document.querySelector('.rv-board');return b?.width===w&&b.height===h;
       },[width,height]);
       const before=await pose();
       assert.deepEqual(before.slice(0,4),[0,0,width,height]);
       const controls=await page.evaluate(()=>[...document.querySelectorAll('.oh-hud button:not([hidden]),.cm-trigger')]
         .filter(n=>n.getClientRects().length).map(n=>{const b=n.getBoundingClientRect();return [n.dataset.oh||'map',b.x,b.y,b.width,b.height]}));
       for(const [name,x,y,w,h] of controls){
         assert(w>=44&&h>=44&&x>=0&&y>=0&&x+w<=width&&y+h<=height,[name,x,y,w,h].join(' '));
         if(!['all','stop'].includes(name))assert(x+w/2>=width/2,[name,x,y,w,h].join(' '));
       }
       await shot('idle-'+width);
       await tap('all');
       const expected=await page.evaluate(()=>fixture.view.actions.filter(a=>['take','check','inspect'].includes(a.verb)).map(a=>a.label));
       assert.equal(expected.length,6);
       assert.equal(await page.locator('[data-oh=all] b').innerText(),String(expected.length));
       assert.deepEqual(await overlay.locator('.oh-row span').evaluateAll(rows=>rows.map(r=>r.firstChild.textContent)),expected);
       await shot('all-'+width);
       await tap('close');
       await table();
       assert.deepEqual((await overlay.locator('.oh-row span').evaluateAll(rows=>rows.map(r=>r.firstChild.textContent))).sort(),['Take crystalware','Take silverware']);
       await shot('object-'+width);
       assert.deepEqual(await pose(),before);
       await page.evaluate(()=>window.briarBack());
       assert.equal(await overlay.count(),0);
     }
   }
   const back=()=>page.evaluate(()=>window.briarBack());
   const pick=async label=>overlay.locator('.oh-row').filter({hasText:label}).first().tap();
   const live=()=>page.evaluate(()=>({n:fixture.view.revision,place:fixture.view.place,actor:fixture.view.actor,
     pending:!!fixture.view.pending,actions:fixture.view.actions.map(a=>a.label),signal:fixture.local,forbidden:fixture.forbidden}));
   const all=async label=>{await tap('all');await pick(label)};
   const openSheet=async index=>{
     const before=await live();
     const name=await page.evaluate(i=>i?fixture.view.other:fixture.view.name,index);
     await page.locator('.oh-portrait').nth(index).tap();
     await page.waitForFunction(i=>CampaignApp.screen===(i?'sessionCompanionSheet':'sessionJournal'),index);
     assert.equal(await page.locator('.cp-member h2').textContent(),name);
     assert.equal(await page.getByRole('button',{name:'Character sheet',exact:true}).count(),0);
     assert.equal(await page.locator('#session-inventory').count(),1);
     assert.deepEqual(await live(),before);
   };
   const order=async label=>{
     await openSheet(1);
     await page.locator('.cp-party-orders button').filter({hasText:label}).tap();
   };
   const travel=async label=>{
     await page.tap('.cm-trigger');
     await page.locator('button.cm-route[title*="'+label+'"]').tap();
   };
   const settle=async n=>{
     const v=await ready(n);
     await page.locator('.oh-hud .rv-stop').waitFor({state:'attached'});
     return v;
   };
   const start=await live();
   assert.deepEqual(start.signal,['resume']);
   if(process.env.OBJECT_MENU==='walk'){
     await tap('camera');
     assert.equal(await page.locator('[data-oh=camera]').getAttribute('data-mode'),'free');
     await page.evaluate(()=>fixture.signal(false));
     const fixed=await pose();
     await table();

     const go=()=>page.touchscreen.tap(target.x,target.y);
     const floor=await page.evaluate(()=>roomJourney.project([8.14,2.5,0]));
     await page.touchscreen.tap(...floor);
     assert.equal(await overlay.count(),0);
     assert.deepEqual((await live()).signal,['resume']);
     const target=await page.evaluate(()=>roomJourney.candidates(false,[3.5,2.5],.31)[0]||roomJourney.candidates(false,[3.5,1.5],.31)[0]);
     assert(target);
     await go();
     await page.locator('.oh-walking .oh-stop').waitFor();
     const slot=await page.locator('.oh-stop').boundingBox();
     assert.deepEqual(await pose(),fixed);
     await page.touchscreen.tap(slot.x+slot.width/2,slot.y+slot.height/2);
     await page.waitForFunction(()=>!document.querySelector('.oh-walking')&&fixture.local.includes('walk')&&roomJourney.centered());
     const from=await live();
     assert(from.n<start.n+target.points.length);
     assert.deepEqual(await pose(),fixed);
     console.log('floor dismissal and Stop OK',from.n-start.n,target.points.length);
     const left=await page.evaluate(()=>roomJourney.candidates(false,[3.5,2.5],.31)[0]||roomJourney.candidates(false,[3.5,1.5],.31)[0]);
     await page.touchscreen.tap(left.x,left.y);
     const landed=await settle(from.n+left.points.length);
     assert.deepEqual(await pose(),fixed);
     assert.equal(landed.local.at(-1),'walk');
     await tap('camera');
     await page.locator('[data-oh="camera"][data-mode="follow"]').waitFor();
     // From a distant square, the approach can cost more than one step.
     // Measure the authorized route *before* tapping and require one crossing.
     const through=async(label,destination,from)=>{
       const steps=await page.evaluate(label=>{
         const v=fixture.view,entry=v.actions.filter(a=>a.verb==='go'&&a.label.endsWith(label));
         return entry.length===1&&v.frame.floor.passages.find(p=>p.id===entry[0].id)?.path.length;
       },label);
       assert(Number.isInteger(steps)&&steps>0,'Missing unique authorized passage');
       await travel(label);
       const next=await settle(from.revision+steps+1);
       assert.equal((await live()).place,destination);
       return next;
     };
     const hall=await through('Return · Main hall','Main hall',landed);
     const returned=await through('Dining room','Dining room',hall);
     assert.equal(await page.locator('[data-oh=camera]').getAttribute('data-mode'),'follow');
     console.log('walk and Follow round trip OK');
     await order('Keep with me');
     await settle(returned.revision+1);
     await order('Control');
     await settle(returned.revision+2);
     assert.notEqual((await live()).actor,start.actor);
     await shot('party');
     assert(!errors.length);
     console.log('companion and switch OK');
     return;
   }
   for(const mode of ['free','follow','sticky']){
     await tap('camera');
     assert.equal(await page.locator('[data-oh=camera]').getAttribute('data-mode'),mode);
     assert(!await overlay.isVisible());
   }
   for(const key of ['book','powers','menu']){
     const panel=key==='book'?page.getByRole('dialog',{name:'Game Log',exact:true}):overlay;
     await tap(key);await panel.waitFor();
     if(key==='book')await panel.locator('[aria-label="Campaign events"]').waitFor();
     assert(!/undefined|\[object Object\]/.test(await panel.innerText()));
     if(key==='menu')assert(await overlay.locator('.scene-settings').isVisible());
     await back();
     await panel.waitFor({state:'hidden'});
     assert.equal(await page.evaluate(()=>document.activeElement.dataset.oh),key);
   }
   const sheet=async()=>{
     const before=await live();
     const member=await page.evaluate(()=>({name:fixture.view.other,role:fixture.view.companion?.role,active:fixture.view.name}));
     await openSheet(1);
     const details=await page.locator('.ar-inner').innerText();
     assert(details.includes(member.name)&&details.toLowerCase().includes(member.role.toLowerCase()+' · level'));
     assert(details.includes(member.active+' remains in control'));
     assert(!details.includes('undefined')&&!details.includes('[object Object]'));
     assert.equal(await page.locator('#session-sheet-level,#session-inventory button').count(),0);
     await shot('sheet-'+before.actor);await back();
     await page.locator('.oh-portrait').last().waitFor();
     assert.equal(await overlay.count(),0);
     assert.equal(await page.evaluate(()=>document.activeElement.dataset.index),'1');
     assert.deepEqual(await live(),before);
   };
   const visible=async (enabled,overhead)=>{
     assert.equal(await page.locator('[data-oh=eye]').getAttribute('aria-pressed'),String(enabled));
     const switcher=page.locator('[data-oh=view]');
     assert.equal(await switcher.getAttribute('data-target'),overhead?'angled':'top-down');
     assert.equal(await switcher.locator('svg').count(),1);
     assert.match(await switcher.getAttribute('aria-label'),overhead?/angled/i:/top-down/i);
     assert.deepEqual(await page.evaluate(()=>[roomJourney.markers()>0,roomJourney.overhead()]),[enabled,overhead]);
   };
   await sheet();
   const inventory=page.locator('#session-inventory');
   await tap('bag');
   assert(await inventory.getByText('Light a candle').isVisible());
   await back();await settle(start.n);
   await visible(false,false);
   await tap('eye');await visible(true,false);
   const angle=await pose();
   await tap('view');await visible(true,true);
   await shot('top-down');await tap('view');await visible(true,false);
   assert.deepEqual(await pose(),angle);
   await page.setViewportSize({width:736,height:360});
   await page.evaluate(()=>document.getElementById('areaRoot').classList.add('ar-large'));
   await tap('all');await overlay.locator('.oh-row').last().scrollIntoViewIfNeeded();
   await shot('large-landscape');await back();
   await page.evaluate(()=>document.getElementById('areaRoot').classList.remove('ar-large'));
   await page.setViewportSize({width:390,height:844});
   await page.evaluate(()=>fixture.signal(false));
   await page.waitForFunction(()=>!DMConnect.canAsk(fixture.play));
   assert.deepEqual((await live()).signal,['resume']);
   console.log('HUD layouts, shortcuts and focus OK');
   await all('Inspect the paneling');
   await page.locator('#session-inline').waitFor();
   await shot('decision');await back();
   await settle(start.n+2);
   assert((await live()).actions.includes('Inspect the paneling · Perception'));
   // Ordinary light items resolve immediately. Detached rows must have
   // no authority to re-submit a second time after the first click.
   await table();
   await overlay.locator('.oh-row').filter({hasText:'Take crystalware'}).evaluate(b=>{b.click();b.click()});
   await settle(start.n+3);
   assert(!(await live()).actions.includes('Take crystalware'));
   await visible(true,false);
   await table();assert.equal(await overlay.locator('.oh-row').count(),1);await back();
   await all('Take silverware');
   const saved=await settle(start.n+4);
   assert(!(await live()).actions.includes('Take silverware'));
   assert.deepEqual(saved.local,['resume',...Array(4).fill('choose')]);
   await visible(true,false);await tap('view');await visible(true,true);
   console.log('cancel and both takes OK');
   await page.reload();
   await page.waitForFunction(()=>DMConnect.phase==='offline'&&DMConnect.local.local(fixture.play));
   await page.tap('#session-resume-0');
   const resumed=await settle(saved.revision);
   assert.equal(resumed.stamp,saved.stamp);
   assert.equal((await live()).actor,start.actor);
   assert.equal(await overlay.count(),0);
   assert.equal(await page.locator('[data-oh=ask]').isDisabled(),true);
   await visible(true,true);
   await page.emulateMedia({reducedMotion:'reduce'});
   await travel('Return · Main hall');await settle(saved.revision+2);
   assert.equal((await live()).place,'Main hall');
   await travel('Dining room');await settle(saved.revision+4);
   assert.equal((await live()).place,'Dining room');
   await visible(true,true);
   await tap('view');await tap('eye');await visible(false,false);
   await order('Control');
   // The exterior now has the same portrait controls. Take the reverse route
   // through Journal without issuing a second Control action.
   await page.waitForFunction(n=>fixture.view.revision===n&&document.querySelector('.oh-portrait')?.offsetWidth,saved.revision+5);
   assert.notEqual((await live()).actor,start.actor);
   const outside=await live();
   assert.equal(outside.place,'Outside the house');
   await tap('menu');await pick('Journal & belongings');
   await page.tap('#session-journal-other');
   assert.equal(await page.evaluate(()=>CampaignApp.screen),'sessionCompanionSheet');
   assert.equal(await page.locator('.cp-member h2').textContent(),await page.evaluate(()=>fixture.view.other));
   assert((await page.locator('.ar-inner').innerText()).toLowerCase().includes('paladin · level'));
   await back();assert.equal(await page.evaluate(()=>CampaignApp.screen),'sessionJournal');
   await back();assert.deepEqual(await live(),outside);
   await overlay.waitFor();await back();assert.deepEqual(await live(),outside);
   await order('Control');await settle(outside.n+1);
   assert.equal((await live()).actor,start.actor);
   await order('Keep with me');
   await settle(outside.n+2);
   const giving=await live();
   assert(giving.actions.some(a=>a.startsWith('Give crystalware')));
   await tap('all');
   assert(!/Give |Go · |Return · |Light a candle/.test(await overlay.innerText()));
   await back();
   await openSheet(0);
   await inventory.locator('summary').tap();
   const give=inventory.getByRole('button',{name:'Give crystalware',exact:true});
   const recipient=await page.evaluate(()=>fixture.view.other);
   const select=page.getByRole('button',{name:'Give to '+recipient,exact:true});
   await give.scrollIntoViewIfNeeded();await shot('inventory');
   await give.tap();await select.waitFor();await shot('recipient');
   assert.deepEqual(await live(),giving);
   await back();assert.deepEqual(await live(),giving);
   await give.tap();await select.tap();await page.locator('#session-inline').waitFor();
   await back();await page.locator('#session-inline').waitFor({state:'detached'});
   await give.waitFor();
   assert.equal((await live()).n,giving.n+2);
   await give.tap();await select.tap();
   await page.locator('#session-inline button').filter({hasText:'Confirm'}).tap();
   await page.waitForFunction(n=>fixture.view.revision===n&&!document.querySelector('#session-inline'),giving.n+4);
   assert.equal(await give.count(),0);
   assert(await inventory.getByRole('button',{name:'Give silverware',exact:true}).isVisible());
   assert.equal((await live()).actor,giving.actor);
   console.log('Inventory, cancellation, transfer and room-only actions OK');
   assert.equal((await live()).forbidden,0);
   assert(!errors.length);
   console.log('offline reload, door round trip and reduced motion OK');
 }catch(error){
   console.error(await page.evaluate(()=>({revision:fixture.view?.revision,place:fixture.view?.place,commands:fixture.local,board:document.querySelector('.rv-board')?.width,picks:fixture.view.frame?.picks?.map(p=>p.label),actions:fixture.view.actions.map(a=>a.verb),hud:!!document.querySelector('.oh-hud'),shown:document.querySelector('.oh-panel')?.innerText})));
   await shot('failure');throw error;
 }
};

// Smoke-test uncommon layouts with the real overlay and no campaign/worker.
if(require.main===module)(async()=>{
 const {chromium}=require('playwright');
 const path=require('node:path');
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium'});
 try{
   const page=await browser.newPage({offline:true});
   await page.setContent('<div id="areaRoot" class="ar-large"><div class="ar-page"><div class="ar-inner"><h1 id="areaTitle">Room</h1><div id="session-map"></div><div id="session-room"></div><button id="old">Text action</button></div></div></div>');
   const game=name=>path.resolve(__dirname,'../game/'+name);
   for(const name of ['campaign','minimap','object-hud','object-session'])await page.addStyleTag({path:game(name+'.css')});
   for(const name of ['minimap','object-hud','object-session'])await page.addScriptTag({path:game(name+'.js')});
   const routes=await page.evaluate(()=>{
     const host=document.getElementById('session-map'),sent=[];
     const exits=['shared','locked','unmapped'].map(id=>({id,label:'Go · '+id}));
     const chart=ContextMap.mount(host,{exits,onPassage:(id,revision)=>sent.push([id,revision])});
     const point={q:0,r:0};
     chart.update({floor:'a',revision:5,active:{...point,name:'Player'},floors:[
       {id:'a',name:'Hall',cells:[point],links:exits.slice(0,2).map(e=>({...e,...point,kind:'door',locked:e.id==='locked'}))},
       {id:'b',name:'Other floor',cells:[point],links:[]}
     ]});
     host.querySelector('.cm-trigger').click();
     const buttons=()=>[...host.querySelectorAll('button.cm-route')];
     const offered=buttons().map(b=>b.title),stale=buttons().at(-1);
     const tabs=host.querySelectorAll('.cm-tab');
     tabs[1].click();stale.click();
     const away=buttons().length;
     tabs[0].click();buttons().at(-1).click();chart.destroy();
     return {offered,away,sent};
   });
   assert.deepEqual(routes,{offered:['Go · shared','Go · unmapped'],away:0,sent:[['unmapped',5]]});
   const results=[];
   for(const [width,height,count] of [[320,568,0],[390,844,1],[412,828,7],[736,360,7]]){
     await page.setViewportSize({width,height});
     results.push(await page.evaluate(count=>{
       const el=id=>document.querySelector('#session-'+id),find=id=>document.querySelector('[data-oh="'+id+'"]');
       const check=(x,msg)=>{if(!x)throw Error(msg)};
       const actions=Array.from({length:count},(_,i)=>({id:String(i),verb:'inspect',label:'Check the very small inscriptions · '+i}));
       actions.push({id:'1a',verb:'give',label:'Give painting'},{id:'2a',verb:'inspect',label:'Inspect pack'},
         {id:'3a',verb:'go',label:'Exit one'},{id:'4a',verb:'go',label:'Exit two'});
       const sent=[],v={name:'Traveler',other:'Friend',actor:'hero',sheet:{hp:2,max:4},place:'This deliberately long room title wraps at narrow widths',actions,inventoryActions:['2a']};
       const ui=ObjectSession.mount({v,models:['rogue','wizard'],photos:{showFace:()=>true},act:k=>sent.push(k),el,allowed:()=>true});
       const control=()=>document.createElement('button');
       const tools=control();
       ui.connect({stop:control(),tools,offers:()=>true,topDown:()=>false,setTopDown:()=>true});
       check(find('all').hidden===!count&&find('all').querySelector('b').textContent===String(count),'membership');
       if(count){
         find('all').click();
         check(document.querySelectorAll('.oh-row').length===count,'room offers');
         find('close').click();check(document.activeElement===find('all'),'focus');
       }
       ui.select({label:'Shared threshold',choices:['3a','4a'],x:90,y:120});
       check(document.querySelectorAll('.oh-row').length===2,'shared doors');
       ui.dismiss();
       const rect=n=>n.getBoundingClientRect();
       const eye=rect(find('eye')),toggle=rect(find('view'));
       check(eye.bottom<=toggle.top&&eye.left===toggle.left,'switch location');
       const bounds=[...document.querySelectorAll('.oh-hud button')].filter(b=>b.getClientRects().length).map(rect);
       for(const [i,b] of bounds.entries()){
         check(b.width>=44&&b.height>=44&&b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight,'bounds');
         check(bounds.slice(i+1).every(c=>c.left>=b.right||c.top>=b.bottom||c.right<=b.left||c.bottom<=b.top),'overlap');
       }
       if(count){
         ui.select({label:'Small object',choices:['0'],x:innerWidth-8,y:innerHeight-86});
         const b=rect(document.querySelector('.oh-panel'));
         check(b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight,'edge card '+JSON.stringify([innerWidth,innerHeight,b,rect(document.querySelector('.oh-hud'))]));
         ui.dismiss();
       }
       ui.dispose();
       check(!sent.length&&document.getElementById('old').getClientRects().length,'text fallback');
       return count;
     },count));
   }
   assert.deepEqual(results,[0,1,7,7]);
   console.log('Large text, edge cards, focus, control clearance, counts 0/1/7 and text restoration OK');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
