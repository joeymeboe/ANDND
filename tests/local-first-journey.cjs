'use strict';
// 4.1/4.2. One temporary desktop, unmodified release page and worker, and
// a fresh Chromium profile. Only the transport is substituted. The bridge
// refuses gameplay, so a fallback cannot accidentally pass this test.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {setup}=require('./house42-play.cjs'),room=require('./room-journey.cjs');
const campaign=name=>require('../campaign/'+name+'.cjs');
const api=campaign('offline/pack/index');
const url='https://appassets.androidplatform.net/ANDND-Play.html',width=390;
let phase='fixture';
const objectMenu=['1','walk'].includes(process.env.OBJECT_MENU);
const groups=process.env.ENCOUNTER_UI==='1'?require('./encounter-journey.cjs'):null;
const harvest=process.env.HARVEST_UI==='1';
const combat=harvest||!!groups||process.env.COMBAT_UI==='1';
const multilevel=process.env.MULTILEVEL_WALK==='1'?require('./multilevel-journey.cjs'):null;
const library=combat||process.env.LIBRARY_UI==='1';

// Use the existing disposable route through its first library visit. Replay
// signed choices to populate a real journal, with no city or phone data.
function seed(journal,engine,dm){
 if(multilevel)return multilevel.seed({journal,engine,dm,campaign,width});
 const dining=library||objectMenu||process.env.DINING_WALK==='1';
 let prefix;
 if(!dining){
   // Re-derive the approved prefix from archived QA data, never executable
   // deployment copies. The receipt importer checks every recorded head.
   dm.withPriorContent(reader=>require('./world75-house-fixture.cjs').seed(reader,
     campaign('offline/sync/engine').bind(reader,api.generation),null,'A',0,(revision,get)=>{
       if(revision<=17){
         const row=get();
         if(!revision)journal.create(row.play,row.snapshot);
         else journal.commit(row.play,revision-1,revision.toString(16).padStart(32,'0'),row.snapshot);
         prefix=row;
       }
     }));
   assert.equal(prefix.revision,17);
 }
 const play=dining?'c'.repeat(32):prefix.play;
 const K=campaign('game-runtime').Characters.house43.creator;
 const elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});
 const draft=library?K.party(harvest?K.adjust({...elf('mystic'),picks:{'mystic-order':['faceless'],'mystic-disciplines':['exp-soul-reaper']}}):elf('ranger'),elf('paladin')):dining?K.party(elf('paladin'),elf('wizard')):prefix.snapshot.draft;
 const seed=combat?1:dining?2:prefix.snapshot.state.play.seed;
 const input=(n,q)=>({play,width,operation:n.toString(16).padStart(32,'0'),...q});
 let cp=prefix??engine.entry(null,input(0,{op:'new',draft,seed})).next;
 if(!prefix)journal.create(play,cp.snapshot);
 function choose(match,index=0){
   const {view,stamp}=engine.inspect(cp);
   const choice=view.actions.filter(match)[index]?.id;
   assert(choice,'Missing fixture offer');
   const q=input(cp.revision+1,{op:'choose',choice,stamp,...(dining?{routine:0}:{})});
   cp=engine.entry(cp,q).next;
   journal.commit(play,cp.revision-1,q.operation,cp.snapshot);
 }
 if(dining){
   const rooms=campaign('dm-house-sources43').sources().rules.rooms;
   if(library)choose(a=>a.verb==='follow');
   for(const name of ['Portico','Foyer','Main hall',library?'Upper hall':'Dining room']){
     const id=dm.scene(engine.inspect(cp).state).actions.find(a=>a.verb==='go'&&rooms[a.destination].name===name).id;
     choose(a=>a.id===id);choose(a=>a.verb==='confirm');
   }
   if(library&&!combat){
     const before=dm.observe(engine.inspect(cp).state);
     choose(a=>a.label.startsWith('Inspect the door carvings'));choose(a=>a.verb==='confirm');
     const after=dm.observe(engine.inspect(cp).state);
     assert.equal(after.place,before.place);assert.deepEqual(after.position,before.position);
     const id=dm.scene(engine.inspect(cp).state).actions.find(a=>a.destination==='library').id;
     choose(a=>a.id===id);choose(a=>a.verb==='confirm');
   }
   if(objectMenu||library)return {play,
     trigger:combat?dm.scene(engine.inspect(cp).state).actions.find(a=>a.verb==='go'&&rooms[a.destination].name==='Third-floor landing').id:null,stamp:engine.inspect(cp).stamp,revision:cp.revision,prefs:cp.prefs};
   for(const dir of ['east','north','south','south'])choose(a=>a.label==='Step '+dir);
   choose(a=>a.verb==='check'&&a.label.includes('paneling'));choose(a=>a.verb==='confirm');
   assert.match(engine.inspect(cp).view.journal.at(-1).line,/No success/);
   return {play,stamp:engine.inspect(cp).stamp,revision:cp.revision,prefs:cp.prefs};
 }
 choose(a=>a.verb==='go'&&a.label.endsWith('· Upper hall'));
 choose(a=>a.verb==='confirm');
 assert.equal(cp.revision,19);
 if(process.env.REMEMBERED_WALK==='1'){
   for(const name of ['Main hall','Door 1']){
     choose(a=>a.verb==='go'&&a.label.endsWith('· '+name));
     choose(a=>a.verb==='confirm');
   }
   assert.equal(engine.inspect(cp).view.place,'Hunting den');
 }
 return {play,stamp:engine.inspect(cp).stamp,revision:cp.revision,prefs:cp.prefs};
}

function bridge(play){
 const key='andnd.campaign.bookmarks.1';
 if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify([play]));
 const f=window.fixture={play,local:[],walks:[],held:null,offline:sessionStorage.offline==='yes',fault:false,forbidden:0};
 f.signal=online=>{
   f.offline=!online;sessionStorage.offline=online?'no':'yes';
   window.dispatchEvent(new Event(online?'online':'offline'));
 };
 // Observe only status and the same presentation supplied to the game.
 const Native=window.Worker;
 // Playwright serializes each bridge alone. tests/automation-journey.cjs
 // exercises the same worker protocol against both installed listeners.
 function classify(d){
   if(!d||typeof d!=='object'||Array.isArray(d))return 'fault';
   const {status:s}=d;
   if(s!==undefined&&(!s||typeof s!=='object'||Array.isArray(s)||s.saveError!=null))return 'fault';
   if('saveState' in d){
     return Object.keys(d).length===3&&d.saveState===true&&typeof d.play==='string'&&
       d.play.trim()&&typeof s?.saving==='boolean'?'save':'fault';
   }
   if(!Number.isSafeInteger(d.id)||d.id<1)return 'fault';
   if('resumeStage' in d){
     const a=d.resumeStage;
     return Object.keys(d).length===2&&Array.isArray(a)&&a.length===5&&
       Array.from(a).every(Number.isFinite)?'progress':'fault';
   }
   if('retry' in d){
     return d.retry===true&&(d.reason===undefined||typeof d.reason==='string')&&
       Object.keys(d).every(k=>['id','retry','reason'].includes(k))?'retry':'fault';
   }
   if(d.ok!==true||'error' in d||'reason' in d||'saveError' in d)return 'fault';
   if(d.proof&&(!s||!d.value||typeof d.value!=='object'||Array.isArray(d.value)))return 'fault';
   return 'reply';
 }
 window.Worker=class extends Native{
   constructor(...args){
     super(...args);
     if(args[0]!=='/house-worker.js'||args[1]?.name)return;
     this.addEventListener('error',()=>{f.fault=true});
     this.addEventListener('messageerror',()=>{f.fault=true});
     this.addEventListener('message',({data})=>{
       const kind=classify(data);
       if(kind==='fault'){f.fault=true;return}
       window.journeyTrace?.received?.(data);
       if(data.status)f.status=data.status;
       if(kind!=='reply'||!data.value?.stamp)return;
       if(window.stepClock)stepClock.messages.push(['reply',performance.now()]);
       f.view=data.value;
       roomJourney.received({value:data.value,proof:data.value.stamp});
     });
   }
   postMessage(m,...rest){
     window.journeyTrace?.sent(m);
     if(m.op==='play'){
       f.local.push(m.command.op);
       if(m.command.op==='walk'&&typeof m.command.target==='object'){
         const {target,choice}=m.command,floor=f.view.frame.floor;
         const p=target.passage?floor.passages.find(a=>a.id===choice):
           floor.waypoints.find(a=>a.via===choice&&a.room===target.room&&a.deck===target.deck&&String(a.cell)===String(target.cell));
         f.walks.push({from:f.view.revision,steps:p.path.length});
       }
       if(window.stepClock)stepClock.messages.push([m.command.op,performance.now()]);
     }
     return super.postMessage(m,...rest);
   }
 };
 window.ZeroLink={ready:()=>true,cancel(){},send(id,raw){
   const q=JSON.parse(raw);
   if(!['hello','house-read','sync'].includes(q.op)||f.offline&&q.op!=='hello'){
     f.forbidden++;return false;
   }
   if(f.offline)return false;
   window.exchangeFixture(id,raw).then(rawReply=>{
     const deliver=()=>window.andndZeroReply(id,rawReply);
     const backed=q.kind==='snapshot'&&JSON.parse(rawReply).sync?.state==='backed';
     if(q.op==='sync'&&(q.kind==='get'&&!f.seenGet||(q.kind==='batch'||backed)&&!f.seenBatch)){
       if(q.kind==='get')f.seenGet=true;
       else f.seenBatch=true;
       f.held=q.kind;f.release=()=>{f.held=null;deliver()};
     }else deliver();
   },()=>{f.fault=true});
   return true;
 }};
}

async function main(){
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-local-first-'));
 let journal,peer,browser,page;
 const errors=[],batches=[],stats={batches:0,chunks:0,acks:0};
 const denyNested=process.env.NO_NESTED_WORKERS==='1';
 const headers=denyNested?{'Content-Security-Policy':"worker-src 'none'"}:{};
 const metrics={width,hostedCalls:0,uploads:0};
 try{
   const dm=campaign('dm-house43').open(),generation=api.generation;
   journal=campaign('session-journal40').open(directory);
   const engine=campaign('offline/sync/engine').bind(dm,generation);
   let initial;
   if(process.env.PRIOR_RULES)throw Error('Prior executable input unavailable. Use a verified checkpoint.');
   initial=groups?groups.seed(journal,engine,dm):seed(journal,engine,dm);
   peer=campaign('offline/sync/desktop').open({directory,dm,generation});
   const exchange=setup(api.compile(),stats,peer);
   const html=require('../game/build.cjs').assemble(),worker=campaign('offline/build-worker').build();
   phase='launch';
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
     args:['--disable-background-networking',...(combat?['--disable-gpu-rasterization']:[]),'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   const ctx=await browser.newContext({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:844},serviceWorkers:'block'});
   await ctx.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):
     r.request().url()===new URL('/house-worker.js',url).href?r.fulfill({contentType:'text/javascript',headers,body:worker}):r.abort());
   page=await ctx.newPage();
   page.setDefaultTimeout(20000);
   page.on('pageerror',err=>errors.push(err.name));
   await page.exposeFunction('exchangeFixture',(id,raw)=>{
     const q=JSON.parse(raw),response=JSON.parse(exchange(id,raw));
     if(q.op==='hello')Object.assign(response,{batch:1,dm:48,...q.snapshot===1?{snapshot:1}:{}});
     if(q.kind==='snapshot'&&response.sync?.state==='backed'){
       assert(Number.isSafeInteger(response.sync.count)&&response.sync.count>0);
       batches.push(response.sync.count);
     }
     if(q.op==='sync'&&q.kind==='batch'){
       assert.equal(response.sync.state,'batch');
       batches.push(response.sync.receipts.length);
     }
     if(q.op==='sync'&&q.kind!=='get')metrics.uploads++;
     return JSON.stringify(response);
   });
   await page.addInitScript(room.install);
   await page.addInitScript(bridge,initial.play);
   const ready=async revision=>{
     await page.waitForFunction(({revision,combat})=>fixture.fault||fixture.forbidden||CampaignApp.screen==='sessionRetry'||
       CampaignApp.screen==='sessionPlay'&&fixture.view?.revision===revision&&
       !document.querySelector('.rv-stop:not([hidden])')&&(combat?!!document.querySelector('.rv-room .rv-board'):roomJourney.centered()),{revision,combat});
     const result=await page.evaluate(()=>({stamp:fixture.view?.stamp,pending:fixture.status?.pending,
       revision:fixture.view?.revision,local:fixture.local,dm:DMConnect.canAsk(fixture.play),
       ok:!fixture.fault&&!fixture.forbidden&&CampaignApp.screen==='sessionPlay'}));
     assert(result.ok&&result.revision===revision&&result.stamp);
     return result;
   };
   const door=async(old,dest)=>{
     const steps=await page.evaluate(dest=>{
       const i=fixture.view.actions.findIndex(a=>a.verb==='go'&&a.label.endsWith('· '+dest));
       const label=fixture.view.actions[i].label;
       const path=fixture.view.frame.floor.passages?.find(p=>p.id===fixture.view.actions[i].id)?.path;
       const visible=[...document.querySelectorAll('.rv-room:not([hidden]):not([inert]) .rv-actions button')]
         .find(b=>b.querySelector('.rv-label')?.textContent===label);
       (visible||document.querySelector('#session-action-'+i)).click();
       return path?.length;
     },dest);
     assert(steps>0,'Expected an authorized adjacent doorway');
     await page.waitForFunction(({dest,rev})=>fixture.view.revision>rev&&fixture.view.place===dest,{dest,rev:old.revision});
     const arrived=await page.evaluate(()=>({revision:fixture.view.revision,rows:fixture.view.trail?.length}));
     assert(arrived.revision>=old.revision+2&&arrived.revision<=old.revision+steps+1);
     assert.equal(arrived.rows,arrived.revision-old.revision-1);
     const v=await ready(arrived.revision);
     assert.equal(v.local.at(-1),'walk');
     assert.equal(await page.evaluate(dest=>fixture.view.place===dest,dest),true);
     return v;
   };

   phase='download';
   await page.goto(url);
   await page.waitForFunction(()=>fixture.fault||fixture.held==='get'||DMConnect.status().includes('retrying'),null,{timeout:90000});
   assert.equal(await page.evaluate(()=>fixture.held),'get','Initial download failed before the first request');
   metrics.nestedWorkers=denyNested?'blocked':'allowed';
   phase='resume while checkpoint is in flight';
   await page.tap('#session-resume-0');
   assert(await page.evaluate(()=>!fixture.fault&&!fixture.forbidden&&fixture.held==='get'));
   await page.evaluate(()=>fixture.release());
   const loaded=await ready(initial.revision);
   assert(loaded.stamp===initial.stamp&&loaded.dm&&loaded.pending===0);
   assert.deepEqual(loaded.local,['resume']);
   metrics.downloadedOnResume=true;
   if(multilevel){
     phase='two flights and return';
     const result=await multilevel.run(page);
     assert(!errors.length&&batches.length>0&&!await page.evaluate(()=>fixture.fault||fixture.forbidden));
     const final=await page.evaluate(()=>({stamp:fixture.view.stamp,revision:fixture.view.revision}));
     await page.waitForFunction(()=>fixture.fault||fixture.forbidden||fixture.status.pending===0);
     const saved=journal.read(initial.play);
     assert.equal(saved.revision,final.revision);
     const rules=campaign('session-rule-preferences').open(directory);
     try{
       const prefs=rules.ensure(initial.play,saved.snapshot.initialRules??require('../game/optional-rules.js').defaults());
       assert.equal(engine.inspect(engine.wrap(initial.play,saved,prefs)).stamp,final.stamp);
     }finally{rules.close()}
     console.log(JSON.stringify({width,...result,prior:!!process.env.PRIOR_RULES,desktopMatches:true}));
     return;
   }
   if(process.env.STEP_TIMING==='1'){
     phase='one-square timing';
     await require('./step-timing.cjs')(page);
     assert(!errors.length&&!await page.evaluate(()=>fixture.forbidden||fixture.fault));
     phase='replay reached doorway steps';
     const final=await page.evaluate(()=>({stamp:fixture.view.stamp,revision:fixture.view.revision,prefs:fixture.view.rulePreferences}));
     await page.waitForFunction(()=>['batch','snapshot'].includes(fixture.held));
     await page.evaluate(()=>fixture.release());
     await page.waitForFunction(()=>fixture.fault||fixture.forbidden||fixture.status.pending===0);
     const saved=journal.read(initial.play);
     assert.equal(saved.revision,final.revision);
     const rules=campaign('session-rule-preferences').open(directory);
     try{
       const prefs=rules.ensure(initial.play,saved.snapshot.initialRules??require('../game/optional-rules.js').defaults());
       assert.deepEqual(prefs,final.prefs);
       assert.equal(engine.inspect(engine.wrap(initial.play,saved,prefs)).stamp,final.stamp);
     }finally{rules.close()}
     console.log('PASS exact final stamp after queued local walks and routine crossings');
     return;
   }

   if(combat){
     phase='combat HUD';
     const last=await (groups?.run??require(harvest?'./harvest-hud.cjs':'./combat-hud.cjs'))({page,loaded,ready,errors,trigger:initial.trigger});
     phase='sync combat';
     await page.evaluate(()=>fixture.signal(true));
     await page.waitForFunction(()=>fixture.fault||['batch','snapshot'].includes(fixture.held));
     await page.evaluate(()=>fixture.release());
     await page.waitForFunction(()=>fixture.fault||fixture.forbidden||DMConnect.canAsk(fixture.play)&&fixture.status.pending===0);
     const saved=journal.read(initial.play);
     assert(saved.revision===last.revision&&engine.inspect(engine.wrap(initial.play,saved,initial.prefs)).stamp===last.stamp);
     assert(!errors.length&&!await page.evaluate(()=>fixture.forbidden||fixture.fault));
     console.log('PASS · queued decisions synced to disposable desktop, final stamp matches, no hosted commands');
     return;
   }
   if(library){
     phase='Library layout';
     await require('./library-ui.cjs')({page,loaded,ready,errors});
     return;
   }
   if(objectMenu){
     phase='object menus';
     await require('./room-object-menu.cjs')({page,loaded,ready,errors});
     return;
   }
   if(process.env.DINING_WALK==='1'){
     await page.evaluate(()=>fixture.signal(false));
     let v=loaded;
     for(const square of [[3.5,2.5],[1.5,2.5]]){
       phase='tap around table '+square;
       const board=page.locator('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
       await board.scrollIntoViewIfNeeded();
       const target=await page.evaluate(square=>{
         document.querySelector('#session-room .rv-locate').click();
         const f=fixture.view.frame;
         // Chairs cover the centers. Tap the exposed aisle on the
         // outside of the chosen square in each direction.
         const chosen=roomJourney.candidates(false,square,square[0]<2.5?-.34:.34)[0];
         return {x:chosen?.x,y:chosen?.y,count:chosen?.points.length,routes:f.walk.routes.length,
           exit:f.portals.some(p=>p.label.endsWith('· Main hall')),
           stepButtons:[...document.querySelectorAll('button')].filter(b=>b.getClientRects().length&&
             /Step (north|south|east|west)/.test(b.innerText)).length};
       },square);
       assert(target.exit&&target.routes===9&&!target.stepButtons&&target.count===6,JSON.stringify(target));
       await page.touchscreen.tap(target.x,target.y);
       assert(await page.evaluate(n=>fixture.local.length===n+1,v.local.length),'Tap did not start a walk');
       v=await ready(v.revision+target.count);
       assert.equal(v.local.at(-1),'walk');
       assert.deepEqual(await page.evaluate(()=>{
         const f=fixture.view.frame;return f.orbit.points[f.actors[0]].slice(0,2);
       }),square);
     }
     phase='leave dining room';
     const back=await door(v,'Main hall');
     assert.deepEqual(back.local,['resume','walk','walk','walk']);
     assert(!errors.length);
     console.log(JSON.stringify({width,failedPerception:true,taps:2,steps:12,visibleStepButtons:0,returned:true}));
     return;
   }

   if(process.env.REMEMBERED_WALK==='1'){
     phase='attach companion';
     await page.evaluate(()=>fixture.signal(false));
     const toggle=async verb=>{
       const i=await page.evaluate(v=>fixture.view.actions.findIndex(a=>a.verb===v),verb);
       assert(i>=0,verb);
       await page.tap('#session-action-'+i);
     };
     await toggle('follow');
     await ready(initial.revision+1);
     const origin=await page.evaluate(()=>fixture.view.frame.walk.key);
     const tapMemory=async (following,returnTo)=>{
       const board=page.locator('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
       await board.scrollIntoViewIfNeeded();
       const aim=await page.evaluate(({following,returnTo})=>{
         const f=fixture.view.frame;
         if(!!f.walk.following!==following)return null;
         document.querySelector('#session-room .rv-overview').click();
         const t=roomJourney.candidates(true).find(t=>!t.deck&&t.path.length>1&&(!returnTo||returnTo===t.room));
         return t&&{...t,rev:fixture.view.revision};
       },{following,returnTo});
       assert(aim,'No projected target');
       await page.touchscreen.tap(aim.x,aim.y);
       await page.waitForFunction(({room,cell})=>{
         const f=fixture.view.frame;
         return f?.walk?.key===room&&!document.querySelector('.rv-stop:not([hidden])')&&
           cell.every((x,i)=>x===Math.floor(f.orbit.points[f.actors[0]][i]+f.floor.offset[i]));
       },aim);
       const v=await page.evaluate(()=>({revision:fixture.view.revision,following:!!fixture.view.frame.walk.following,
         actors:fixture.view.frame.actors.length}));
       assert.equal(v.following,following);
       assert.equal(v.actors,following?2:1);
       return v.revision-aim.rev;
     };
     phase='walk to dim room';
     const out=await tapMemory(true);
     phase='park companion';
     await toggle('stay');
     await ready(initial.revision+2+out);
     phase='return to dim room';
     const back=await tapMemory(false,origin);
     assert(out>4||back>4);
     assert(!errors.length&&await page.evaluate(()=>!fixture.fault&&!fixture.forbidden));
     phase='sync remembered journey';
     const end=await page.evaluate(()=>({stamp:fixture.view.stamp,revision:fixture.view.revision,
       pending:fixture.status.pending,walks:fixture.walks,
       doors:fixture.view.revision-fixture.walks[0].from-1-fixture.walks.reduce((n,r)=>n+r.steps,0)}));
     assert.equal(end.walks.length,2,'One continuous walk per destination');
     assert(end.pending>0&&end.doors>=4);
     await page.evaluate(()=>{fixture.seenBatch=true;fixture.signal(true)});
     await page.waitForFunction(()=>fixture.fault||fixture.forbidden||
       DMConnect.canAsk(fixture.play)&&fixture.status.pending===0);
     const saved=journal.read(initial.play);
     assert.equal(engine.inspect(engine.wrap(initial.play,saved,initial.prefs)).stamp,end.stamp);
     assert(!errors.length&&await page.evaluate(()=>!fixture.fault&&!fixture.forbidden));
     console.log(JSON.stringify({width,out,back,doors:end.doors,follow:true,stay:true,offline:true,
       pending:end.pending,batches,desktopMatches:true}));
     return;
   }

   phase='online walking';
   const board=page.locator('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
   await board.scrollIntoViewIfNeeded();
   const aim=await page.evaluate(()=>{
     document.querySelector('#session-room .rv-locate').click();
     const p=roomJourney.candidates()[0];
     return p&&{x:p.x,y:p.y,count:p.points.length};
   });
   assert(aim&&aim.count>1,'Expected clear reachable route');
   await page.touchscreen.tap(aim.x,aim.y);
   const online=await ready(initial.revision+aim.count);
   assert.deepEqual(online.local,['resume','walk']);
   assert(!online.dm&&online.pending===aim.count);
   metrics.onlineSquares=aim.count;
   phase='offline passage';
   await page.evaluate(()=>fixture.signal(false));
   const offline=await door(online,'Library');
   assert(!offline.dm&&offline.pending===online.pending+offline.revision-online.revision);
   metrics.queuedBeforeReload=offline.pending;
   metrics.hostedCalls+=await page.evaluate(()=>fixture.forbidden);

   phase='offline reload';
   await page.reload();
   await page.waitForFunction(()=>DMConnect.phase==='offline'&&DMConnect.local.local(fixture.play));
   await page.tap('#session-resume-0');
   const reopened=await ready(offline.revision);
   assert(reopened.stamp===offline.stamp&&reopened.pending===offline.pending&&!reopened.dm);
   metrics.restored=true;
   phase='automatic reconnect';
   await page.evaluate(()=>fixture.signal(true));
   await page.waitForFunction(()=>fixture.fault||['batch','snapshot'].includes(fixture.held));
   assert(await page.evaluate(()=>['batch','snapshot'].includes(fixture.held)&&DMConnect.linked()));
   phase='move during stalled upload';
   const back=await door(reopened,'Upper hall');
   assert(!back.dm&&back.pending===offline.pending+back.revision-reopened.revision);
   metrics.queuedWithAckHeld=back.pending;
   assert(await page.evaluate(()=>['batch','snapshot'].includes(fixture.held)));
   phase='drain';
   await page.evaluate(()=>fixture.release());
   await page.waitForFunction(()=>fixture.fault||fixture.forbidden||
     DMConnect.canAsk(fixture.play)&&fixture.status.pending===0);
   const drained=await ready(back.revision);
   metrics.hostedCalls+=await page.evaluate(()=>fixture.forbidden);
   assert(drained.dm&&drained.pending===0&&drained.stamp===back.stamp);
   assert(!errors.length&&!metrics.hostedCalls);
   const saved=journal.read(initial.play);
   assert(saved.revision===back.revision&&
     engine.inspect(engine.wrap(initial.play,saved,initial.prefs)).stamp===back.stamp);
   assert(batches.length&&batches.some(n=>n>1)&&metrics.uploads<back.pending);
   console.log(JSON.stringify({...metrics,batches,desktopMatches:true,dmRestored:true},null,2));
 }catch(e){
   if(multilevel||objectMenu||combat||process.env.STEP_TIMING)console.error(e.stack?.slice(0,750));
   const status=await page?.evaluate(()=>({screen:CampaignApp.screen,online:DMConnect.phase,
     worker:fixture.local,held:fixture.held,fault:fixture.fault,forbidden:fixture.forbidden,
     state:fixture.status?.state,pending:fixture.status?.pending,revision:fixture.view?.revision,
     waypoints:fixture.view?.frame?.floor?.waypoints?.length,following:fixture.view?.frame?.walk?.following})).catch(()=>null);
   console.error('HOLD',phase,e.name,e.stack?.match(/local-first-journey.cjs:\d+/g)?.slice(0,4),errors,status);
   if(process.env.DINING_WALK==='1'&&e.code==='ERR_ASSERTION')console.error(e.message.slice(0,140));
   process.exitCode=1;
 }finally{
   await browser?.close();
   peer?.close();journal?.close();
   fs.rmSync(directory,{recursive:true,force:true});
 }
}
module.exports={bridge};
if(require.main===module)main().catch(e=>{console.error('HOLD',phase,e.name);process.exitCode=1});
