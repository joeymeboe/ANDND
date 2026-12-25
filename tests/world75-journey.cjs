'use strict';
// No player profile or hosted game. A disposable desktop provides the signed
// House pack and the archived QA prefix. Disconnect before the last exit.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const camp=name=>require('../campaign/'+name+'.cjs');
const {bridge}=require('./local-first-journey.cjs'),{install}=require('./room-journey.cjs');
const {setup}=require('./house42-play.cjs'),{seed}=require('./world75-house-fixture.cjs');
const {launch,tap,wait,pk,prefix,storage}=require('./world74-play-helper.cjs');
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const out=path.resolve(__dirname,'../private/world75/journey'),report=path.resolve(__dirname,'../evidence/production/world75/journey');
const Area=require('../game/area.js');
async function house(){
 const db=await new Promise((ok,fail)=>{
   const req=indexedDB.open('andnd.house.saves.2');
   req.onsuccess=()=>ok(req.result);req.onerror=fail;
 });
 try{
   // The worker may append a rescue pin at first restart. Compare the
   // complete primary, mirror and prior envelopes (including queued data).
   const store=db.transaction('plays').objectStore('plays'),id=fixture.play;
   const rows=await Promise.all([id,[id,1],[id,2]].map(k=>new Promise((ok,fail)=>{
     const req=store.get(k);
     req.onsuccess=()=>ok(req.result??null);req.onerror=fail;
   })));
   if(!rows[0]||rows[0]!==rows[1])throw Error('Missing House mirror');
   return rows.map(r=>Area.hash(JSON.stringify(r)));
 }finally{db.close()}
}
async function run(browser,html,worker,pack,name,width){
 const old=name==='B',directory=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-world75-'));
 const dm=camp('dm-house43').open(),generation=pack.manifest.generation,journal=camp('session-journal40').open(directory);
 let peer,ctx,p,stage='setup';
 try{
   const {play,revision}=seed(dm,camp('offline/sync/engine').bind(dm,generation),journal,name,old?0:5);
   peer=camp('offline/sync/desktop').open({directory,dm,generation});
   const exchange=setup(pack,{chunks:0,batches:0,acks:0},peer);
   const id=Area.hash(JSON.stringify(['andnd.world75',pk.id,play])).slice(0,32),key=prefix+id;
   ctx=await browser.newContext({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===390?844:700},serviceWorkers:'block'});
   await ctx.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):
     r.request().url()===new URL('/house-worker.js',url).href?r.fulfill({contentType:'text/javascript',body:worker}):r.abort());
   const errors=[];
   p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message.slice(0,100)));p.setDefaultTimeout(18000);
   await p.exposeFunction('exchangeFixture',(rid,raw)=>{
     const q=JSON.parse(raw),r=JSON.parse(exchange(rid,raw));
     if(q.op==='hello')Object.assign(r,{batch:1,dm:48});
     return JSON.stringify(r);
   });
   await p.addInitScript(install);await p.addInitScript(bridge,play);
   if(old)await p.addInitScript(id=>{
     const marker=document.createElement('canvas');
     marker.width=marker.height=12;
     const pen=marker.getContext('2d');pen.fillStyle='#e65a35';pen.fillRect(0,0,12,12);
     const data=window.testPortrait=marker.toDataURL('image/jpeg').split(',')[1];
     window.PortraitPicker={read:(key,seat)=>key==='p'+id&&seat==='hero'?data:null};
   },play);
   const portrait=async()=>{
     if(!old)return;
     const visible=await p.evaluate(()=>[...document.querySelectorAll('.oh-face img')].filter(i=>
       i.src==='data:image/jpeg;base64,'+testPortrait&&i.complete&&i.naturalWidth===12).length);
     assert.equal(visible,1);
     assert(!await p.evaluate(()=>Object.values(localStorage).some(v=>v.includes(testPortrait))));
   };
   const shot=async label=>sha(await p.screenshot({path:path.join(out,width+'-'+label+'.png')}));
   const read=k=>p.evaluate(k=>localStorage.getItem(k),k);
   const changed=async rev=>p.waitForFunction(n=>fixture.view?.revision===n&&CampaignApp.screen==='sessionPlay',rev);
   const choice=async verb=>{
     const i=await p.evaluate(v=>fixture.view.actions.findIndex(a=>a.verb===v&&(v!=='go'||a.exterior)),verb);
     assert(i>=0,verb);
     const button='#session-action-'+i;
     if(await p.locator(button).isVisible())await tap(p,button);
     else{
       const all=p.locator('[data-oh=all]:visible');
       const single=await all.getAttribute('aria-label')===await p.evaluate(i=>fixture.view.actions[i].label,i);
       const box=await all.boundingBox();
       await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
       if(!single)await tap(p,'[data-offer="'+i+'"]:visible');
     }
   };
   stage='install';await p.goto(url);
   await p.waitForFunction(()=>fixture.held==='get'||fixture.fault,null,{timeout:90000});
   await tap(p,'#session-resume-0');await p.evaluate(()=>fixture.release());await changed(revision);
   await p.evaluate(()=>fixture.signal(false));
   const generic=await p.evaluate(({prefix,pk})=>{
     const game=PackAdventure66.create(pk),world=game.save(game.start()),looks=null;
     const raw=JSON.stringify({world,looks,digest:Area.hash(JSON.stringify({world,looks}))});
     localStorage.setItem(prefix+'d'.repeat(32),raw);
     const rows=HeroAppearance.read(fixture.play);
     rows.hero.pick='ranger';HeroAppearance.write(fixture.play,rows);
     return raw;
   },{prefix,pk});
   const result={width,priorEnding:old};
   if(!old){
     stage='exit';
     await p.waitForSelector('.rv-board:visible');
     result.threshold=await shot('threshold');
     await choice('go');
     await changed(revision+2);
     assert.match(await p.locator('body').innerText(),/level-ups to continue/);
     result.levels=await shot('levels');
     for(const [n,verb] of ['advance','switch','advance'].entries()){
       stage=verb+n;
       assert.equal(await p.locator('#session-depart').count(),0);
       await choice(verb);
       if(verb==='advance'){await tap(p,'#session-growth-review');await tap(p,'#session-growth-confirm')}
       if(n<2)await changed(revision+3+n);
     }
   }else{
     stage='older ending';
     await p.waitForSelector('#session-depart:visible');
     result.ending=await shot('ending');
     const before=await p.evaluate(house);
     await p.evaluate(([key,raw])=>localStorage.setItem(key,raw),[key,generic]);
     await tap(p,'#session-depart');
     await p.waitForSelector('#session-depart:enabled');
     assert.equal(await read(key),generic);assert.deepEqual(await p.evaluate(house),before);
     await p.evaluate(k=>localStorage.removeItem(k),key);
     await p.evaluate(k=>{
       const original=Storage.prototype.setItem;
       Storage.prototype.setItem=function(name,value){
         if(name===k){Storage.prototype.setItem=original;throw new DOMException('test','QuotaExceededError')}
         return original.call(this,name,value);
       };
     },key);
     await tap(p,'#session-depart');await p.waitForSelector('#session-depart:enabled');
     assert.equal(await read(key),null);assert.deepEqual(await p.evaluate(house),before);
     assert.match(await p.locator('#session-departure').innerText(),/storage/);
     await p.evaluate(()=>{const b=document.querySelector('#session-depart');b.click();b.click()});
   }
   stage='arrival';console.log(stage,width);await wait(p);
   result.arrival=await shot('arrival');await portrait();
   const first=await read(key),{world,looks}=JSON.parse(first),s=JSON.parse(world.expected);
   const h=world.house75;
   assert.equal(h.play,play);assert.equal(h.ending,'Escaped');assert.equal(h.revision,revision+(old?0:5));
   assert.equal(looks.hero.pick,'ranger');assert.equal(s.areaId,pk.start);assert.equal(s.clock,h.clock);
   const leader=s.actors.find(a=>a.id===h.actor);
   assert.deepEqual(leader.at,[99,45]);assert.equal(s.actors.length,2);
   for(const a of s.actors){
     const b=h.sheets[a.id];
     assert.equal(a.name,b.name);assert.equal(a.level,b.level);assert.equal(a.cls,b.cls);
     assert.equal(a.hp,b.hp+(h.aid?.extra[a.id]||0));assert.deepEqual(a.resources,b.resources);
   }
   assert.equal(world.commands.length,0);
   const before=await p.evaluate(house);
   result.pending=await p.evaluate(()=>fixture.status.pending);
   assert.equal(result.pending,old?0:5);
   result.sourceBytes=Buffer.byteLength(JSON.stringify(h));result.runBytes=Buffer.byteLength(first);
   const lens=await p.evaluate(()=>roomJourney.lens());
   const [x,y]=await p.evaluate(([x,y])=>roomJourney.project([x+.5,y+.5,0]),leader.at);
   assert(x>0&&x<width&&y>0&&y<700);
   result.focus=[Math.round(x),Math.round(y)];
   stage='village action';console.log(stage,width);
   await tap(p,'[data-oh=all]:visible');await tap(p,'[data-command="e7"]:visible');
   await p.waitForFunction(k=>JSON.parse(localStorage[k]).world.commands.length===1,key);
   await wait(p);
   let after=await read(key);
   const next=JSON.parse(after).world;
   assert.equal(next.commands[0].id??next.commands[0],'e7');
   assert.equal(await read(key+'.previous'),first);
   assert.equal(await read('andnd.backup.73.'+storage+'.'+id),'p:'+JSON.parse(after).digest);
   assert.deepEqual(next.house75,h);
   assert.deepEqual(await p.evaluate(house),before);
   assert.deepEqual(await p.evaluate(()=>roomJourney.lens()),lens);
   if(!old){
     stage='street tap';
     const end=[97,45],xy=await p.evaluate(([x,y])=>roomJourney.project([x+.5,y+.5,0]),end);
     console.log(stage,xy);await p.touchscreen.tap(...xy);
     await p.waitForFunction(k=>JSON.parse(localStorage[k]).world.commands.length===2,key);
     await wait(p);
     after=await read(key);
     const moved=JSON.parse(JSON.parse(after).world.expected);
     assert.deepEqual(moved.actors.find(a=>a.id===s.active).at,end);
     result.steps=2;
   }
   stage='app restart';console.log(stage,width);
   await p.reload();await tap(p,'#session-resume-0');await wait(p);
   result.reopened=await shot('reopened');await portrait();
   if(old)result.localPortrait=true;
   assert.equal(await read(key),after);assert.deepEqual(await p.evaluate(house),before);
   assert.equal(await read(prefix+'d'.repeat(32)),generic);
   assert.equal(await p.evaluate(()=>fixture.forbidden),0);
   assert.equal(await p.evaluate(()=>fixture.status.pending),result.pending);
   stage='witness log';
   await tap(p,'[data-oh=book]:visible');
   await p.waitForSelector('.gl-entry');
   const count=h.log.flatMap(g=>g.rows).length;
   await p.waitForFunction(n=>{
     const list=document.querySelector('.gl-list');
     if(list.querySelectorAll('.gl-entry').length>=n)return true;
     list.scrollTop=0;list.dispatchEvent(new Event('scroll'));return false;
   },count);
   const entries=await p.locator('.gl-entry').evaluateAll(nodes=>nodes.map(n=>[n.dataset.entry,n.eventOrder.row]));
   const rows=new Map(entries);
   for(const group of h.log)group.rows.forEach((row,i)=>{
     const item=rows.get(group.revision+'-'+i);
     assert(item);
     for(const k of ['line','title','roll','damage','outcome'])if(row[k])assert.equal(item[k],row[k]);
   });
   result.witnesses=count;
   await tap(p,'.gl-close');
   await p.evaluate(()=>CampaignApp.back());
   await tap(p,'#session-catalog-'+pk.id);
   assert.equal(await p.locator('[id^="session-expedition-resume-"]').count(),1);
   assert.deepEqual(errors,[]);
   return result;
 }catch(e){
   console.error(stage,await p?.evaluate(()=>[CampaignApp.screen,fixture.fault,fixture.forbidden,fixture.view?.revision,
     fixture.view?.actions?.map(a=>a.verb),document.querySelector('#session-departure')?.textContent]).catch(()=>null));
   await p?.screenshot({path:path.join(out,'debug.png')}).catch(()=>{});
   throw e;
 }finally{await ctx?.close();peer?.close();journal.close();fs.rmSync(directory,{recursive:true,force:true})}
}
async function main(){
 fs.mkdirSync(out,{recursive:true});fs.mkdirSync(report,{recursive:true});
 const html=require('../game/build.cjs').assemble(),worker=camp('offline/build-worker').build(),pack=camp('offline/pack/index').compile();
 const browser=await launch();
 try{
   for(const [name,width] of [['A',390],['B',320]]){
     if(process.argv[2]&&process.argv[2]!==name)continue;
     const data=await run(browser,html,worker,pack,name,width);
     fs.writeFileSync(path.join(report,width+'.json'),JSON.stringify({html:sha(html),worker:sha(worker),...data},null,2)+'\n');
     console.log('PASS',width,data.sourceBytes,data.runBytes);
   }
 }finally{await browser.close()}
}
if(require.main===module)main().catch(e=>{console.error(e.stack.slice(0,550));process.exitCode=1});
