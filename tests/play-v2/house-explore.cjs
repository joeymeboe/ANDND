'use strict';
// Short, independent control journeys. Select only visible authorized choices.
// No action injection, record edits or access to the renderer’s private state.
const A=require('node:assert/strict');
const {inspect,drag,select,settled,reopen,reduced,match}=require('./house-controls.cjs');
const frame=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
async function camera(c,v){
 const {page:p,tap}=c;
 const lens=()=>p.evaluate(()=>roomJourney.lens());
 for(let i=0;i<3&&await p.evaluate(()=>RoomView.cameraMode!=='free');i++)await tap('[data-oh=camera]:visible');
 A.equal(await p.evaluate(()=>RoomView.cameraMode),'free');
 const start=await lens();
 await drag(c,46,20,1,true);
 const rotated=await lens();A.notDeepEqual(start[1],rotated[1]);
 await drag(c,25,19,1.25);
 const moved=await lens();A.notDeepEqual(rotated[0],moved[0]);A.notDeepEqual(rotated[3],moved[3]);
 await c.shot('look');
 await tap('[data-oh=view]');await p.evaluate(frame);
 const top=await p.evaluate(()=>roomJourney.overhead());
 await tap('[data-oh=view]');await p.evaluate(frame);
 A.notEqual(top,await p.evaluate(()=>roomJourney.overhead()));
 await tap('[data-oh=menu]:visible');await tap('.oh-panel .rv-locate');
 if(await p.isVisible('.oh-panel [data-oh=close]'))await tap('.oh-panel [data-oh=close]');
 await p.evaluate(frame);
 const centered=await lens();A.notDeepEqual(moved[3],centered[3]);
 A.equal(v.stamp,(await p.evaluate(inspect)).stamp);
 c.report.camera={rotated:true,pan:true,zoom:true,overhead:true,recenter:true,stamp:v.stamp};c.saveRun();
 await c.shot('center');
}
function points(){
 const v=fixture.view,f=v.frame,b=document.querySelector('#session-room .rv-board'),offset=f.floor.offset;
 const walk=WaypointTree.read(v);
 if(!walk)return [];
 const all=[...walk.targets.values()].map(t=>{
  const point=walk.points[t.end??t.path.at(-1)],world=point.map((n,j)=>n+(offset[j]||0));
  const [x,y]=roomJourney.project(world);
  return {x,y,n:t.path.length,clear:document.elementFromPoint(x,y)===b,world};
 });
 return all.filter(t=>t.clear&&t.n>=3&&t.n<=8).sort((a,b)=>b.n-a.n||Math.abs(a.x-innerWidth*.5)-Math.abs(b.x-innerWidth*.5));
}
function watch(){
 const room=()=>roomJourney.lens();
 const log=fixture.walkSample={start:room(),samples:0,changes:0,stop:0};
 function sample(){
  if(log.done)return;
  const lens=room();log.samples++;
  if(JSON.stringify(lens)!==JSON.stringify(log.start))log.changes++;
  if(document.querySelector('[data-oh=stop]:not([hidden]):enabled'))log.stop++;
  requestAnimationFrame(sample);
 }
 requestAnimationFrame(sample);
}
async function walking(c,v){
 const {page:p}=c;
 let list=await p.evaluate(points);
 for(let i=0;!list.length&&i<3;i++){
  await drag(c,-17,-12,.72);list=await p.evaluate(points);
 }
 c.save(c.file('targets.json'),list);
 A(list.length,'no clear walk');
 let t;
 const stop=p.locator('[data-oh=stop]:visible:enabled').first();
 for(const target of list){
  await p.evaluate(watch);await c.device.touch(target.x,target.y);
  await p.waitForFunction(()=>document.querySelector('.oh-panel,[data-oh=stop]:not([hidden]):enabled'),null,{timeout:2200});
  if(!await p.isVisible('.oh-panel')){t=target;break}
  await p.evaluate(()=>{fixture.walkSample.done=true});
  await c.tap('.oh-panel [data-oh=close]');
  A.equal((await p.evaluate(inspect)).stamp,v.stamp);
 }
 A(t,'unobscured point required');await c.tap(stop);
 await p.waitForFunction(()=>!document.querySelector('.oh-walking,.rv-stop:not([hidden]):enabled'));
 await p.evaluate(frame);
 const after=await p.evaluate(inspect);
 const log=await p.evaluate(()=>{fixture.walkSample.done=true;return fixture.walkSample});
 A.equal(after.actor,v.actor);A.equal(after.place,v.place);A(!after.pending);
 A(after.revision>=v.revision&&after.revision-v.revision<t.n);
 c.report.stop={...log,requested:t.n,retained:after.revision-v.revision,revision:after.revision};
 c.saveRun();await c.shot('stop');
 // The movement worker can omit the unchanged frame on a walk reply.
 // Require the cold full frame to agree with the floor before this step.
 A(v.floor);if(after.floor!==undefined)A.equal(after.floor,v.floor);
 const cold=await reopen(c,{...after,floor:v.floor});
 c.report.stop.cold=cold.stamp;c.saveRun();
 return cold;
}
async function inventory(c,v){
 const {page:p,tap}=c;
 await tap('[data-oh=bag]:visible');
 await p.waitForFunction(()=>CampaignApp.screen!=='sessionPlay');
 await c.shot('inventory');await c.device.back();
 await p.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
 A.equal(v.stamp,(await p.evaluate(inspect)).stamp);
 c.report.inventory={back:true};c.saveRun();
}
// Project the center of a visible face using the same observed camera as
// the movement driver. Never derive geometry from the campaign source.
function surfaces(){
 const v=fixture.view,f=v.frame,o=f.orbit,b=document.querySelector('#session-room .rv-board');
 const coords=i=>{
  const point=o.xyz[i].map((a,j)=>a+(f.floor.offset[j]||0));
  return roomJourney.project(point);
 };
 const picks=(f.picks||[]).map(p=>{
   const actions=p.portals.map(i=>v.actions.findIndex(a=>a.id===f.portals[i].choice));
   const points=[];
   for(const [first,count]of p.ranges)for(let i=first;i<first+count;i++){
     const [a,q,d]=o.tri[i].slice(0,3).map(coords);
     const x=(a[0]+q[0]+d[0])/3,y=(a[1]+q[1]+d[1])/3;
     const area=Math.abs((q[0]-a[0])*(d[1]-a[1])-(q[1]-a[1])*(d[0]-a[0]));
     if(area>1&&document.elementFromPoint(x,y)===b)points.push({x,y,area});
   }
   return {actions,points:points.sort((a,b)=>b.area-a.area).slice(0,3)};
 });
 return {picks,unavailable:v.unavailable?.length??0,disabled:f.portals.filter(a=>a.available===false).length};
}
async function prop(c,v,s){
 const {page:p,tap}=c;
 const input=await p.evaluate(surfaces);
 const info=input.picks.find(g=>g.points.length&&g.actions.some(i=>v.actions[i]?.verb==='inspect'));
 c.save(c.file('mesh-'+s.checkpoint+'.json'),{input});
 A(info,'no witnessed inspect point');
 const a=v.actions[info.actions.find(i=>v.actions[i].verb==='inspect')];
 const row='.oh-panel [data-offer="'+a.i+'"]';
 const t=info.points[0];
 await c.device.touch(t.x,t.y);
 await p.locator(row).waitFor({timeout:1600});
 const title=await p.innerText(row);await c.shot('prop');
 A.equal(v.stamp,(await p.evaluate(inspect)).stamp);await tap('.oh-panel [data-oh=close]');
 await tap('[data-oh=all]:visible');A.equal(await p.innerText(row),title);
 if(await p.locator('.oh-panel details summary').count()){
   await tap('.oh-panel details summary');await c.shot('unavailable');
   c.report.denied=await p.evaluate(()=>[...document.querySelectorAll('.oh-panel details p')].length>0&&
      !document.querySelector('.oh-panel details [data-offer]'));
 }
 await tap('.oh-panel [data-oh=close]');
 // This routine inspection commits immediately. Use the object on one
 // profile and the textual control on the other. Check the actual request.
 const via=c.name==='A'?'object':'list';
 if(via==='object')await c.device.touch(t.x,t.y);
 else await tap('[data-oh=all]:visible');
 await tap(row);
 const after=await settled(c,v);
 const sent=await p.evaluate(()=>fixture.ops.at(-1).request);
 A.equal(sent.choice,a.id);A.equal(sent.stamp,v.stamp);
 A.equal(after.ops,v.ops+1);A.equal(after.actor,v.actor);A.equal(after.place,v.place);
 A.equal(after.revision,v.revision+1);A(!after.pending);
 A(!after.actions.some(x=>x.verb===a.verb&&x.label===a.label));
 // One spent interaction can disappear while another on that object stays.
 const remaining=info.actions.map(i=>v.actions[i]).find(b=>b.i!==a.i&&
   after.actions.some(x=>x.label===b.label&&x.verb===b.verb));
 A(remaining);
 const other=after.actions.find(x=>x.label===remaining.label&&x.verb===remaining.verb);
 for(const object of [true,false]){
   if(object)await c.device.touch(t.x,t.y);
   else await tap('[data-oh=all]:visible');
   await p.locator('.oh-panel [data-offer="'+other.i+'"]').waitFor();
   A(!(await p.locator('.oh-panel [data-offer]').allInnerTexts()).includes(title));
   if(object)await c.shot('spent');
   await tap('.oh-panel [data-oh=close]');
 }
 A.equal((await p.evaluate(inspect)).stamp,after.stamp);
 c.report.prop={sameLabel:true,via,offer:c.digest([a.verb,a.label]),spent:true,
   before:v.revision,after:after.revision,checkpoint:s.checkpoint};
 c.saveRun();return after;
}
async function before(c,s,v){
 const {report:r}=c,k=s.checkpoint.slice(1);
 if(k==='018'&&!r.visited){
  const a=match(s,v);
  await select(c,v,a);const pending=await settled(c,v);A(pending.pending);
  const cancel=pending.actions.find(x=>x.verb==='cancel');A(cancel);await c.shot('cancel');
  await select(c,pending,cancel);
  const after=await settled(c,pending);
  A.equal(after.actor,v.actor);A.equal(after.place,v.place);A(!after.pending);
  A.deepEqual(after.stats,v.stats);A.equal(match(s,after).label,a.label);
  r.cancelled={before:v.revision,after:after.revision,returned:true};
  r.visited={place:c.digest(v.place),actor:v.actor,choices:v.actions.map(a=>c.digest([a.label,a.verb]))};
  v=after;c.saveRun();
 }
 if(k==='013v0'&&!r.audio)await require('./house-ui.cjs').audio(c);
 if(k==='014'){
  if(!r.camera)await camera(c,v);
  if(!r.stop)v=await walking(c,v);
 }

 if(k==='033'){
  if(!r.inventory)await inventory(c,v);
  await c.shot('return');
  const seen=r.visited;
  A.equal(c.digest(v.place),seen.place);A.equal(v.actor,seen.actor);
  const now=v.actions.map(a=>c.digest([a.label,a.verb]));
  const gone=seen.choices.filter(x=>!now.includes(x)),added=now.filter(x=>!seen.choices.includes(x));
  A(gone.length+added.length>0);
  r.revisited={stamp:v.stamp,changed:true,removed:gone.length,added:added.length};
  const prior=r.events.find(e=>e.checkpoint.endsWith('017v1'));
  A(prior&&prior.actor===v.actor&&prior.room===seen.place&&prior.floor!==c.digest(null));
  // A location-only walk reply omits the frame. Check every other field
  // against that reply and the cold floor against this actor's first visit.
  const cold=await reopen(c);
  A.deepEqual(reduced(c,cold),{...reduced(c,v),floor:prior.floor});
  const after=await prop(c,cold,s);
  await reopen(c,after);r.finished=true;c.saveRun();
 }
 return v;
}
module.exports={before};
