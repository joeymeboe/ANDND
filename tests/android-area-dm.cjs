// On fresh test-only 0.15 use AREA_DM=legacy with SERIAL OLD.apk, then
// android-area-install.py prepare SERIAL OLD.apk NEW.apk WRONG.apk.
// Prepare a 0.15 draft via AREA_DM=prepare with SERIAL OLD.apk, then run
// android-area-install.py install SERIAL OLD.apk NEW.apk (carry if already
// granted package-install access). Run AREA_DM=story and rolls on the
// upgrade and AREA_DM=board on a separate clean install. For 0.16 pass
// SERIAL OLD.apk NEW.apk --fresh. AREA_DM=dense, pressure, timing and
// background run separately. Run background after timing on that profile.
// Never use a private campaign or a live save in this fixture.
'use strict';
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {guard,launch,dismissTutorial,read,wait,shot,tap,touch,stop,slots,mode,runFixture,rpc}=require('./android-controls.cjs');
const {shell,saves,hash,prefs}=require('./android-area.cjs');
const {screen,sq,action,type,restored,current,selection}=require('./android-area-play.cjs');
const words='I promise Tess I will return.';
const draftCommand=' I go to Watch room! ';
const pkg='io.joey.briarwick';

async function legacy(){
 if(await read('AreaUI.screen==="shelf"'))await tap('areaLane');
 if(await read('!Bell.state')){
   for(const id of ['pickFighter','beginQuest','meetAlly','recruit','interact','accept'])await tap(id);
 }
 await wait('!paused && Bell.state?.story===1 && !game.steps.length && !dirty && !saveAt');
 const records=await slots();assert(records.every(Boolean));
 await stop();await wait('!paused && Bell.state?.story===1');
 assert.deepEqual(await slots(),records);
 console.log('PASS retained two quest generations before setting up the test inbox',...records.map(hash));
}
async function prepare(){
 if(await read('!AreaUI.visible()')){await tap('pause');await tap('adventures')}
 await screen('shelf');assert((await slots()).every(Boolean));
 await tap('ferry');await tap('areaMenu');await tap('areaNew');await tap('areaFresh');
 await action('take');await action('show');await tap('areaAsk');
 await type('areaText',words);await delay(400);
 assert.equal((await current()).draft,words);await restored('pre-upgrade DM draft','ask');
 console.log('PASS draft staged in 0.15 before the installer',...(await slots()).map(hash));
}

async function story(){
 await screen('ask');assert.equal((await current()).draft,words);
 assert.equal(await read('document.getElementById("areaText").value'),words);
 const s=(await current()).play;
 await tap('sendDM');await screen('read');await restored('post-upgrade proposed dialogue','read');
 const pending=(await current()).play;
 assert.equal(pending.pending.action.verb,'say');assert.equal(pending.memory.length,s.memory.length);
 await shot('story-confirm');await action('confirm');await restored('committed dialogue','read');
 const committed=(await current()).play;
 assert.equal(committed.memory.length,1);assert.equal(committed.memory[0].text,words);
 assert.equal(committed.revision,s.revision+2);
 assert(!committed.pending);assert.equal((await current()).draft,'');
 await tap('areaMenu');await tap('areaHome');await screen('shelf');
 console.log('PASS retained draft through update, proposed once, one remembered reply after confirmation');
}

async function press(kind,value){
 const target='[data-'+kind+'="'+value+'"]';
 await wait('!!document.querySelector('+JSON.stringify(target)+')');
 const pt=await read(`(()=>{
   const x=document.querySelector(${JSON.stringify(target)});
   if(x.disabled)return null;x.scrollIntoView({block:'nearest'});
   const b=x.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};
 })()`);
 assert(pt);await touch(pt);
}
const dm=button=>press('dm',button);
const tac=button=>press('tac',button);

async function seededBoard(){
 await screen('shelf');
 // Seed only a new test play. Do not change an existing play's random state.
 const previous=await selection();
 const has=previous.slots.some(x=>x.area.campaign==='beacon-watch');
 if(has){
   await read(`(()=>{
     const v=AreaUI.vault;
     const area=v.data.slots.find(x=>x.area.campaign==='beacon-watch').area;
     const b=AreaStore.fresh(area);b.play.seed=b.play.random=3;
     v.commit(AreaStore.add(v.data,b,'shelf'));return true;
   })()`);
 }else{
   await read(`(()=>{
     const draw=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=x=>{
       if(x instanceof Uint32Array&&x.length===1){delete crypto.getRandomValues;x[0]=3;return x}
       return draw(x);
     };
     return true;
   })()`);
 }
 await tap('beacon');await screen('board');
 await wait('!!document.querySelector(".sq-board canvas")');
 const book=await current();assert.equal(book.board.startSeed,3);
 assert.deepEqual((await selection()).slots.slice(0,-1),previous.slots);
}
async function backToShelf(){
 if(await read('!!AreaUI.vault.current.board?.battle')){
   await tac('pause');await tac('leave-map');await screen('read');
 }
 await tap('areaMenu');await tap('areaHome');await screen('shelf');
}
async function board(){
 await seededBoard();
 const first=(await current()).board;
 await sq('ask');await type('sqText',draftCommand);
 await restored('map draft','board');
 assert.equal(await read('document.getElementById("sqText").value'),draftCommand);
 await dm('send');assert((await current()).tacticalDraft.pending);
 await restored('map confirmation','board');await shot('map-confirm');
 await dm('edit');assert.equal(await read('document.getElementById("sqText").value'),draftCommand);
 await dm('back');assert.deepEqual((await current()).board,first);
 assert(!(await current()).tacticalDraft);
 await sq('engage');await wait('AreaUI.vault.current.board.battle?.pending?.kind==="shield"');
 await tac('ask');await shot('reaction-choice');
 const actions=await read('[...document.querySelectorAll(".dm-choices button")].map(el=>el.innerText)');
 assert.deepEqual(actions,['Cast Shield','Pass']);
 const pick=await read('document.querySelector(".dm-choices button").dataset.dm');
 await dm(pick);await restored('reaction preview','board');await shot('reaction-confirm');
 assert.equal((await current()).board.actors.hero.slots[0],4);
 await dm('confirm');await restored('confirmed reaction','board');
 const cast=await current();assert.equal(cast.board.actors.hero.slots[0],3);
 assert.deepEqual(cast.tacticalLog.map(e=>e.actor),['hero']);
 assert(!cast.tacticalDraft);
 const swing='I attack the Dire wolf';
 await tac('ask');await type('sqText',swing);await dm('send');
 await restored('companion attack preview','board');await dm('confirm');
 await restored('confirmed companion attack','board');
 const attack=await current();
 assert.equal(attack.board.battle.units.ally.extra,1);
 assert.deepEqual(attack.tacticalLog.map(e=>e.actor),['hero','ally']);
 assert.equal(attack.tacticalLog[1].input.text,swing);
 assert(await read('!!AreaStore.inspect(AreaUI.vault.current,true)'));
 console.log('PASS map draft, cancelled movement, reaction owner, one slot, fighter turn, extra attack and exact input');
 await backToShelf();
}

async function rolls(){
 await screen('shelf');
 const area={format:1,campaign:'local',area:'shoal',revision:1,rules:'5e-2014',title:'The Shoal',entry:'bay',
   places:[{id:'bay',name:'Breakwater',text:'The waves are quiet.'}],items:[],routes:[],people:[],clock:null,
   facts:[{id:'f',text:'A trail.',knows:[]},{id:'g',text:'No trail.',knows:[]}],
   events:[{id:'spot',on:'check',label:'Search',at:'bay',skill:'Perception',dc:10,fact:'f'},
     {id:'table',on:'draw',at:'bay',label:'Choose',results:['f','g']}]};
 const previous=await selection();
 await read(`(()=>{
   const v=AreaUI.vault;
   v.commit(AreaStore.add(v.data,AreaStore.fresh(Area.read(Area.pack(${JSON.stringify(area)})))));
   return true;
 })()`);
 await stop();await screen('read');
 for(const [verb,cut] of [['check',1],['draw',2]]){
   await action(verb);
   const prior=(await current()).play,generation=await read('AreaUI.vault.revision');
   assert.equal(prior.pending.action.verb,verb);
   // Stop the synchronous call at just one verified durable boundary. This
   // fixture then kills the process before any further writes are attempted.
   const expected=await read(`(()=>{
     const v=AreaUI.vault,b=v.current;
     const command=AreaPlay.request(b.area,b.play,{verb:'confirm'});
     const complete=AreaPlay.step(b.area,b.play,command);
     const commit=v.commit.bind(v);let n=0;
     v.commit=next=>{commit(next);if(++n===${cut})throw Error('fixture pause')};
     try{v.send(command)}catch{}
     return complete;
   })()`);
   const at=await current();assert(at.reserved);
   assert.deepEqual(at.play,prior);assert.equal(Boolean(at.reserved.result),cut===2);
   assert.equal(await read('AreaUI.vault.revision'),generation+cut);
   if(at.reserved.result)assert.deepEqual(at.reserved.result.roll,expected.rolls.at(-1));
   await stop();await screen('read');
   assert.deepEqual((await current()).play,expected);assert(!(await current()).reserved);
   assert.equal(await read('AreaUI.vault.revision'),generation+3);
   await restored('finished '+verb,'read');
   assert.equal((await current()).play.rolls.length,prior.rolls.length+1);
   console.log('PASS',verb,'interrupted after verified commit',cut,'of 3, uninterrupted result and no duplicate draw');
 }
 assert.deepEqual((await selection()).slots.slice(0,-1),previous.slots);
 await backToShelf();
}

function pss(){
 const text=shell('dumpsys','meminfo',pkg);
 const matched=text.match(/TOTAL PSS:\s*(\d+)/);
 assert(matched,'Expected main process PSS');
 return +matched[1];
}
async function frames(){
 // Android WebView performance timeline. Measure the frame interval, not GPU
 // render time. Avoid polling the emulator for every sample.
 await read(`(()=>{
   const times=window.__frames=[];
   let prior;const frame=now=>{
     if(prior!=null)times.push(now-prior);
     prior=now;if(times.length<24)requestAnimationFrame(frame);
   };
   requestAnimationFrame(frame);return true;
 })()`);
 await wait('__frames.length===24');
 const rows=(await read('__frames')).sort((a,b)=>a-b);
 return {medianFrameMs:Math.round(rows[12]),p95FrameMs:Math.round(rows[22])};
}

async function timing(){
 await screen('shelf');
 const fs=require('node:fs');
 const apkBytes=fs.statSync(process.argv[4]).size;
 const webview=shell('dumpsys','webviewupdate').match(/com\.google\.android\.webview,?\s+(\d+(?:\.\d+)+)/);
 const free=()=>Number(shell('df','-k','/data').split('\n').at(-1).trim().split(/\s+/)[3]);
 const before=free();
 console.log('PROFILE',shell('wm','size'),shell('wm','density'),'WebView',webview?.[1]||'unknown','APK bytes',apkBytes,'free KiB',before);
 console.log('METRIC process-cold WebView navigation and paint. PSS covers only main Android process. No GPU, battery or physical phone certification.');
 console.log('BUDGET software emulator screening. FCP <= 8000 ms, tap to next frame <= 1000 ms, frame p95 <= 500 ms, main-process PSS <= 384 MiB, APK <= 24 MiB.');
 for(let i=1;i<=3;i++){
   await stop();await screen('shelf');
   await wait('performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd>0');
   const nav=await read(`(()=>{
     const n=performance.getEntriesByType('navigation')[0];
     const fcp=performance.getEntriesByName('first-contentful-paint')[0];
     return {domMs:Math.round(n.domContentLoadedEventEnd),paintMs:fcp?Math.round(fcp.startTime):null};
   })()`);
   const shelfKiB=pss();await seededBoard();
   await sq('lead-ally');await wait('AreaUI.vault.current.board.selected==="ally"');
   const frame=await frames();
   await read(`(()=>{
     const e=document.querySelector('[data-sq="go-enter"]');
     e.addEventListener('pointerdown',()=>{
       const start=performance.now();
       requestAnimationFrame(()=>window.__tapFrame=performance.now()-start);
     },{once:true});return true;
   })()`);
   await sq('go-enter');
   await wait('AreaUI.vault.current.board.floor==="room"&&!AreaUI.vault.current.board.walk');
   const tapFrameMs=await read('Math.round(window.__tapFrame)');
   const roomKiB=pss();
   await sq('go-leave');
   await wait('AreaUI.vault.current.board.floor==="yard"&&!AreaUI.vault.current.board.walk');
   await sq('engage');await wait('AreaUI.vault.current.board.battle?.pending?.kind==="shield"');
   const combatKiB=pss();
   await tac('accept');await wait('!AreaUI.vault.current.board.battle.pending');
   assert.equal((await current()).board.actors.hero.slots[0],3);
   await restored('timing trial '+i,'board');
   const resumedKiB=pss();
   const within=nav.paintMs>0&&nav.paintMs<=8000&&Number.isFinite(tapFrameMs)&&tapFrameMs<=1000&&
     frame.p95FrameMs<=500&&Math.max(shelfKiB,roomKiB,combatKiB,resumedKiB)<=384*1024&&apkBytes<=24*1024*1024;
   console.log('SAMPLE',JSON.stringify({run:i,...nav,...frame,tapFrameMs,shelfKiB,roomKiB,combatKiB,resumedKiB,within}));
   await backToShelf();
 }
 console.log('PASS three fixed-seed cold start, exploration, battle and restart trials. Ending free KiB',free());
}

async function pressure(){
 await screen('shelf');
 const prior=await saves(),data=await selection(),revision=await read('AreaUI.vault.revision');
 const free=()=>Number(shell('df','-k','/data').split('\n').at(-1).trim().split(/\s+/)[3]);
 console.log('PROFILE native write recovery free KiB',free());
 // Exceed the native document limit, never the host disk. This fails before
 // opening a destination or replacing any existing generation.
 assert(await read(`(()=>{
   const value='x'.repeat(2097153);
   const key=AreaStore.key;
   return !AreaDisk.exportPlay('tooLarge',value)&&
     !AreaDisk.write(key,0,AreaDisk.read(key,0),AreaDisk.read(key,1),value);
 })()`));
 await restored('rejected oversize document and generation','shelf');
 const folder='no_backup/campaign-v1';
 const change='AreaUI.vault.commit({...AreaUI.vault.data,large:!AreaUI.vault.data.large})';
 shell('run-as',pkg,'chmod','500',folder);
 try{
   assert(await read(`(()=>{try{${change};return false}catch{return true}})()`));
   assert.deepEqual(await saves(),prior);
   assert.deepEqual(await selection(),data);
   await stop();await screen('shelf');
   assert.deepEqual(await saves(),prior);assert.deepEqual(await selection(),data);
 }finally{
   shell('run-as',pkg,'chmod','700',folder);
 }
 await read(change+';true');
 assert.equal(await read('AreaUI.vault.revision'),revision+1);
 assert.deepEqual(await selection(),{...data,large:!data.large});
 await restored('successful single retry after denied native write','shelf');
 await read(change+';true');
 assert.deepEqual(await selection(),data);
 console.log('PASS app-private write denied, exact recovery and one successful retry, free KiB',free());
}

async function background(){
 if(await read('AreaUI.screen==="shelf"'))await tap('beacon');
 await screen('board');
 const book=await current(),bytes=await saves();
 assert(book.board.battle&&!book.board.battle.pending);
 assert.equal(book.board.battle.active,'ally');
 const pid=shell('pidof',pkg);
 shell('input','keyevent','HOME');
 await delay(500);
 const foreground=shell('dumpsys','activity','activities').split('\n').find(s=>s.includes('topResumedActivity'));
 assert(foreground&&!foreground.includes(pkg));
 await delay(5000);
 shell('am','start','-W','-n',pkg+'/.MainActivity');
 await delay(800);
 assert.equal(shell('pidof',pkg),pid);await screen('board');await wait('document.visibilityState==="visible"');
 assert.deepEqual(await saves(),bytes);assert.deepEqual(await current(),book);
 console.log('PASS five seconds backgrounded on a player turn. Same process, action, turn order, time and generations.');
}

async function dense(){
 await screen('shelf');const old=await saves();
 const tower=require('./square-handoff.cjs').tower();
 // Mount the public large-map fixture transiently. No injected book or save.
 await read(`(()=>{
   const host=document.createElement("div");host.id="stress";
   host.style.cssText='position:fixed;inset:0;z-index:10000';
   document.body.append(host);
   for(const type of ['pointerdown','pointerup','click'])host.addEventListener(type,e=>{
     if(window.__events)window.__events.push([e.type,Math.round(e.clientX),Math.round(e.clientY),e.target.tagName]);
   },true);
   const d=${JSON.stringify(tower)};
   const states=[Square.create(d,11,"wizard")];
   for(let i=0;i<11;i++){
     const approach=Square.step(d,states.at(-1),{kind:"passage",id:"up"+i});
     states.push(Square.step(d,approach,{kind:"finish"}));
   }
   window.__deck=i=>{
     const mount=Board3D.mount;
     Board3D.mount=(node,options)=>mount(node,options,(_,unit)=>{window.__hit=unit?.id||null});
     try{SquareUI.mount(host,{map:d,state:states[i],save:()=>false,close(){}})}
     finally{Board3D.mount=mount}
     window.__before=JSON.stringify(states[i]);
     return true;
   };
   return true;
 })()`);
 let views=0,centers=0,missed=0,overlaps=0,labels=0,blocked=0;
 try{
   for(const rotation of [0,1]){
     shell('wm','user-rotation','lock',String(rotation));
     await wait(rotation?'innerWidth>innerHeight':'innerWidth<innerHeight');
     for(const i of [0,5,10,11]){
       await read('__deck('+i+')');await delay(500);
       for(const rotated of [false,true]){
         if(rotated){
           const c=await read(`(()=>{const r=document.querySelector("#stress .sq-field").getBoundingClientRect();
             return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
           // Pace the drag and lift. A zero-duration fling can leave Android
           // consuming the next tap to stop inertial scrolling.
           for(const [type,dx] of [['touchStart',-26],['touchMove',-13],['touchMove',8],['touchMove',26],['touchEnd',0]]){
             await rpc('Input.dispatchTouchEvent',{type,touchPoints:dx?[{x:c.x+dx,y:c.y}]:[]});
             await delay(type==='touchMove'&&dx===26?130:55);
           }
           await delay(500);
         }
         const report=await read(`(()=>{
           const scene=SquareUI.current,s=scene.surface,board=document.querySelector("#stress .sq-board");
           const r=board.getBoundingClientRect();
           const who={Elara:'hero',Rowan:'ally',Wolf:'guardian'};
           const names=[...board.querySelectorAll('.t-board text')].filter(t=>who[t.textContent]);
           const rects=names.map(t=>t.getBoundingClientRect());
           const reset=board.querySelector('.b3-reset');if(reset)rects.push(reset.getBoundingClientRect());
           const overlap=rects.some((a,k)=>rects.slice(k+1).some(b=>
             Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)));
           const hits=names.map((t,i)=>{
             const b=rects[i];
             return {id:who[t.textContent],x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2),
               clipped:b.left<r.left||b.right>r.right||b.top<r.top||b.bottom>r.bottom};
           });
           let centers=0,missed=0;
           for(const cell of s.grid.cells){
             if(cell.block)continue;
             const p=s.cam.xy(s.xy(cell)),e=document.elementFromPoint(r.x+p.x,r.y+p.y);
             if(e?.dataset.q!==String(cell.q)||e.dataset.r!==String(cell.r))missed++;
             centers++;
           }
           return {match:window.__before===JSON.stringify(scene.state),angle:s.cam.angle,centers,missed,hits,overlap};
         })()`);
         assert(report.match&&report.centers>0);assert.equal(report.hits.length,i===11?3:2);
         assert(rotated?report.angle<-.4:report.angle>-.2);
         views++;centers+=report.centers;missed+=report.missed;
         if(report.overlap)overlaps++;
         // A tap arms the next orbit around that unit. Restore the original
         // pivot before measuring the default full-board camera again.
         await read('window.__pivot=SquareUI.current.surface.cam.pivot;true');
         for(const {id,x,y,clipped} of report.hits){
           labels++;await read('window.__events=[];window.__hit="unset"');
           await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
           await delay(70);
           await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
           await delay(280);
           const {picked,events}=await read('({picked:window.__hit,events:window.__events})');
           if(clipped||picked!==id){
             blocked++;console.log('MISS label',JSON.stringify({i,rotation,rotated,id,picked,x,y,clipped,events}));
           }
         }
         await read('SquareUI.current.surface.cam.pivot=window.__pivot;delete window.__pivot;true');
         if(i===10&&rotated)await shot('dense-'+rotation);
       }
     }
   }
 }finally{
   shell('wm','user-rotation','lock','0');
   await read('SquareUI.unmount();document.getElementById("stress")?.remove();delete window.__deck;delete window.__before;delete window.__hit;true');
   shell('wm','user-rotation','free');
 }
 assert.deepEqual(await saves(),old);
 console.log('OBSERVED Android dense public map',views,'views,',centers,'centers,',missed,'missed,',overlaps,'label intersections,',labels,'label taps,',blocked,'failed');
 assert.equal(missed,0);assert.equal(overlaps,0);assert.equal(blocked,0);
}
const cases={legacy,prepare,story,board,rolls,timing,pressure,background,dense};
async function run(){
 guard('0.15','0.16');
 const test=process.env.AREA_DM;
 assert.equal(mode==='--fresh',!['legacy','prepare'].includes(test));
 assert(Object.hasOwn(cases,test));
 assert.equal(shell('settings','get','global','wifi_on'),'0');
 await launch();await dismissTutorial();
 const prior=await slots(),updates=prefs();
 await cases[test]();
 if(test==='legacy')return;
 assert.deepEqual(await slots(),prior);assert.equal(prefs(),updates);
 console.log('PASS',test,'Bell Lane and update preferences unchanged');
}
runFixture(run);
