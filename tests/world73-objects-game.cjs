'use strict';
// Invoke the installed client through touch only. Inspect disposable copies of
// its save and project mesh pixels through the camera actually used by WebGL.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{install}=require('./room-journey.cjs');
const base=path.join(__dirname,'../private/world73/objects');
const evidence=path.join(__dirname,'../evidence/production/world73/objects');
const pk=require('../campaign/adventures/pool-road-preview/pack.json');
const runtime=require('../game/pack-adventure66.js').create(pk);
const prefix='andnd.adventure.1.'+pk.id+'.run.';
const url='https://appassets.androidplatform.net/ANDND-Play.html';
async function exercise(browser,html,width){
 const p=await browser.newPage({viewport:{width,height:width===320?700:844},deviceScaleFactor:1,
   isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
 const errors=[],report={width,sequence:[]};
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,450))});
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await p.addInitScript(install);
 // Only the campaign seed is fixed. All rolls use the production reducer.
 await p.addInitScript(()=>{
   const random=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=0,a):random(a);
 });
 p.setDefaultTimeout(8000);
 const tap=sel=>p.locator(sel).first().tap();
 const command=id=>tap('[data-command="'+id+'"]:visible');
 const all=async id=>{await tap('[data-oh=all]:visible');await command(id)};
 const wait=async()=>{
   await p.waitForSelector('#session-room[data-renderer=orbit] .rv-board:visible');
   await p.waitForFunction(()=>!!roomJourney.lens()&&!document.querySelector('.oh-walking'));
 };
 const read=()=>p.evaluate(k=>Object.entries(localStorage).find(([n])=>n.startsWith(k)&&!n.endsWith('previous'))?.[1],prefix);
 const view=async()=>runtime.view(runtime.restore(JSON.parse(await read()).world));
 const shot=name=>p.screenshot({path:path.join(base,width+'-'+name+'.png')});
 async function after(id,run){
   const old=await read();
   await run();
   await p.waitForFunction(([k,prior])=>Object.entries(localStorage).some(([n,v])=>n.startsWith(k)&&!n.endsWith('previous')&&v!==prior),[prefix,old]);
   await wait();
   const world=JSON.parse(await read()).world;
   assert.equal(world.commands.at(-1)?.id??world.commands.at(-1),id);
   report.sequence.push(id);
   console.log(width,id);
 }
 async function surface(point,ids){
   const [x,y]=await p.evaluate(at=>roomJourney.project(at),point);
   assert(x>=0&&x<width&&y>=0&&y<844,'offscreen '+point+' at '+[x,y]);
   console.log('target',point,x,y);await p.touchscreen.tap(x,y);
   await p.waitForSelector('[data-offer]:visible');
   const rows=await p.locator('[data-offer]:visible').evaluateAll(rows=>rows.map(r=>r.dataset.command));
   assert.deepEqual(rows.sort(),ids.slice().sort());
 }
 try{
   await p.goto(url);await tap('#session-catalog-'+pk.id);await tap('#session-expedition-ready');await tap('#session-expedition-enter');await wait();
   await shot('village');
   await all('enter');
   await tap('.oh-walking [data-oh=stop]:enabled');
   await wait();
   assert.equal((await view()).areaId,'village-1');
   assert(!JSON.parse(await read()).world.commands.some(c=>(c.id??c)==='enter'));
   report.stopped=true;
   await p.emulateMedia({reducedMotion:'reduce'});
   await after('enter',()=>all('enter'));
   assert.equal((await view()).areaId,'church-2');
   await shot('church');
   await surface([5.5,8.98,.045],['listen','back-enter']);
   await shot('offers');
   await after('listen',()=>command('listen'));
   const before=await view();
   assert(!before.actions.some(c=>c.id==='listen'));
   await p.reload();await tap('#session-catalog-'+pk.id);await tap('[id^=session-expedition-resume-]');await wait();
   const resumed=await view();
   assert.deepEqual(resumed.inventory,before.inventory);
   assert.deepEqual(resumed.actions,before.actions);
   report.resumed=true;
   await surface([5.5,8.98,.045],['back-enter']);
   await after('back-enter',()=>command('back-enter'));
   const ret=await view();
   assert.equal(ret.areaId,'village-1');
   assert.deepEqual(ret.actors.find(a=>a.id===ret.active).at,pk.links.find(l=>l.id==='enter').at);
   await shot('return');
   await surface([29.5,23.07,1.15],['e5','enter']);
   await shot('facade');
   await after('enter',()=>command('enter'));
   if(width===390){
     const use=id=>after(id,()=>all(id));
     await use('church-pass-7');
     await shot('locked');
     assert(!(await view()).actions.some(a=>a.id==='church-pass-10'));
     for(const id of ['break','pull']){
       let count=0;
       while((await view()).actions.some(c=>c.id===id)){
         assert(++count<=30);await use(id);
       }
     }
     await shot('opened');
     async function cross(id){
       const link=pk.links.find(l=>l.id===id);
       await use(id);
       const destination=await view(),leader=destination.actors.find(a=>a.id===destination.active);
       assert.equal(destination.areaId,link.to);
       assert.deepEqual(leader.at,link.arrival);
       const other=destination.actors.find(a=>a.id!==leader.id&&a.team==='party');
       assert.equal(Math.abs(other.at[0]-leader.at[0])+Math.abs(other.at[1]-leader.at[1]),1);
     }
     await cross('church-pass-10');
     await shot('below');
     await cross('church-pass-1');
     await cross('church-pass-6');
     report.multiFloor=true;
   }
   await after('back-enter',()=>all('back-enter'));
   assert.deepEqual(errors,[]);
   fs.writeFileSync(path.join(evidence,width+'-journey.json'),JSON.stringify(report,null,2)+'\n');
 }catch(e){
   console.error((await p.locator('body').innerText().catch(()=>'' )).slice(-460));
   await shot('diagnostic').catch(()=>{});throw e;
 }finally{await p.close()}
}
async function main(){
 fs.mkdirSync(base,{recursive:true});fs.mkdirSync(evidence,{recursive:true});
 const html=require('../game/build.cjs').assemble();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{for(const width of process.argv.length>2?process.argv.slice(2).map(Number):[390,320])await exercise(browser,html,width)}
 finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,1100));process.exitCode=1});
