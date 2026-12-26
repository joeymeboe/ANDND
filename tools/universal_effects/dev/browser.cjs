// No HTTP server. A clean context per seat. Only the 320 companion case
// injects reversible storage faults. All gameplay uses ordinary input.
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const root='https://dev74.andnd.invalid/';
const files=new Map(['index.html','creator.js','effects.js','draw.js','app.js','session.js','storage.js','worker.js','app.css','map.json']
 .map(f=>[root+f,fs.readFileSync(f)]));
const maps=JSON.parse(files.get(root+'map.json'));
const out={defeats:[],summary:[],errors:[],observations:[],access:[],trips:[]};
// This page belongs only to the empty, disposable browser profile. No test
// endpoint or control is included in the APK. Keep fixture data in memory.
async function observer(context){
 const page=await context.newPage();
 await page.route(root+'probe.html',r=>r.fulfill({contentType:'text/html',
   body:'<!doctype html><script src="creator.js"></script><script src="effects.js"></script><script src="session.js"></script>'}));
 await page.goto(root+'probe.html');
 // Regression from phone9. Replay only the geometry, independent of initiative
 // or dice. Use the unchanged registered map and both party assignments.
 out.approach=await page.evaluate(async()=>{
   const world=World74(await (await fetch('map.json')).json());
   return ['hero','ally'].map(up=>{
     const down=up==='hero'?'ally':'hero';
     const state={place:'camp-1',turn:{},hp:{[down]:0,[up]:10},
       positions:{[down]:[11,6],[up]:[11,7],enemy:[11,5]}};
     const plan=()=>world.meleeRoute(state,'enemy',['hero','ally']);
     const a=plan();
     state.positions.enemy=a.route.filter(e=>e.total<=30).at(-1).at;
     const b=plan();
     state.positions.enemy=b.route.at(-1).at;
     return {target:a.target,path:a.route.map(e=>e.at),remaining:b.route.length,
       inReach:world.adjacent(state,state.positions.enemy,up)&&plan().route.length===0};
   });
 });
 for(const [index,test] of out.approach.entries()){
   assert.equal(test.target,['hero','ally'][index]);
   assert.deepEqual(test.path,[[11,4],[12,4],[13,4],[14,4],[14,5],[14,6],[14,7],[13,7],[12,7]]);
   assert(test.inReach&&test.remaining===3);
 }
 await page.evaluate(async()=>{
   const open=(name,init)=>new Promise((pass,fail)=>{
     const op=indexedDB.open(name);
     op.onupgradeneeded=()=>init?init(op.result):op.transaction.abort();
     op.onsuccess=()=>pass(op.result);op.onerror=()=>fail(op.error);
   });
   const sentinel=await open('test-unrelated-generation',db=>db.createObjectStore('copies'));
   const tx=(db,store,mode,fn)=>new Promise((pass,fail)=>{
     const job=db.transaction(store,mode),op=fn(job.objectStore(store));
     job.oncomplete=()=>pass(op.result);job.onabort=()=>fail(job.error);
   });
   const marker={party:'sentinel',backups:[7],unsent:[8,9]};
   await tx(sentinel,'copies','readwrite',s=>s.add(marker,'current'));
   const mark=Grant74.mark;
   let db,id,key,original,box;
   const get=(b,k)=>tx(db,b,'readonly',s=>s.get(k));
   const put=value=>tx(db,box,'readwrite',s=>s.put(value,key));
   window.fault=async name=>{
     db??=await open('andnd-development-74');
     id??=await get('local','current');
     if(name==='restore')await put(original);
     if(name==='alias'||name==='version'){
       box=name==='alias'?'local':'replica';key=id;
       original=await get(box,id);
       const foreign=structuredClone(original);
       if(name==='alias')foreign.s.id='play.p'+(id.endsWith('a')?'b':'a').repeat(32);
       else foreign.s.edition.journalGeneration='f'.repeat(64);
       foreign.h=mark(foreign.s);
       await put(foreign);
     }
     const local=await get('local',id),remote=await get('replica',id);
     const all=b=>tx(db,b,'readonly',s=>s.getAll());
     return {sentinel:mark(await tx(sentinel,'copies','readonly',s=>s.get('current')))===mark(marker),
       local:local.h,remote:remote.h,format:local.s.format,edition:mark(local.s.edition),
       queue:mark(await all('mail')),count:(await all('mail')).length,
       receipts:mark(await all('seen')),ops:mark(await all('ops')),previous:mark(await get('local',[id,'previous'])??null)};
   };
 });
 return name=>page.evaluate(op=>window.fault(op),name);
}
async function visit(browser,width,seat,attempt=1){
 const first=out.observations.length;
 const secondary=(seat==='hero')!==(width===390);
 const talent=width===390?'energy-beam':'mind-thrust';
 // Different focus triggers for damage from the two talents. The full
 // projection matrix is covered separately without changing a single roll.
 const choice=width===390?'psychic-assault':'corrosive-metabolism';
 const recipient=secondary?(seat==='hero'?'ally':'hero'):seat;
 const context=await browser.newContext({viewport:{width,height:width===320?700:844},hasTouch:true,isMobile:true,
   reducedMotion:'reduce',serviceWorkers:'block'});
 await context.route('**/*',route=>{
   const url=route.request().url();
   if(!files.has(url)){out.errors.push('Unapproved request blocked');return route.abort()}
   if(!out.access.includes(url))out.access.push(url);
   const type={html:'text/html',js:'application/javascript',css:'text/css',json:'application/json'}[url.split('.').at(-1)];
   return route.fulfill({contentType:type+'; charset=utf-8',body:files.get(url)});
 });
 const page=await context.newPage();
 page.setDefaultTimeout(7000);
 page.on('pageerror',e=>out.errors.push((e.stack||e.message).slice(0,620)));
 page.on('console',m=>{if(m.type()==='error')out.errors.push(m.text().slice(0,240))});
 const loc=s=>page.locator(s),click=s=>loc(s).click();
 const doIt=k=>click((/^(use|target)\//.test(k)?'#panel ':'')+'[data-do="'+k+'"]');
 const act=async k=>{
   const serial=await loc('#table').getAttribute('data-serial');
   await doIt(k);
   await loc('#table[data-serial="'+(Number(serial)+1)+'"]').waitFor();
 };
 async function snap(key){
   await page.screenshot({path:width+'-'+seat+'-'+(attempt===1?'':'retry')+key+'.png'});
 }
 const lens=()=>page.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('dev74.camera.')))));
 const checkpoint=async label=>{
   const state=await page.evaluate(async()=>{
     const db=await new Promise((res,rej)=>{
       const r=indexedDB.open('andnd-development-74');
       r.onupgradeneeded=()=>r.transaction.abort();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);
     });
     const get=(box,key)=>new Promise((res,rej)=>{
       const r=db.transaction(box).objectStore(box).get(key);
       r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);
     });
     const id=await get('local','current'),{s,h,choice}=await get('local',id),remote=await get('replica',id);
     db.close();
     return {focus:s.focus,bonus:s.turn?.bonus,draws:s.draws,enemy:s.turn?.foe.hp,actions:s.turn?.actions,serial:s.serial,rev:s.rev,place:s.place,actor:s.actor,positions:s.positions,hp:s.hp,psi:s.psi,clock:s.clock,
       choice:choice?.decision??null,head:h,matched:remote.h===h,pools:s.pools.map(p=>[p.effect.subject,p.remaining.atoms]),
       receipt:s.last?.stored?.receipt?.command??null,spent:s.spent,version:s.edition,events:s.log.slice(-3),
       story:{heard:s.facts.heard,alarm:s.facts.alarm,who:s.witnesses.heard??[],
         count:s.done.filter(id=>id==='tale').length},
       room:document.querySelector('#board').dataset.generation};
   });
   out.observations.push({width,seat,label,...state});
   return state;
 };
 const select=async(s,v)=>{if(await loc(s).inputValue()!==v)await loc(s).selectOption(v)};
 const use=async id=>{await doIt('places');await act('use/'+id)};
 const go=async to=>{
   const from=await loc('#table').getAttribute('data-place');
   await use(maps.links.find(l=>l.from===from&&l.to===to).id);
   assert.equal(await loc('#table').getAttribute('data-place'),to);
 };
 const charge=async (n,route='panel')=>{
   if(await loc('[data-do=abilities]').count())await doIt('abilities');
   await doIt('power');await doIt('price/price.p'+n);
   if(route==='panel'){
     await doIt('roster');await act('target/'+recipient);
   }else{
     const serial=Number(await loc('#table').getAttribute('data-serial'));
     if(route==='marker')await click('#markers [data-do="target/'+seat+'"]');
     else{
       // A following camera centers the active actor, not an invisible test hit box.
       const rect=await loc('#board').boundingBox();
       await page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
     }
     await loc('#table[data-serial="'+(serial+1)+'"]').waitFor();
   }
   assert.match(await loc('#result').textContent(),new RegExp(' '+(6*n)+' temporary HP for '+n+' psi'));
 };
 try{
   const fault=width===320&&seat==='ally'?await observer(context):null;
   await page.goto(root+'index.html');
   await click('[data-area=create]');await click(seat==='hero'?'#session-mystic':'#session-fighter');
   for(const key of ['hero','ally']){
     if(key==='ally')await click('#session-switch-ally');
     await select('#session-class',seat===key?'mystic':'fighter');
     await loc('#session-name').fill(seat===key?'Iris':'Rowan');
     if(key===seat){
       await select('#session-pick-mystic-order-0','avatar');
       await select('#session-pick-mystic-talents-0',talent);
       await select('#session-pick-mystic-disciplines-0',choice);
       assert.match(await loc('#session-panel').innerText(),/Order grant · Mantle of Pride/);
     }else{
       // Changing a suggested wizard to a fighter preserves the old array.
       // Make a legal swap for the heavy starting kit using the current UI.
       await click('#session-tab-scores');
       await select('#session-base-str','15');
       await click('#session-done');
     }
   }
   await click('#session-preview');await click('#session-start');
   await loc('#table[data-serial="0"]').waitFor();
   if(fault){
     const start=await fault('fresh');
     assert(start.sentinel&&start.local===start.remote&&start.count===0&&start.format==='dev74.session.1');
     out.isolation={start};
   }
   if(seat==='ally'){assert.equal(await loc('[data-do=power]').count(),0);await doIt('more');await act('control')}
   await snap('village');
   // Test an actual passage approach without pre-paying for the crossing.
   // Only the later full journeys use the instant reduced-motion preference.
   await page.emulateMedia({reducedMotion:'no-preference'});
   const start=await checkpoint('walk-origin'),originalLens=await lens();
   await doIt('places');await doIt('use/leg-1');
   await page.waitForFunction(()=>Number(document.querySelector('[data-do=stop]')?.dataset.steps)>=2);
   const moving=await checkpoint('walking');
   assert.equal(moving.head,start.head);
   await snap('walking');
   await act('stop');
   const stopped=await checkpoint('stopped');
   assert.equal(stopped.place,start.place);
   assert.equal(stopped.actor,seat);
   assert.equal(stopped.psi[seat],4);
   assert.notDeepEqual(stopped.positions[seat],start.positions[seat]);
   assert.notDeepEqual(stopped.positions[seat],maps.links.find(l=>l.id==='leg-1').at);
   assert(stopped.clock>start.clock&&stopped.clock-start.clock<100);
   assert.equal(stopped.room,start.room);
   assert.equal(await loc('[data-do=stop]').count(),0);
   assert.equal((await lens()).lens.scale,originalLens.lens.scale);
   await doIt('abilities');await doIt('power');await doIt('price/price.p1');await doIt('clear');
   await page.reload();await loc('#table[data-place="village-1"]').waitFor();
   const reloaded=await checkpoint('stopped-resume');
   assert.equal(reloaded.head,stopped.head);
   assert.deepEqual(reloaded.positions,stopped.positions);
   await snap('stopped');
   await page.emulateMedia({reducedMotion:'reduce'});
   // Return by the same one-tap passage, even if the marker is now offscreen.
   await go('porch');await go('foyer');
   await snap('foyer');const arrival=await checkpoint('arrival');
   await doIt('abilities');await doIt('power');await doIt('price/price.p1');await doIt('clear');
   assert.equal((await checkpoint('back')).head,arrival.head);
   await charge(1,'marker');await act('cancel');
   assert.equal((await checkpoint('cancelled')).psi[seat],4);
   await charge(1,'figure');
   if(secondary){await act('cancel');await charge(1)}
   const pending=await checkpoint('pending'),camera=await lens();await snap('selected');
   await page.reload();await loc('[data-do=confirm]').waitFor();
   const resumed=await checkpoint('resumed');
   assert(pending.choice&&pending.head===resumed.head&&pending.choice===resumed.choice);
   const active=await lens();
   assert(camera?.place==='foyer'&&active.place===camera.place);
   for(const k of ['yaw','tilt','scale'])assert(Math.abs(camera.lens[k]-active.lens[k])<1e-7);
   assert.deepEqual(camera.lens.target,active.lens.target);
   await snap('unpaid');
   if(fault){
     const other=await context.newPage();
     await other.goto(root+'index.html');
     await other.locator('[data-do=cancel]').click();
     await other.locator('[data-do=abilities]').waitFor();
     await other.close();
     const winner=await fault('cancelled');
     await doIt('confirm');
     await loc('#notice').filter({hasText:'Choose again'}).waitFor();
     await loc('[data-do=abilities]').waitFor();
     const stale=await checkpoint('stale');
     assert(!stale.choice&&!stale.receipt&&!stale.spent.length&&stale.psi[seat]===4);
     assert.deepEqual(await fault('stale'),winner);
     await snap('refresh');
     await charge(1);
     const fresh=await checkpoint('reselected');
     assert(fresh.choice&&fresh.choice!==pending.choice&&fresh.psi[seat]===4);
     await snap('reselected');
     out.isolation.cancel=winner;
   }
   await act('confirm');
   const paid=await checkpoint('paid');
   assert.equal(paid.psi[seat],3);assert.deepEqual(paid.pools,[['party.'+recipient,6]]);
   // A transport retry of precisely the saved command, through a second worker.
   const retry=await page.evaluate(async()=>{
     const db=await new Promise((r,j)=>{const o=indexedDB.open('andnd-development-74');o.onsuccess=()=>r(o.result);o.onerror=()=>j(o.error)});
     const rows=await new Promise((r,j)=>{const o=db.transaction('ops').objectStore('ops').getAll();o.onsuccess=()=>r(o.result);o.onerror=()=>j(o.error)});
     db.close();
     const paid=rows.find(x=>x.row),w=new Worker('worker.js');
     const send=data=>new Promise((r,j)=>{
       w.onmessage=e=>{if(e.data.type!=='backup')r(e.data)};w.onerror=()=>j(Error('Retry worker'));w.postMessage(data);
     });
     await send({op:'resume'});
     const again=await send({op:'decision',request:paid.request});
     const clash=await send({op:'decision',request:{...paid.request,action:{op:'control'}}});
     w.terminate();
     return [again.duplicate,again.view.head,clash.type];
   });
   assert.deepEqual(retry,[true,paid.head,'error']);
   await go('porch');await go('village-1');await doIt('places');
   assert(await loc('#panel [data-do="use/enter-e4"]').isDisabled());await doIt('back');
   await go('interior-e2');await snap('inn');await checkpoint('inn');
   await go('village-1');for(let i=1;i<=19;i++)await use('leg-'+i);
   await doIt('more');await act('control');await use('fire');await use('tale');
   const camp=await checkpoint('before-fight');
   assert.deepEqual(camp.story,{heard:true,alarm:false,who:['host'],count:1});
   await snap('camp');await use('insult');
   let cast=false,fought=false,used=false;
   for(let i=0;i<30&&await loc('.ct-tracker').count();i++){
     const k=await loc('.ct-card[aria-current=true]').getAttribute('data-unit');
     if(!i){
       await snap('battle');const battle=await checkpoint('battle');
       assert.deepEqual(battle.story,{...camp.story,alarm:true});
       assert.equal(battle.room,camp.room);
       for(const key of ['hero','ally'])assert.deepEqual(battle.positions[key],camp.positions[key]);
     }
     if(k===seat&&!used){
       const beforeFocus=await checkpoint('before-focus');
       assert.equal(beforeFocus.bonus,1);assert.equal(beforeFocus.focus[seat],null);
       await doIt('abilities');await snap('focus');await act('focus/'+choice);
       const focused=await checkpoint('focus');
       assert.equal(focused.bonus,0);assert.equal(focused.actions,1);
       assert.equal(focused.focus[seat],choice);
       assert.equal(focused.draws,beforeFocus.draws);
       assert.deepEqual(focused.psi,beforeFocus.psi);
       const ready=await checkpoint('talent-ready');
       await doIt('abilities');await snap('abilities');await doIt('talent/'+talent);
       if(talent==='energy-beam')await doIt('element/'+talent+'/'+(seat==='ally'?'cold':'fire'));
       await snap('aim');
       const before=await checkpoint('aim');
       assert.equal(before.head,ready.head);
       const selector=seat==='hero'?'#bar [data-do=enemy]':'.ct-card[data-unit=enemy]';
       if(seat==='hero'){
         // Coordinates of the actual figure in the previously reviewed
         // phone13 aim frames. Confirm that the board receives the hit.
         const [x,y]=width===320?[78,308]:[94,373];
         assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y).id,[x,y]),'board');
         await page.touchscreen.tap(x,y);
       }else await click(selector);
       await loc('#table[data-serial="'+(before.serial+1)+'"]').waitFor();
       const after=await checkpoint('talent');
       assert.deepEqual(after.psi,before.psi);
       assert.equal(after.actions,0);assert.equal(after.bonus,0);assert.equal(after.focus[seat],choice);
       const line=after.events.at(-1);
       assert(line.includes(talent==='mind-thrust'?'Mind Thrust':'Energy Beam'));
       assert.match(line,/ vs DC [0-9]+ · (Failed|Saved)/);
       assert.equal(after.draws-before.draws,line.includes('Saved')?1:2);
       assert.equal(after.enemy===before.enemy,line.includes('Saved'));
       assert.equal(after.room,before.room);
       await snap('save');used=true;
     }else if(k===seat&&!cast){
       await charge(2);await act('confirm');cast=true;await snap('cast');
       const now=await checkpoint('battle-grant');
       assert.equal(now.psi[seat],1);assert.deepEqual(now.pools,[['party.'+recipient,12]]);
     // The Fighter can win initiative and end the encounter in one hit.
     // Save that attack for after the Mystic's turn, as in the Android run.
     }else if(cast&&await loc('#bar [data-do=attack]').count()){
       await act('attack');if(k!==seat)fought=true;
     }
     // A genuine loss leaves the tracker visible with no more player turns.
     // Never retry a missing control, mismatch, time-out or unexpected ending.
     if(await loc('.ct-tracker').count()){
       if(!await loc('#bar [data-do=end]').count()){
         const final=await checkpoint('defeat');
         assert.equal(final.events.at(-1),'Defeat');
         assert.deepEqual(final.hp,{hero:0,ally:0});
         await snap('defeat');
         out.defeats.push({width,seat,attempt,observations:out.observations.splice(first)});
         assert.equal(attempt,1,'Second defeat. No further campaign attempts.');
         return 'defeat';
       }
       await act('end');
     }
   }
   assert(used&&cast&&fought&&!await loc('.ct-tracker').count(),'Expected victory after both actors contributed');
   assert.equal((await checkpoint('victory')).room,camp.room);
   for(let i=19;i>=1;i--)await use('back-leg-'+i);
   await go('porch');await go('foyer');const last=await checkpoint('return');
   await page.reload();await loc('#table[data-place=foyer]').waitFor();
   const loaded=await checkpoint('offline');
   assert.deepEqual(loaded.focus,last.focus);
   assert.equal(loaded.focus[seat],loaded.hp[seat]>0?choice:null);
   assert.deepEqual(loaded.story,{...camp.story,alarm:true});
   assert.equal(last.head,loaded.head);assert.equal(loaded.psi[seat],1);assert.equal(loaded.spent.length,2);
   if(fault){
     const good=await fault('original');
     assert(good.sentinel&&good.count===loaded.serial);
     const alias=await fault('alias');
     assert.notEqual(alias.local,good.local);
     // The worker still holds a valid view. A changed local checkpoint must
     // stop a transfer even before the app is closed and reopened.
     await doIt('more');await doIt('replica');await doIt('more');
     await loc('#backup').filter({hasText:'Replica held'}).waitFor();
     assert.deepEqual(await fault('live'),alias);
     await snap('held');
     await page.reload();await loc('[data-area=retry]').waitFor();
     assert.equal(await loc('[data-area=create]').count(),0);
     assert.deepEqual(await fault('retained'),alias);
     await snap('kept');
     assert.deepEqual(await fault('restore'),good);
     await click('[data-area=retry]');await loc('#table[data-place=foyer]').waitFor();
     const version=await fault('version');
     assert.notEqual(version.remote,good.remote);
     await doIt('more');await doIt('replica');await doIt('more');
     await loc('#backup').filter({hasText:'Replica held'}).waitFor();
     assert.deepEqual(await fault('held'),version);
     await snap('mismatch');
     await doIt('replica');
     assert.deepEqual(await fault('restore'),good);
     await page.reload();await loc('#table[data-place=foyer]').waitFor();
     Object.assign(out.isolation,{good,alias,version,unchanged:true,heldWhileOpen:true});
   }
   await doIt('more');await doIt('replica');await doIt('more');
   await loc('#backup').filter({hasText:'Replica matches'}).waitFor({timeout:30000});
   const synced=await checkpoint('reconciled');
   assert(synced.matched&&last.head===synced.head);
   if(fault){
     const done=await fault('complete');
     assert(done.sentinel&&done.local===last.head&&done.remote===last.head&&!done.count);
     out.isolation.done=done;
   }
   await snap('replica');
   // Only the generated test parties. Transfer through the parent's pipe, with
   // no profile names or test secrets in the development evidence.
   const transcript=await page.evaluate(async()=>{
     const db=await new Promise((r,j)=>{const o=indexedDB.open('andnd-development-74');o.onsuccess=()=>r(o.result);o.onerror=()=>j(o.error)});
     const get=(box,key)=>new Promise((r,j)=>{
       const store=db.transaction(box).objectStore(box);
       const o=key===undefined?store.getAll():store.get(key);
       o.onsuccess=()=>r(o.result);o.onerror=()=>j(o.error);
     });
     const id=await get('local','current'),{s,h}=await get('local',id),packets=await get('ops');
     db.close();
     return {start:{id,seed:s.seed,draft:s.draft},head:h,packets:packets.sort((a,b)=>a.serial-b.serial)};
   });
   out.trips.push({width,seat,...transcript});
   out.summary.push({width,seat,recipient,decisions:last.serial,psi:last.psi[seat],retry:retry[0],matched:synced.matched,foyer:last.place,cast,fought});
 }catch(e){
   const text=await loc('body').innerText().catch(()=>'');
   out.errors.push(text.slice(-360));await snap('held').catch(()=>{});
   throw e;
 }finally{await context.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[2],headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--disable-component-update','--no-first-run']});
 try{
   for(const [w,k] of [[390,'hero'],[320,'ally'],[390,'ally'],[320,'hero']]){
     if(await visit(browser,w,k)==='defeat')await visit(browser,w,k,2);
   }
   assert.deepEqual(out.errors,[]);
 }
 finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(()=>console.log(JSON.stringify(out)));
