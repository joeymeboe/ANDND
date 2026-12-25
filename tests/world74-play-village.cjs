'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {launch,base,evidence,pk,openRoom,open,load,read,save,tap,after,resume}=require('./world74-play-helper.cjs');
const {surface}=require('./world74-play.cjs');
async function village(browser,html,width,selected){
 const free=width===320;
 const p=free?await open(browser,html,width,{...load('old'),'andnd.camera.mode.1':'free'}):
   await openRoom(browser,html,width,'old');
 if(free)await resume(p);
 await p.emulateMedia({reducedMotion:'reduce'});
 const shot=id=>p.screenshot({path:path.join(base,width+'-'+id+'.png')});
 const state=async()=>JSON.parse(JSON.parse(await read(p)).world.expected);
 const report={width,free,crossings:[],blocked:[],resumed:[]};
 async function use(id,point){
   const world=point?await surface(p,point,id):await after(p,id);
   console.log(width,id);
   return JSON.parse(world.expected);
 }
 async function cross(id,area,point){
   const s=await use(id,point);
   assert.equal(s.areaId,area);
   const [a,b]=s.actors;
   assert.deepEqual([a.id,b.id],['hero','ally']);
   assert.equal(Math.abs(a.at[0]-b.at[0])+Math.abs(a.at[1]-b.at[1]),1);
   report.crossings.push({id,area,party:[a.at,b.at],mesh:!!point});
   if(area!==pk.start&&area!=='interior-e2'&&report.crossings.filter(c=>c.area===area).length===1){
     await save(p,area);await shot(area);
   }
 }
 async function unavailable(id){
   await tap(p,'[data-oh=all]:visible');
   assert.equal(await p.locator('[data-command="'+id+'"]:visible:enabled').count(),0);
   report.blocked.push(id);
   await p.waitForSelector('[data-offer]:visible');await tap(p,'[data-oh=close]:visible');
 }
 async function reload(){
   const raw=await read(p);
   await p.reload();await tap(p,'#session-catalog-'+pk.id);await resume(p);
   assert.equal(await read(p),raw);report.resumed.push((await state()).areaId);
 }
 try{
   if(selected.includes('e1')){
     await cross('enter-e1','interior-e1');
     await use('inspect-e1',[5.5,2.7,.78]);
     await cross('leave-e1',pk.start);
     // Walk away, rotate to face the physical front, then tap its panel.
     const before=await p.evaluate(()=>roomJourney.lens());
     const [x,y]=await p.evaluate(()=>roomJourney.project([49.5,71.5,0]));
     await after(p,'walk:49:71',()=>p.touchscreen.tap(x,y));
     if(free)assert.deepEqual(await p.evaluate(()=>roomJourney.lens()),before);
     await p.mouse.move(width*.25,350);await p.mouse.down();
     await p.mouse.move(width*.62,350,{steps:8});await p.mouse.up();
     await shot('shop-door');
     await cross('enter-e1','interior-e1',[50.93,71.5,1.15]);
     if((await state()).done.includes('e1')===false)await use('e1');
     await cross('leave-e1',pk.start);
   }
   if(selected.includes('e3')){
     await unavailable('enter-e3');await unavailable('force-e3');
     await use('e3');
     for(let i=0;i<2;i++){
       const failed=await use('force-e3');
       assert(!failed.done.includes('force-e3'));await unavailable('enter-e3');
     }
     const opened=await use('force-e3');
     assert(opened.done.includes('force-e3'));await unavailable('force-e3');
     await cross('enter-e3','interior-e3');await use('inspect-e3');
     await cross('ascend-e3','upper-e3',[4.5,.5,.47]);await reload();
     await use('comfort-e3',[3.5,3.5,1]);await use('inspect-upper-e3');
     await cross('descend-e3','interior-e3',[4.5,.5,.14]);await cross('leave-e3',pk.start);
     await unavailable('force-e3');
   }
   if(selected.includes('e4')){
     await unavailable('enter-e4');
     await use('e4');await unavailable('enter-e4');
     await use('assure');
     await cross('enter-e4','interior-e4');await use('request-help',[3,1.5,1]);
     await use('inspect-e4');await reload();
     await cross('leave-e4',pk.start);
     await cross('enter-e2','interior-e2');await use('e2');await use('report');
     await cross('leave-e2',pk.start);
   }
   if(selected.includes('e5')){
     await cross('enter','church-2');await use('listen');await cross('back-enter',pk.start);
   }
   const s=await state();assert.equal(s.areaId,pk.start);
   report.commands=s.commands;report.clock=s.clock;
   fs.writeFileSync(path.join(evidence,width+'-'+selected.join('-')+'.json'),JSON.stringify(report,null,2)+'\n');
 }catch(e){console.error((await p.locator('body').innerText()).slice(-420));await shot('village-failed');throw e}
 finally{await p.close()}
}
async function main(){
 const html=require('../game/build.cjs').assemble();
 const browser=await launch();
 try{await village(browser,html,Number(process.argv[2]||390),process.argv.length>3?process.argv.slice(3):['e1','e3','e4','e5'])}
 finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,1100));process.exitCode=1});
