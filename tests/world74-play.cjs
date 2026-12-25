'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {launch,base,evidence,pk,open,openRoom,data,read,load,save,tap,command,all,after,wait,resume}=require('./world74-play-helper.cjs');
const lens=p=>p.evaluate(()=>roomJourney.lens());
async function surface(p,point,id){
 const [x,y]=await p.evaluate(q=>roomJourney.project(q),point);
 console.log('surface',id,x,y);
 await p.touchscreen.tap(x,y);
 await p.waitForSelector('[data-offer]:visible',{timeout:2800});
 const ids=await p.locator('[data-offer]:visible').evaluateAll(rows=>rows.map(r=>r.dataset.command));
 assert(ids.includes(id),id+' missing from '+ids);
 return after(p,id,()=>command(p,id));
}
async function pilot(browser,html,width){
 const p=await openRoom(browser,html,width,'old');
 const shot=id=>p.screenshot({path:path.join(base,width+'-'+id+'.png')});
 try{
   await shot('street');
   await all(p,'enter-e2');
   await tap(p,'.oh-walking [data-oh=stop]:enabled');
   await wait(p);
   const before=JSON.parse(await read(p)).world;
   assert(!before.commands.includes('enter-e2'));
   await p.emulateMedia({reducedMotion:'reduce'});
   const inside=await after(p,'enter-e2');
   assert.equal(JSON.parse(inside.expected).areaId,'interior-e2');
   await save(p,'interior-e2');
   await shot('inn');
   console.log(width,'entered');
   const party=w=>JSON.parse(w.expected).actors.filter(a=>a.team==='party');
   const positions=w=>party(w).map(a=>a.at);
   assert.deepEqual(positions(inside),[[5,7],[5,6]]);
   const initial=await lens(p);
   const inspected=await surface(p,[1.5,2.7,.78],'inspect-e2');
   assert.deepEqual((await lens(p)).slice(0,3),initial.slice(0,3));
   await shot('inspected');
   const met=await surface(p,[7.253,2.6,1.04],'e2');
   assert(JSON.parse(met.expected).done.includes('e2'));
   const beforeReload=await read(p);
   await p.reload();await tap(p,'#session-catalog-'+pk.id);await resume(p);
   assert.equal(await read(p),beforeReload);
   await shot('resumed');
   const agreed=await surface(p,[7.253,2.6,1.04],'accept');
   assert(JSON.parse(agreed.expected).done.includes('accept'));
   const outside=await surface(p,[5.5,8.39,.018],'leave-e2');
   assert.equal(JSON.parse(outside.expected).areaId,'village-1');
   assert.deepEqual(positions(outside)[0],[60,41]);
   await shot('outside');
   const outsideLens=await lens(p);
   await p.mouse.move(width*.17,350);await p.mouse.down();
   await p.mouse.move(width*.79,350,{steps:8});await p.mouse.up();
   await shot('reverse');
   assert.notDeepEqual(await lens(p),outsideLens);
   const back=await surface(p,[60.5,43.93,1.15],'enter-e2');
   assert.deepEqual(positions(back),positions(inside));
   const finish=await after(p,'leave-e2');
   const commands=finish.commands;
   assert.deepEqual(commands.slice(before.commands.length),['enter-e2','inspect-e2','e2','accept','leave-e2','enter-e2','leave-e2']);
   fs.writeFileSync(path.join(evidence,width+'-inn.json'),JSON.stringify({width,commands,startedOn:'0.153',
     arrival:positions(inside),street:positions(outside),stopped:true,resumed:true,rotated:true},null,2)+'\n');
   console.log(width,'round trip');
 }catch(e){await shot('failed');throw e}finally{await p.close()}
}
async function refusal(browser,html){
 const stale=load('mismatch');
 const p=await open(browser,html,320,stale);
 try{
   assert.match(await p.locator('body').innerText(),/original adventure version/);
   assert.equal(await p.locator('[id^=session-expedition-resume-]').count(),0);
   assert.deepEqual(await data(p),stale);
 }finally{await p.close()}
 console.log('Stale layout preserved both copies');
}
async function main(){
 const html=require('../game/build.cjs').assemble();
 const browser=await launch();
 try{
   const widths=process.argv.slice(2).map(Number);
   if(!widths.length||widths.includes(320))await refusal(browser,html);
   for(const width of widths.length?widths:[320,390])await pilot(browser,html,width);
 }
 finally{await browser.close()}
}
module.exports={surface};
if(require.main===module)main().catch(e=>{console.error(e.stack.slice(0,1000));process.exitCode=1});
