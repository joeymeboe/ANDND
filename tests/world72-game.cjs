'use strict';
// Local Android document, no network and an isolated browser profile.
// Exercise actual controls, local saves and GL projection. Don't poke state.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {install}=require('./room-journey.cjs');
const dir=path.join(__dirname,'../private/world72'),results=path.join(__dirname,'../evidence/production/world72/A');
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const packId='pool-road-preview',prefix='andnd.adventure.1.'+packId+'.run.';
const pk=require('../campaign/adventures/'+packId+'/pack.json'),runtime=require('../game/pack-adventure66.js').create(pk);
async function main(){
 const args=process.argv.slice(2),all=!args.length;
 const rebuilt=require('../game/build.cjs').assemble();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
 p.setDefaultTimeout(5500);
 const report={},errors=[];
 p.on('pageerror',e=>{errors.push(e.message.slice(0,95));console.error(e.stack.slice(0,420))});
 let html=rebuilt;
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await p.addInitScript(install);
 const tap=sel=>p.locator(sel).first().tap();
 const session=key=>tap('#session-'+key);
 const snapshot=()=>p.evaluate(prefix=>Object.entries(localStorage).find(([k])=>k.startsWith(prefix)&&!k.endsWith('previous'))?.[1],prefix);
 const wait=async(sel='.oh-play .oh-hud')=>{
   await p.waitForSelector(sel);
   await p.waitForSelector('#session-room[data-renderer=orbit] .rv-board:visible');
   await p.waitForFunction(()=>!!roomJourney.lens());
   assert.equal(await p.locator('#mine65').count(),0);
 };
 try{
   if(all||args.includes('mine')){
     await p.goto(url);await session('mine');await session('mine-ready');await session('mine-enter');
     await wait();
     const before=await p.evaluate(()=>roomJourney.lens());
     await p.locator('.world-panel button').filter({hasText:'Engage'}).tap();
     await wait('.ch-hud');
     const after=await p.evaluate(()=>roomJourney.lens());
     assert.deepEqual(after.slice(0,3),before.slice(0,3));
     assert(await p.locator('.ch-hud button:visible').count()>1);
     report.mine={enteredCombat:true,lensPreserved:true,actors:await p.locator('.ct-card').count()};
     await p.screenshot({path:path.join(dir,'mine.png')});
     console.log('Combat',report.mine);
   }
   if(all||args.includes('village')){
     html=fs.readFileSync(path.join(dir,'baseline/0.151.html'),'utf8');
     await p.goto(url);await session('catalog-'+packId);await session('expedition-ready');await session('expedition-enter');
     await tap('[data-ui=actions]:visible');await tap('[data-command=arrival]:visible');
     const old=await snapshot(),save=JSON.parse(old).world,prior=runtime.view(runtime.restore(save));
     assert(save.commands.length>0);
     html=rebuilt;await p.reload();
     await tap('#areaSettings');await tap('#areaDistance');
     const distance=await p.locator('#areaDistance').innerText();
     await p.reload();await tap('#areaSettings');assert.equal(await p.locator('#areaDistance').innerText(),distance);
     await tap('#areaBack');await session('catalog-'+packId);await tap('[id^=session-expedition-resume-]');
     await wait();
     assert.equal(await snapshot(),old);
     assert(await p.locator('.oh-portrait').count()===2);
     const route=prior.actions.find(c=>c.kind==='walk'&&c.path.length===3&&c.at[0]<prior.actors[0].at[0]&&!prior.props.some(m=>m.at.join()===c.at.join()));
     assert(route);
     const before=await p.evaluate(()=>roomJourney.lens());
     const [x,y]=await p.evaluate(p=>roomJourney.project([p[0]+.5,p[1]+.5,0]),route.at);
     await p.screenshot({path:path.join(dir,'village.png')});
     await p.touchscreen.tap(x,y);
     await p.waitForFunction(([prefix,prior])=>Object.entries(localStorage).some(([k,v])=>k.startsWith(prefix)&&!k.endsWith('previous')&&v!==prior),[prefix,old]);
     const moved=await snapshot(),world=JSON.parse(moved).world;
     const now=runtime.view(runtime.restore(world));
     assert.deepEqual(now.actors[0].at,route.at);
     await wait();
     const after=await p.evaluate(()=>roomJourney.lens());
     assert.deepEqual(after.slice(0,3),before.slice(0,3));
     await p.reload();await session('catalog-'+packId);await tap('[id^=session-expedition-resume-]');await wait();
     assert.equal(await snapshot(),moved);
     await tap('[data-oh=all]');
     await p.waitForSelector('[data-offer]:visible');
     report.village={original:'0.151',previousSaveRetained:true,walkSquares:route.path.length-1,reloaded:true,party:now.actors.length,
       actions:now.actions.length,routes:now.actions.filter(a=>a.kind==='walk').length,distance,view:await p.locator('.rv-board').first().boundingBox()};
     console.log('World',report.village);
   }
   assert.deepEqual(errors,[]);
   fs.mkdirSync(results,{recursive:true});
   for(const [k,v] of Object.entries(report))fs.writeFileSync(path.join(results,k+'.json'),JSON.stringify(v,null,2)+'\n');
 }catch(e){
   console.error((await p.locator('body').innerText().catch(()=>'' )).slice(-370));
   await p.screenshot({path:path.join(dir,'diagnostic.png')}).catch(()=>{});
   throw e;
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,840));process.exitCode=1});
