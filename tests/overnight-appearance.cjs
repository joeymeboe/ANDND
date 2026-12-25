'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {assemble}=require('../game/build.cjs'),appearance=require('../game/hero-appearance.js');
const {playReply}=require('../campaign/session-zero44.cjs');
const {openPlaytest}=require('../campaign/session-desktop40.cjs');
const core={fighter:'warrior',paladin:'warrior',rogue:'rogue',ranger:'ranger',druid:'ranger',
  wizard:'wizard',sorcerer:'wizard',warlock:'wizard',cleric:'cleric',bard:'bard',monk:'monk',barbarian:'barbarian'};
const choices=[...new Set(Object.values(core))];
for(const [cls,model] of Object.entries(core)){
 assert.equal(appearance.resolve(cls,'auto'),model);
 for(const pick of choices)assert.equal(appearance.resolve(cls,pick),pick);
}
assert.equal(appearance.resolve('unknown','broken'),null);
async function run(browser,root,width){
 const p=await browser.newPage({viewport:{width,height:width===320?620:820},isMobile:true,hasTouch:true,offline:true});
 p.setDefaultTimeout(4300);
 const errs=[],ops=[],db=openPlaytest(path.join(root,'db'+width));
 let view,play,first;
 p.on('pageerror',e=>errs.push(e.message));
 await p.exposeFunction('requestDesktop',(id,raw)=>{
   const q=JSON.parse(raw);
   if(q.op==='hello')return JSON.stringify({id,status:'ready',magic:1,magicMap:1,magicBattle:1,orbit:1,floor:1,routine:1});
   ops.push(q.op);play=q.play;if(q.op==='new')first=q;
   const line=playReply(db,id,q);view=JSON.parse(line).view;return line;
 });
 await p.addInitScript(()=>{
   window.ZeroLink={ready:()=>true,cancel(){},send(id,body){
     requestDesktop(id,body).then(line=>window.andndZeroReply(id,line));return true;
   }};
   window.appearanceDraws=[];
   const gl=WebGLRenderingContext.prototype,draw=gl.drawArrays;
   gl.drawArrays=function(m,f,c){
     if(f>0&&window.appearanceDraws.length<120)window.appearanceDraws.push([f,c]);
     return draw.call(this,m,f,c);
   };
 });
 const tap=id=>p.locator('#session-'+id).tap();
 const wait=screen=>p.waitForFunction(k=>CampaignApp.screen==='session'+k,screen);
 const set=async(id,value,ok=true)=>{
   await tap(id);await wait('Appearance');
   await p.locator('#hero-appearance').selectOption(value);
   await p.locator(ok?'#hero-apply':'#areaBack').tap();
 };
 const read=()=>p.evaluate(id=>HeroAppearance.read(id),play);
 try{
   await p.goto(pathToFileURL(path.join(root,'app.html')).href);await p.waitForFunction(()=>DMConnect.linked());
   await tap('new');await tap('fighter');await p.locator('#session-name').fill('River');
   await tap('preview');await wait('Review');
   await set('model-hero','bard');await set('model-ally','monk');await set('model-ally','rogue',false);
   assert.match(await p.locator('#session-model-ally').textContent(),/Monk/);
   await tap('start');await wait('Play');
   assert(!/appearance|models|hero-styles/.test(JSON.stringify(first)));
   assert.equal((await read()).hero.pick,'bard');assert.equal((await read()).ally.pick,'monk');
   const actor=view.actor,chosen=actor==='hero'?'bard':'monk',initial=view.stamp;
   assert.equal(await p.evaluate(([play,actor])=>HeroAppearance.models(play,{actor})[0],[play,actor]),chosen);
   await tap('journal');await set('appearance','rogue');await wait('Journal');
   assert.equal((await read())[actor].pick,'rogue');
   assert.deepEqual(ops,['new']);assert.equal(view.stamp,initial);
   await p.reload();await p.waitForFunction(()=>DMConnect.linked());
   await tap('resume-0');await wait('Play');
   assert.equal((await read())[actor].pick,'rogue');assert.equal(view.stamp,initial);
   const other=actor==='hero'?'ally':'hero',swap=view.actions.findIndex(a=>a.verb==='switch');
   assert(swap>=0);await tap('action-'+swap);await wait('Play');
   assert.equal(view.actor,other);
   await tap('journal');await set('appearance','auto');await wait('Journal');
   const rows=await read();assert.equal(rows[other].pick,'auto');assert.equal(rows[actor].pick,'rogue');
   assert.deepEqual(ops,['new','resume','choose']);assert.deepEqual(errs,[]);
   console.log('PASS',width,'create, cancel, cold restore, switch, reset, no cosmetic commands',await p.evaluate(()=>appearanceDraws.length),'offset draws');
 }catch(e){console.error({width,errs,ops,screen:await p.evaluate(()=>CampaignApp.screen)});throw e}
 finally{await p.close();db.close()}
}
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-looks-'));let browser;
 try{
   fs.writeFileSync(path.join(root,'app.html'),assemble());
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--enable-unsafe-swiftshader']});
   for(const width of [320,390])await run(browser,root,width);
 }finally{await browser?.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
