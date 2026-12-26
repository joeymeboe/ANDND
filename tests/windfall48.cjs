'use strict';
// Generate a new party in memory. Exercise the assembled current client and
// bundled reader, with no desktop connection or access to an existing game.
process.env.ANDND_AUDIT_53='1';
const assert=require('node:assert/strict'),path=require('node:path');
const fixture=require('../tools/architecture_audit/journey/fixture53.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
// Probe invalid projections without giving the reader any artificial grants.
function guards(){
 const source=require('node:fs').readFileSync(path.join(__dirname,'../game/session-ui.js'),'utf8');
 const fn=source.slice(source.indexOf(' function advanceOffer('),source.indexOf(' function sheetReturn('));
 const offer=require('node:vm').runInNewContext(fn+'\nadvanceOffer',{growth:{}});
 const v={name:'Vale',role:'rogue',sheet:{hp:5},actions:[{verb:'advance',id:'grant'}],
   advance:{draft:{name:'Vale',cls:'rogue'},advances:[]}};
 assert.equal(offer(v),v.actions[0]);
 for(const bad of [{paused:true},{pending:true},{encounter:true},{outcome:'done'},{aiming:{}},
   {advance:null},{name:'Other'},{role:'fighter'},{sheet:{hp:0}},{actions:[]},
   {actions:[...v.actions,{verb:'advance',id:'other'}]}])assert.equal(offer({...v,...bad}),undefined);
 const js=require('node:fs').readFileSync(path.join(__dirname,'../game/object-session.js'),'utf8');
 const hud=require('node:vm').runInNewContext(js+'\nObjectSession');
 const actions=['group','follow','switch','inspect'].map(verb=>({verb}));
 assert.deepEqual(hud.partyOrders({actions}),actions.slice(1,3));
 assert.deepEqual(hud.partyOrders({actions:actions.slice(0,1)}),actions.slice(0,1));
 console.log('48 grant refusals and order projections OK');
}
function observe(){
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 const send=Worker.prototype.postMessage,seen=new WeakSet();
 window.choices=[];
 Worker.prototype.postMessage=function(m,...rest){
   if(m?.command?.op==='choose')choices.push(m.command);
   if(!seen.has(this)){
     seen.add(this);
     this.addEventListener('message',e=>{
       const v=e.data?.value;
       if(v?.actions){
         window.adjustDisplay?.(v);
         window.view=v;
       }
     },true);
   }
   return send.call(this,m,...rest);
 };
}
async function prepare(){
 if(!process.env.WINDFALL_READER170)return fixture.prepare();
 // During shared reader work, opt in to the already packaged 0.170 worker.
 // Keep its original code intact, including all content and replay checks.
 const worker=require('../campaign/offline/build-worker.cjs'),build=worker.build;
 const source=require('node:child_process').execFileSync('unzip',['-p',path.resolve(__dirname,'../ANDND-0.170.apk'),
   'assets/house-worker.js'],{encoding:'utf8',maxBuffer:8<<20});
 assert.equal(require('node:crypto').createHash('sha256').update(source).digest('hex'),
    'd84eaaf13b4009c82ddc584dc0cc09087007e0812d7f3b1a6d8157960a9a47ad');
 try{worker.build=()=>source;return await fixture.prepare()}finally{worker.build=build}
}
async function phones(run,{setup,save}={}){
 const kit=await prepare();
 const raw=save?save(kit.pack.manifest.generation):fixture.makeSave({campaign:'mine',draft:K.party(K.defaults('rogue'),K.defaults('wizard'))});
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const width of [320,390]){
     const {context,page:p}=await kit.install(browser,{raw,width,height:width===320?640:844,setup:async c=>{
       await c.addInitScript(observe);if(setup)await setup(c);
     }});
     const errors=[];p.on('pageerror',e=>errors.push(e.message));
     p.setDefaultTimeout(6500);
     const tap=selector=>p.locator(selector).tap(),named=name=>p.getByRole('button',{name}).first().tap();
     const portrait=i=>tap('.oh-portrait[data-index="'+i+'"]');
     const back=()=>p.keyboard.press('Escape');
     const shot=async label=>{
       await p.evaluate(()=>document.fonts.ready.then(()=>true));
       assert(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
       if(process.env.WINDFALL_SHOTS)await p.screenshot({path:path.join(process.env.WINDFALL_SHOTS,label+'-'+width+'.png')});
     };
     try{
       await tap('#session-resume-0');await p.waitForSelector('.oh-portrait');
       await run({width,p,tap,named,portrait,back,shot});
       assert.deepEqual(errors,[]);
     }finally{await context.close()}
   }
 }finally{await browser.close()}
}
async function sheets({width,p,tap,named,portrait,back,shot}){
 const screen=expected=>p.waitForFunction(s=>CampaignApp.screen===s,expected);
 const read=()=>p.evaluate(()=>[view.actor,view.revision,view.stamp,choices.length]);
 const count=()=>p.locator('#session-sheet-level').count();
 const check=async other=>{
   await screen(other?'sessionCompanionSheet':'sessionJournal');
   assert.equal(await p.locator('.cp-member h2').innerText(),await p.evaluate(o=>o?view.other:view.name,other));
   assert.equal(await p.locator('#session-inventory').count(),1);
   assert.equal(await p.getByRole('button',{name:'Character sheet',exact:true}).count(),0);
   assert(await p.evaluate(()=>[...document.querySelectorAll('.cp-member button')].every(b=>{
     const r=b.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth;
   })));
 };
 const start=await read();
 await portrait(0);await check(false);assert.equal(await count(),0);await back();
 if(width===320){
   await portrait(1);await p.locator('.oh-panel').waitFor();
   assert.equal(await p.locator('#session-inventory').count(),0);
   assert(await p.locator('.oh-panel button').filter({hasText:/Control /}).count());
   await back();assert.deepEqual(await read(),start);
 }
 await tap('[data-oh=all]');await named(/Prepare party/);await named(/Confirm .*Prepare party/);
 await p.waitForFunction(()=>view.actions.some(a=>a.verb==='advance')&&!view.pending);
 const before=await read();assert.equal(before[1],start[1]+2);
 await portrait(1);await check(true);assert.equal(await count(),0);
 await shot('48-companion');
 assert.deepEqual(await read(),before);
 if(width===390){
   await named(/^Control /);
   await p.waitForFunction(()=>view.actor==='ally');
 }else{
   await back();await screen('sessionPlay');
   assert.equal(await p.locator('.oh-panel').count(),0);
   await tap('[data-oh=all]');await named(/Advance to level/);await back();
   await p.getByRole('button',{name:/Advance to level/}).first().waitFor();
   await back();
 }
 const grant=await read();
 await portrait(0);await check(false);assert.equal(await count(),1);
 await shot('48-sheet');
 const expected=await p.evaluate(()=>[view.actions.find(a=>a.verb==='advance').id,view.name]);
 await tap('#session-sheet-level');await screen('sessionGrowth');
 assert((await p.locator('.gr-character').innerText()).includes(expected[1]));
 await tap('#session-growth-review');await back();await tap('#session-growth-cancel');
 await check(false);assert.deepEqual(await read(),grant);
 await tap('#session-journal-other');await check(true);await back();await check(false);
 await back();await screen('sessionPlay');assert.deepEqual(await read(),grant);
 await tap('[data-oh=menu]');await named(/Journal & belongings/);await check(false);
 assert.equal(await count(),1);await tap('#session-sheet-level');await back();await back();
 await p.locator('.oh-panel').waitFor();await back();assert.deepEqual(await read(),grant);
 await portrait(0);await tap('#session-sheet-level');await tap('#session-growth-review');
 await tap('#session-growth-confirm');await p.waitForFunction(()=>view.sheet.level===2);
 const sent=await p.evaluate(()=>[choices.at(-1).choice,choices.at(-1).stamp,choices.at(-1).advance.level,view.companion.sheet.level]);
 assert.deepEqual(sent,[expected[0],grant[2],2,1]);
 const after=await read();assert.equal(after[0],grant[0]);assert.equal(after[1],grant[1]+1);assert.equal(after[3],grant[3]+1);
 assert(await p.evaluate(id=>!view.actions.some(a=>a.id===id),expected[0]));
 console.log('48',width,grant[0],'direct and nested sheets, Back, one earned advancement OK');
}
module.exports={phones};
if(require.main===module){
 guards();
 if(!process.argv.includes('--guards'))phones(sheets,{setup:c=>c.addInitScript(()=>{
   // Exercise the documented omission of the other sheet on small replies.
   window.adjustDisplay=v=>{if(innerWidth===320&&!window.view)delete v.companion};
 })}).catch(e=>{console.error(e);process.exitCode=1});
}
