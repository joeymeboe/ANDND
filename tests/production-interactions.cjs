// #07 Frozen HTML only. No browser profile, save file, network or live game.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const html=path.resolve(process.env.INTERACTION_HTML||path.join(root,'ANDND-Play.html'));
const expected=process.env.INTERACTION_HASH||'f5c34198a2c5094ad8ab467bbe654068c7f2714bc0b14a8fee46724937951284';
const pin=()=>assert.equal(createHash('sha256').update(fs.readFileSync(html)).digest('hex'),expected);
const sizes={tall:{width:390,height:844},wide:{width:844,height:390}};
const checks={},register=(id,run)=>checks[id]=run;
async function play(browser,id,orientation){
 const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:sizes[orientation]});
 p.setDefaultTimeout(5300);
 const faults=[];
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))faults.push('unexpected network request')});
 p.on('pageerror',e=>faults.push(e.message));
 const frames=()=>p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
 const tap=s=>p.locator(s).tap();
 const go=id=>tap('[data-exp="'+id+'"]');
 const back=()=>p.evaluate(()=>window.briarBack());
 const state=()=>p.evaluate(()=>Bell.state);
 const panel=async (title,who)=>{
   await p.getByRole('dialog',{name:title,exact:true}).waitFor();
   if(who)await p.locator('.e-sheet [data-exp=select-'+who+'].e-selected').waitFor();
 };
 const reload=async()=>{
   await p.reload();
   await p.locator('#opening').waitFor({state:'hidden'});
   if(await p.locator('#areaLane').isVisible())await tap('#areaLane');
   await p.waitForFunction(()=>Bell.state&&!Bell.failed);
   await frames();
 };
 const load=async site=>{
   // Branch at an ordinary public checkpoint. Only the tower fixture skips
   // the unrelated battle, preserving the same valid inventory and clock.
   await p.evaluate(site=>{
     let s=Explore.upgrade(Party.upgrade(Party.attach(BellQuest.create({story:1},null,1832),Characters.create(Characters.defaults('fighter')))));
     const step=(kind,rest={})=>{s=BellQuest.step(s,{run:s.run,revision:s.revision,kind,...rest})};
     const go=(kind,fields={})=>{
       step('explore',{intent:{kind,...fields},area:s.world.place,actorId:fields.actorId||'hero'});
       if(s.world.walk)go('arrive');
     };
     step('recruit',{draft:Party.companionDraft(s)});
     go('give',{item:'copper',count:30});
     if(site==='tower'){s.story=2;go('visit')}
     if(site==='bakery'||site==='loft'){go('enter');if(site==='loft'){go('up');go('box')}}
     if(site==='gate'||site==='yard')go('trail',{route:site,choice:'safe'});
     const body=JSON.stringify(BellSave.validate(s));
     localStorage.setItem(BellSave.key+'.'+(s.revision%2),JSON.stringify({body,sum:BellSave.digest(body)}));
   },site);
   await reload();
   assert.equal((await state()).world.place,site);
   await p.evaluate(()=>{
     const send=Bell.explore;
     window.commands=[];
     Bell.explore=(i,...args)=>{window.commands.push(structuredClone(i));return send(i,...args)};
     const v=Board3D.view(),draw=v.drawStage;
     v.drawStage=(lens,...args)=>{window.testLens=lens;return draw(lens,...args)};
     if(Bell.state.scene==='explore')ExploreUI.show();
   });
   await frames();
 };
 const model=async ([x,y,z])=>{
   const at=await p.evaluate(([x,y,z])=>{
     const c=document.querySelector('.e-field canvas'),box=c.getBoundingClientRect();
     const pos=window.testLens.xy({x,y},z);
     const a=box.x+pos.x,b=box.y+pos.y;
     if(document.elementFromPoint(a,b)!==c)throw Error('model center obscured');
     return [a,b];
   },[x,y,z]);
   await p.touchscreen.tap(...at);
 };
 const clear=()=>assert.deepEqual(faults,[]);
 try{
   pin();
   await p.addInitScript(()=>localStorage.setItem('andnd.square.stick','1'));
   await p.goto(pathToFileURL(html).href);
   await checks[id]({p,frames,tap,go,back,state,panel,load,reload,model,orientation,clear});
   clear();
 }catch(e){
   console.error(id,orientation,faults,await p.evaluate(()=>document.body.innerText.slice(-380)));
   throw e;
 }finally{await p.close()}
}
const companion={name:'companion',site:'lane',entries:['model','name','sheet','explore'],action:'give-copper',count:7,
  intent:{kind:'give',actorId:'ally',item:'copper',count:7},delta:[27,23,0,50],title:'Party bags'};
const box={name:'chest',site:'loft',entries:['model','marker','bags'],action:'store-copper',count:7,
  intent:{kind:'store',actorId:'ally',item:'copper',count:7},delta:[20,23,7,50],title:'Loft chest'};
const shop={name:'trade',site:'tower',entries:['cart','merchant','trade','bags'],action:'buy-goods',
  intent:{kind:'buy',actorId:'ally',item:'goods',count:1},delta:[20,5,0,75],title:'Merchant’s cart'};
for(const spec of [companion,box,shop])register(spec.name,async ({p,tap,go,back,state,panel,load,model,reload,orientation})=>{
 await load(spec.site);
 const before=await state(),was=before.world;
 const sheet=async()=>assert.equal(await p.locator('#viewAlly').getAttribute('aria-pressed'),'true');
 const viewBag=()=>panel('Party bags','ally');
 let quote;
 async function open(entry){
   if(spec===companion){
     if(entry==='explore'){await tap('#explore');await go('bag');await go('select-ally')}
     else{
       if(entry==='model'){
         const {x,y}=await p.evaluate(()=>cam.xy(game.ally,.95));
         await p.touchscreen.tap(x,y);
       }else if(entry==='name'){
         if(await p.locator('#allyMarker').isHidden()){
           // The street deliberately hides a crowded name. Test the other entries instead.
           assert.equal(orientation,'wide');return false;
         }
         await tap('#allyMarker');
       }else{await tap('#sheet');await tap('#viewAlly')}
       await sheet();await tap('#openBag');
     }
   }else if(entry==='bags'){
     await go('bag');await go('select-ally');await tap('.e-sheet [data-exp="'+(spec===box?'chest':'shop')+'"]');
   }else{
     if(entry==='cart')await model([-2.52,-.07,2]);
     else if(entry==='merchant')await model([-1.11,.16,1]);
     else if(entry==='model')await model([-3.12,0,.93]);
     else await go(spec===box?'box':'shop');
     await go('select-ally');
   }
   await panel(spec.title,'ally');
   return true;
 }
 const preview=async()=>{
   await go(spec.action);
   await panel('Confirm');
   if(spec.count){
     const qty=p.locator('#exchangeQuantity');
     await qty.fill('31');assert(await p.locator('[data-exp=confirm]').isDisabled());
     await qty.fill(String(spec.count));
   }
   const text=await p.locator('#exchangeNote').innerText();
   assert(text.includes(before.actors.ally.name));
   if(spec===shop)assert.match(text,/25 cp.*5 cp/);
   if(quote)assert.equal(text,quote);
   quote=text;
 };
 const entries=[];
 for(const entry of spec.entries){
   if(!await open(entry))continue;
   entries.push(entry);
   if(spec===shop)assert(await p.locator('[data-exp=buy-potions]').isDisabled());
   await preview();
   if(entries.length%2)await go('cancel');else await back();
   await panel(spec.title,'ally');
   await back();
   if(entry==='bags'){await viewBag();await go('back')}
   if(spec===companion){
     if(entry==='explore'){await panel('Bell Lane');await back()}
     else{await sheet();await tap('#close')}
   }
   assert.equal(await p.locator('.e-sheet:visible').count(),0);
   assert.deepEqual(await state(),before);
   assert.deepEqual(await p.evaluate(()=>commands),[]);
 }
 // Re-enter from a second control. A stale confirmation element cannot pay again.
 await open(spec.entries.at(-1));await preview();
 const old=await p.locator('[data-exp=confirm]').elementHandle();
 await go('confirm');await old.evaluate(node=>node.click());
 await panel(spec.title,'ally');
 const after=await state(),w=after.world;
 assert.deepEqual(await p.evaluate(()=>commands),[spec.intent]);
 assert.equal(after.revision,before.revision+1);
 assert.equal(w.events.length,was.events.length+1);
 const event=w.events.at(-1);
 assert.deepEqual([event.what,event.actorId,event.item,event.count],[spec.intent.kind,'ally',spec.intent.item,spec.intent.count]);
 assert.deepEqual([w.bags.hero.copper,w.bags.ally.copper,w.stash?.copper||0,w.shop.copper],spec.delta);
 assert.equal(w.clock,was.clock);
 if(spec===shop)assert.deepEqual([event.price,w.bags.ally.goods,w.shop.goods],[25,1,1]);
 await back();
 if(spec!==companion)await viewBag();
 await reload();
 assert.deepEqual(await state(),after);
 if(spec===shop){
   await p.evaluate(()=>{
     const v=Board3D.view(),draw=v.drawStage;
     v.drawStage=(lens,...args)=>{window.testLens=lens;return draw(lens,...args)};
   });
   await go('menu');await go('wait');await go('wait-30');await p.waitForFunction(()=>!!window.testLens);
   const late=await state();
   assert.equal(await p.locator('[data-exp=shop]').count(),0);
   await model([-2.52,-.07,2]);await model([-1.11,.16,1]);
   assert.equal(await p.locator('.e-sheet').count(),0);assert.deepEqual(await state(),late);
 }
 console.log('PASS',orientation,spec.name,entries.join('/'),quote,'Back, cancel, one receipt, stale click and exact reopen.');
});
const flip=orientation=>sizes[orientation==='wide'?'tall':'wide'];
register('square',async({p,tap,frames,orientation})=>{
 const sq=id=>tap('[data-sq="'+id+'"]');
 const snapshot=()=>p.evaluate(()=>AreaUI.vault.current.board);
 const ready=async id=>{
   await p.waitForFunction(f=>SquareUI.current?.state.floor===f&&!SquareUI.current.state.walk,id);
   await frames();
   assert.equal(await p.locator('#joystick:visible,.sq-pad,.dpad,.d-pad').count(),0);
   assert.doesNotMatch(await p.locator('.sq-root').innerText(),/walking/i);
   assert.equal((await snapshot()).selected,'ally');
 };
 await tap('#adventures');await tap('#beacon');await sq('lead-ally');await ready('yard');
 const prior=await snapshot();
 const point=async id=>p.evaluate(id=>{
   const sf=SquareUI.current.surface,b=document.querySelector('.sq-board').getBoundingClientRect();
   const t=sf.targets.find(t=>t.id===id),p=sf.cam.xy(t,t.height*.46);
   return [b.left+p.x,b.top+p.y];
 },id);
 const enter=await point('enter');
 // A stale lift after blur must not initiate a crossing.
 await p.mouse.move(...enter);await p.mouse.down();await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
 await p.mouse.up();await frames();
 assert.deepEqual(await snapshot(),prior);
 await p.touchscreen.tap(...await point('enter'));
 assert.equal((await snapshot()).walk.linkId,'enter');
 await p.setViewportSize(flip(orientation));await sq('stop');await ready('yard');
 const stopped=await snapshot();
 assert.deepEqual(stopped.positions,prior.positions);assert.equal(stopped.arrivals,0);
 await p.reload();await ready('yard');assert.deepEqual(await snapshot(),stopped);
 await sq('go-enter');const pending=await snapshot();
 assert.equal(pending.walk.linkId,'enter');assert.equal(pending.arrivals,0);
 await p.reload();await ready('room');
 const room=await snapshot();
 assert.equal(room.arrivals,1);assert.equal(room.revision,pending.revision+1);
 assert.notDeepEqual(room.positions.hero,room.positions.ally);
 assert.equal(await p.locator('[data-sq=go-enter]').count(),0);
 assert(!await p.evaluate(()=>SquareUI.current.surface.targets.some(t=>t.id==='enter')));
 await p.reload();await ready('room');assert.deepEqual(await snapshot(),room);
 await p.touchscreen.tap(...await point('leave'));await ready('yard');
 const back=await snapshot();assert.equal(back.arrivals,2);
 assert.deepEqual(back.actors,prior.actors);assert.deepEqual(back.book,prior.book);
 console.log('PASS',orientation,'square ally. Blur discarded, rotated Stop and reload preserve position. One saved crossing, cold room, old targets absent, return once.');
});
for(const site of ['gate','yard'])register(site,async({p,tap,go,state,frames,reload,load,orientation})=>{
 await load(site);
 const before=await state();
 assert.equal(await p.locator('#joystick:visible,.sq-pad,.dpad,.d-pad').count(),0);
 assert.equal(await p.locator('[data-exp=tower]').count(),0);
 // Select the second member by model, then by name after returning to hero.
 await tap('[data-unit=ally]');await p.locator('[data-exp=select-ally].e-selected').waitFor();
 await go('select-hero');
 const label=await p.locator('.t-board text').filter({hasText:before.actors.ally.name}).boundingBox();
 await p.touchscreen.tap(label.x+label.width/2,label.y+label.height/2);
 await p.locator('[data-exp=select-ally].e-selected').waitFor();await frames();
 await go('menu');await go('sheet');
 assert.equal(await p.locator('#viewAlly').getAttribute('aria-pressed'),'true');
 await p.evaluate(()=>window.briarBack());await go('back-main');
 await p.locator('[data-exp=select-ally].e-selected').waitFor();
 const pick=()=>p.evaluate(()=>{
   const s=Bell.state,v=Explore.view(s);
   const a=TacticsMap.get(v.place).cells.find(c=>!c.block&&!Explore.reason(s,{kind:'walk',actorId:'ally',cell:{q:c.q,r:c.r}})&&
      TacticsMap.distance(v.positions.ally,c)===10);
   return {q:a.q,r:a.r};
 });
 const dest=await pick();
 const walk=async()=>{
   const b=await p.locator('[data-q="'+dest.q+'"][data-r="'+dest.r+'"]').boundingBox();
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
   assert.equal((await state()).world.walk?.actorId,'ally');
 };
 await walk();await go('stop');assert.deepEqual((await state()).world.positions,before.world.positions);
 await p.locator('[data-exp=select-ally].e-selected').waitFor();
 const stopped=await state();
 await reload();assert.deepEqual(await state(),stopped);
 await p.locator('[data-exp=select-ally].e-selected').waitFor();await p.setViewportSize(flip(orientation));await frames();
 await walk();const pending=await state();
 await reload();await p.waitForFunction(()=>!Bell.state.world.walk);await frames();
 const arrived=await state(),w=arrived.world;
 assert.deepEqual(w.positions,{...before.world.positions,ally:dest});
 assert.equal(w.clock,before.world.clock);
 assert.equal(w.place,site);assert.equal(arrived.revision,pending.revision+1);
 const selected=await p.locator('.e-selected').getAttribute('data-exp');
 await reload();assert.deepEqual(await state(),arrived);
 const restored=await p.locator('.e-selected').getAttribute('data-exp');
 await go('return');assert.equal((await state()).world.place,'lane');
 console.log('TRACE',site,orientation,'ally approach, Stop, rotation, cold arrival once at',dest,'clock',w.clock,'selection',selected,restored);
 assert.deepEqual([selected,restored],['select-ally','select-ally'],'legacy formation selection after reload');
});
register('atlas',async({p,tap,frames,orientation})=>{
 const at=place=>p.waitForFunction(where=>!!Atlas.current&&AreaUI.vault.current.play.at.ally===where,place);
 const snap=()=>p.evaluate(()=>AreaUI.vault.current.play);
 const label=name=>p.locator('.ar-list button').filter({hasText:name}).tap();
 const touch=async target=>{
   await p.locator('.atlas-room').scrollIntoViewIfNeeded();
   const point=await p.evaluate(target=>{
     const {surface:s,host}=Atlas.current,b=host.getBoundingClientRect();
     const t=typeof target==='string'?s.targets.find(t=>t.label.includes(target)):s.xy(target);
     const r=s.cam.xy(t,t.height*.55||0);
     return [b.left+r.x,b.top+r.y];
   },target);
   await p.touchscreen.tap(...point);
 };
 const resume=async place=>{
   await p.reload();await p.locator('#opening').waitFor({state:'hidden'});
   if(!await p.evaluate(()=>AreaUI.visible())){await tap('#adventures');await tap('#resume-0')}
   await at(place);
   await frames();
   assert.equal((await snap()).actor,'ally');
 };
 await tap('#adventures');
 const choosing=p.waitForEvent('filechooser');await tap('#areaImport');
 await (await choosing).setFiles(path.join(root,'evidence/production/06/Post-Road.andnd'));
 await tap('#acceptArea');await at('north.start');await tap('#actor-ally');await frames();
 const initial=await snap();assert.equal(initial.actor,'ally');
 assert.equal(await p.locator('#joystick:visible,.sq-pad').count(),0);
 assert.equal(await p.evaluate(()=>Atlas.current.surface.targets.length),1);
 const stop=p.getByRole('button',{name:'Stop',exact:true});
 await touch('Stairs up');await stop.waitFor();
 await p.setViewportSize(flip(orientation));await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await stop.waitFor({state:'hidden'});assert.deepEqual(await snap(),initial);
 await label('Stairs up');await stop.waitFor();
 await resume('north.start');assert.deepEqual(await snap(),initial);
 const from={q:0,r:6};
 await touch(from);await p.waitForFunction(()=>AreaUI.vault.current.play.positions.ally?.r===6);
 assert.deepEqual((await snap()).positions.ally,from);
 assert.equal((await snap()).at.ally,'north.start');
 await touch('Stairs up');await at('north.loft');
 const ledge=await snap();assert.equal(ledge.revision,initial.revision+2);
 assert.deepEqual(ledge.owners,initial.owners);assert.equal(ledge.elapsed,initial.elapsed);
 await resume('north.loft');assert.deepEqual(await snap(),ledge);
 await label('Stairs down');await at('north.start');
 assert.equal((await snap()).revision,initial.revision+3);
 console.log('PASS',orientation,'import. Ally actor preserved on visibility cancellation, unsaved walk reload, manual landing, stairs, cold arrival and reverse.');
});
register('bakery',async({p,go,back,state,load,reload,model,orientation,frames})=>{
 await load('bakery');
 const before=await state();
 const room=async place=>{
   await p.waitForFunction(place=>Bell.state.world.place===place&&!Bell.state.world.walk,place);
   await frames();
   assert.equal(await p.locator('#joystick:visible,.sq-pad,.dpad,.d-pad').count(),0);
   assert.doesNotMatch(await p.locator('.e-scene footer').innerText(),/walking/i);
 };
 await model([3.13,.626,.89]);
 assert.equal((await state()).world.walk?.target,'up');
 await p.setViewportSize(flip(orientation));await back();await room('bakery');
 const cancelled=await state();
 assert.deepEqual(cancelled.world.positions,before.world.positions);
 assert.deepEqual(cancelled.world.events,before.world.events);
 await reload();assert.deepEqual(await state(),cancelled);
 await go('up');const pending=await state();assert.equal(pending.world.walk?.target,'up');
 await reload();await room('loft');
 const loft=await state();
 assert.equal(loft.revision,pending.revision+1);
 assert.notDeepEqual(loft.world.positions.hero,loft.world.positions.ally);
 assert.equal(await p.locator('[data-exp=up]').count(),0);
 await reload();assert.deepEqual(await state(),loft);
 await go('down');await room('bakery');
 const after=await state();
 assert.deepEqual(after.world.events.slice(before.world.events.length).map(e=>[e.what,e.actorId]),[['up','hero'],['down','hero']]);
 assert.deepEqual(after.world.bags,before.world.bags);assert.equal(after.world.clock,before.world.clock);
 console.log('PASS',orientation,'bakery model, rotation and Back cancel, reload, marker ascent interrupted, one cold arrival and one return, no extra events.');
});
async function main(){
 const ids=process.argv.slice(2);
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   pin();console.log('Frozen Web build SHA-256',expected);
   for(const id of ids.length?ids:Object.keys(checks))for(const orientation of Object.keys(sizes)){
     if(process.env.SHAPE&&process.env.SHAPE!==orientation)continue;
     assert(checks[id],id);await play(browser,id,orientation);
   }
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
