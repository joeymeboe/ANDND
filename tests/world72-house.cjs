'use strict';
// Use independent Chromium profiles, actual player controls and production HTML.
// The private catalog is read-only. No Android provider, phone or real save is involved.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {bridge}=require('./local-first-journey.cjs'),room=require('./room-journey.cjs'),{setup}=require('./house42-play.cjs');
const camp=n=>require('../campaign/'+n+'.cjs');
const root=path.resolve(__dirname,'../private/world72'),evidence=path.resolve(__dirname,'../evidence/production/world72/A');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const url='https://appassets.androidplatform.net/ANDND-Play.html',width=390,height=844;
function seed(dm,engine,journal,room){
 const K=camp('game-runtime').Characters.house43.creator;
 const elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});const draft=K.party(elf('paladin'),elf('wizard'));
 const play='c'.repeat(32);
 let n=0;
 const q=fields=>({play,width,operation:(++n).toString(16).padStart(32,'0'),...fields});
 let cp=engine.entry(null,q({op:'new',seed:2,draft})).next;
 journal.create(play,cp.snapshot);
 function choose(filter){
   const {state,stamp}=engine.inspect(cp);
   const c=dm.scene(state).actions.find(filter);assert(c,'missing choice '+JSON.stringify(dm.scene(state).actions.filter(a=>a.verb==='go').map(a=>a.destination)));
   const ask=q({op:'choose',stamp,choice:c.id,routine:1});
   cp=engine.entry(cp,ask).next;
   journal.commit(play,cp.revision-1,ask.operation,cp.snapshot);
   if(cp.snapshot.state.play.pending)choose(a=>a.verb==='confirm');
 }
 choose(a=>a.verb==='follow');
 for(const id of ['portico','foyer','hall',...(room==='hall'?[]:[room])]){
   const names=camp('dm-house-sources43').sources().rules.rooms;
   const want=id==='portico'?'Portico':names[id].name;
   choose(a=>a.verb==='go'&&names[a.destination].name===want);
 }
 return {play,revision:cp.revision,stamp:engine.inspect(cp).stamp};
}
async function capture(label,id,pack){
 const original=label==='original',html=original?fs.readFileSync(path.join(root,'baseline/0.151.html'),'utf8'):require('../game/build.cjs').assemble();
 const worker=original?fs.readFileSync(path.join(root,'baseline/worker.js'),'utf8'):camp('offline/build-worker').build();
 if(original)assert.equal(sha(html),'52a6e27e0105d775b6d9551849c04f28a0e3cd6a16a79873bb478f3a8537260e');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-world72-')),dm=camp('dm-house43').open();
 const generation=pack.manifest.generation,journal=camp('session-journal40').open(dir);
 const peer=camp('offline/sync/desktop').open({directory:dir,dm,generation});
 let browser,page;
 const file=path.join(root,label+'-'+id);
 try{
   const initial=seed(dm,camp('offline/sync/engine').bind(dm,generation),journal,id);
   const exchange=setup(pack,{chunks:0,batches:0,acks:0},peer);
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   const ctx=await browser.newContext({offline:true,isMobile:true,hasTouch:true,viewport:{width,height},deviceScaleFactor:2,serviceWorkers:'block'});
   await ctx.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):
     r.request().url()===new URL('/house-worker.js',url).href?r.fulfill({contentType:'text/javascript',body:worker}):r.abort());
   page=await ctx.newPage();
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message.slice(0,80)));
   page.setDefaultTimeout(20000);
   await page.exposeFunction('exchangeFixture',(id,raw)=>{
     const q=JSON.parse(raw),r=JSON.parse(exchange(id,raw));
     if(q.op==='hello')Object.assign(r,{batch:1,dm:48});
     return JSON.stringify(r);
   });
   await page.addInitScript(room.install);
   await page.addInitScript(bridge,initial.play);
   await page.goto(url);
   await page.waitForFunction(()=>fixture.held==='get'||fixture.fault);
   await page.tap('#session-resume-0');
   await page.evaluate(()=>fixture.release());
   await page.waitForFunction(rev=>fixture.view?.revision===rev&&roomJourney.centered()&&document.querySelector('.oh-play .oh-hud'),initial.revision);
   await page.evaluate(()=>document.fonts.ready.then(()=>true));
   // Identical real touch gestures in both clients, so the far wall and
   // furniture can be compared without replacing the app's camera.
   const input=await ctx.newCDPSession(page);
   async function fingers(type,xs){
     await input.send('Input.dispatchTouchEvent',{type,touchPoints:xs.map((x,i)=>({id:4+i,x,y:413}))});
   }
   await fingers('touchStart',[58,298]);
   await fingers('touchMove',[105,251]);
   if(id==='den')await fingers('touchMove',[179,325]);
   await fingers('touchEnd',[]);
   await page.waitForTimeout(850);
   const check=await page.evaluate(()=>{
     const v=fixture.view, f=v.frame;
     return {stamp:v.stamp,screen:CampaignApp.screen,revision:v.revision,camera:roomJourney.lens(),control:!!document.querySelector('[data-oh=all]'),
       triangles:f.orbit.tri.length,actors:f.actors.length,routes:f.walk.routes.length,actions:v.actions.length,
       forbidden:fixture.forbidden};
   });
   assert.equal(check.stamp,initial.stamp);delete check.stamp;
   assert.equal(check.screen,'sessionPlay');assert(check.control&&check.actors===2&&check.triangles>0&&check.routes>0&&!check.forbidden);
   assert.deepEqual(errors,[]);
   const png=await page.screenshot({path:file+'.png'});
   const row={...check,width,height,pixels:sha(png),client:sha(html),worker:sha(worker),pack:generation};
   fs.writeFileSync(file+'.json',JSON.stringify(row,null,2)+'\n');
   console.log(label,id,check.triangles,check.actors,check.routes,check.actions,sha(png).slice(0,12));
   return row;
 }catch(e){
   console.error(await page?.evaluate(()=>[CampaignApp.screen,fixture.held,fixture.fault,fixture.view?.revision,fixture.view?.place,roomJourney.centered()]).catch(()=>null));
   throw e;
 }finally{await browser?.close();peer.close();journal.close();fs.rmSync(dir,{force:true,recursive:true})}
}
module.exports={capture,seed};
if(require.main===module)(async()=>{
 const pack=camp('offline/pack/index').compile();
 for(const id of process.argv.slice(2))await capture('original',id,pack);
})().catch(e=>{console.error(e.stack.slice(0,840));process.exitCode=1});
