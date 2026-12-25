// Synthetic, fully observed room only. No file input, campaign or writer.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {frame}=require('../campaign/room-surface43.cjs');
const read=name=>fs.readFileSync(path.resolve(__dirname,'../game',name),'utf8');
const record=process.argv.includes('--record');
function specimen(width,shared=false){
 const cells=[];
 for(let q=0;q<7;q++)for(let r=0;r<6;r++){
   if(q===6&&r>=4||q>3&&r===5)continue;
   cells.push({q,r,wall:q===0||q===6||r===0||r===5||r===2&&q===3});
 }
 const point=(q,r)=>({q,r}),actor=point(2,3);
 const portals=[
   {kind:width===320?'up':'down',id:'stairs',label:width===320?'Climb stairs':'Descend stairs',q:5,r:1,
     steps:[point(3,3),point(4,3),point(5,3),point(5,2),point(5,1)]},
   {kind:'door',id:'door-oak',label:'Open oak door',q:1,r:1,steps:[point(2,2),point(2,1),point(1,1)]}
 ];
 if(shared)portals.push({...portals[1],id:'door-iron',label:'Open iron door'});
 return {width,cells,actor,portals};
}
function checkInputs(){
 const invalid=[
   d=>d.width=400,d=>d.actor.q=0,d=>d.actor.r=7,d=>d.cells.push({...d.cells[0]}),
   d=>d.portals[0].id='',d=>d.portals[0].id=d.portals[1].id,d=>d.portals[0].kind='hidden',
   d=>d.portals[0].label=' ',d=>d.portals[0].secret=true,d=>d.portals[0].steps.unshift(d.actor),
   d=>d.portals[0].steps.splice(1,1),d=>d.portals[0].steps.splice(2,1),
   d=>d.cells.find(c=>c.q===4&&c.r===3).wall=true,d=>d.cells.splice(d.cells.findIndex(c=>c.q===4&&c.r===3),1),
   d=>d.portals[0].steps.pop(),d=>d.portals[0].steps=[],d=>d.cells.find(c=>c.q===5&&c.r===1).wall=true,
   d=>d.cells.splice(d.cells.findIndex(c=>c.q===5&&c.r===1),1)
 ];
 for(const change of invalid){
   const input=specimen(320);change(input);assert.equal(frame(input),null,String(change));
 }
 const here=specimen(320);here.portals=[{...here.portals[0],...here.actor,steps:[]}];
 assert.deepEqual(frame(here)?.portals[0].steps,[]);
 console.log('PASS',invalid.length,'refusals, including unseen cells, walls, missing targets, skipped and diagonal steps. Empty approach at the actor accepted.');
}
function packet(model){
 const {actor,portals,cells}=model;
 const links=portals.map(({id,q,r,kind,label})=>({id,q,r,kind,label}));
 return {revision:9,chart:{revision:9,floor:0,active:{...actor,name:'Aster',facing:90},
   floors:[{id:0,name:'Guildhall',cells,links}]},trail:{visits:['Guildhall'],exits:links.map(p=>p.label)}};
}
function projection(model){
 const copy=structuredClone(model),room=frame(model);
 assert(room);assert.deepEqual(copy,model);
 assert.deepEqual(room.actors,[0]);assert.equal(room.views.length,2);
 assert.deepEqual(room.views[0].points[0],room.views[1].points[0]);
 assert.notEqual(room.views[0].image,room.views[1].image);
 for(const v of room.views){
   assert.match(v.image,/^data:image\/png;base64,iVBOR/);
   for(const [x,y] of v.points)assert(x>=15&&y>=15&&x<=room.width-15&&y<=room.height-15);
   const ids=room.portals.flatMap(p=>[p.point,...(p.at===null?[]:[p.at])]);
   for(const [i,id] of ids.entries())for(const other of ids.slice(0,i)){
     const [x,y]=v.points[id],[X,Y]=v.points[other];
     assert(Math.hypot(x-X,y-Y)*.89>=44);
   }
 }
 assert.deepEqual(room.portals.map(p=>p.choice),model.portals.map(p=>p.id));
 assert.deepEqual(room.portals.map(p=>p.steps.length),model.portals.map(p=>p.steps.length));
 assert(room.portals.every(p=>p.steps.every(s=>s.actor===0)&&
   (p.at===null||p.steps.at(-1).point===p.at)));
 const bytes=Buffer.byteLength(JSON.stringify(room));
 assert(bytes<135000);
 assert(!/"(cells|q|r|kind|secret|wall|id)"\s*:/.test(JSON.stringify(room)));
 return {frame:room,map:packet(model),bytes};
}
function client(){
 const callbacks=new Map();
 let serial=0,time=0,events=[],room,seen,changes=[],fixed,frames=0;
 window.requestAnimationFrame=f=>{callbacks.set(++serial,f);return serial};
 window.cancelAnimationFrame=id=>callbacks.delete(id);
 const must=v=>{if(!v)throw Error('Room gesture check')};
 const host=document.querySelector('#session-room');
 const trigger=()=>document.querySelector('.cm-trigger');
 const map=ContextMap.mount(document.querySelector('#session-map'),{onPassage:(id,revision)=>{
   must(revision===seen.map.revision&&room.passage(id));
 }});
 function bounds(){
   const b=room.board,{x,y,width,height}=b.getBoundingClientRect();
   // Check fixed backdrop and three building samples outside the approach.
   const ctx=b.getContext('2d'),pixels=[];
   for(const [u,v] of [[.03,.03],[.34,.64],[.42,.72],[.44,.76]]){
     pixels.push(...ctx.getImageData(Math.floor(b.width*u),Math.floor(b.height*v),1,1).data);
   }
   return JSON.stringify([x,y,width,height,...pixels]);
 }
 function stable(){must(bounds()===fixed);frames++}
 function tick(){
   const work=[...callbacks.values()];callbacks.clear();time+=100;
   work.forEach(f=>f(time));stable();
 }
 function state(){
   return {sent:events.slice(),changes,...room.sample(),locked:trigger().disabled,frames};
 }
 window.surface={
   async start(input){
     room?.dispose();if(input)seen=input;
     map.update(seen.map);events=[];changes=[];
     room=RoomView.mount(host,seen.frame,id=>events.push(id),{map,onViewChange:i=>changes.push(i)});
     must(await room.ready);fixed=bounds();
     const buttons=[...room.buttons.children];
     must(buttons.length===seen.frame.portals.length);
     for(const [i,b] of buttons.entries()){
       const rect=b.getBoundingClientRect();
       must(!b.disabled&&rect.width>=44&&rect.height>=44&&rect.left>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight);
       must(b.scrollWidth<=b.clientWidth+1&&b.querySelector('.rv-label').textContent===seen.frame.portals[i].label);
     }
     must(!/Walking|joystick/i.test(host.textContent));
     const rect=room.board.getBoundingClientRect();
     must(rect.width>=seen.frame.width*.89&&rect.bottom<=innerHeight);
     return state();
   },
   coord(index){
     const b=room.board.getBoundingClientRect();
     const [x,y]=seen.frame.views[room.sample().angle].points[index];
     return [b.x+b.width*x/room.board.width,b.y+b.height*y/room.board.height];
   },
   state,
   advance(){
     must(room.sample().busy&&trigger().disabled&&!room.stop.hidden&&!room.passage('stairs'));
     const b=room.stop.getBoundingClientRect();must(b.width>=44&&b.height>=44);
     tick();tick();return state();
   },
   run(){
     const trace=[];
     while(callbacks.size){
       must(trace.length<=12);tick();trace.push(room.sample().actors[0]);
     }
     stable();return {...state(),trace};
   },
   rotated(){fixed=bounds();return state()},
   close(){room.dispose();map.destroy();must(!host.childElementCount)}
 };
}
async function check(browser,width,height){
 const primary=projection(specimen(width)),shared=projection(specimen(width,true));
 const [stair,door]=primary.frame.portals;
 const [,one,two]=shared.frame.portals;
 assert.equal(one.at,null);assert.equal(two.at,null);assert.notEqual(one.point,two.point);
 const p=await browser.newPage({viewport:{width,height},offline:true,serviceWorkers:'block',
   isMobile:true,hasTouch:true,reducedMotion:width===390?'reduce':'no-preference'});
 const errors=[];
 p.on('request',r=>{if(!r.url().startsWith('data:'))errors.push('network')});p.on('pageerror',()=>errors.push('script'));
 await p.route('**/*',route=>route.abort());
 await p.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+
   '<div id="areaRoot" class="'+(width===390?'ar-large':'')+'"><main class="ar-page"><div class="ar-inner">'+
   '<div id="session-map"></div><div id="session-room"></div></div></main></div>');
 await p.addStyleTag({content:read('campaign.css')+'\n'+read('minimap.css')});
 await p.addScriptTag({content:read('minimap.js')});await p.evaluate(client);
 const start=x=>p.evaluate(v=>surface.start(v),x);
 const state=()=>p.evaluate(()=>surface.state()),run=()=>p.evaluate(()=>surface.run());
 const coord=i=>p.evaluate(n=>surface.coord(n),i),tap=async i=>p.touchscreen.tap(...await coord(i));
 const action=i=>p.locator('.rv-action').nth(i).tap();
 const route=async(i,pin=false)=>{
   await p.locator('.cm-trigger').tap();
   await p.locator(pin?'.cm-pin':'button.cm-route').nth(i).tap();
 };
 const turn=async()=>{
   const [x,y]=await coord(0);
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+56,y,{steps:4});await p.mouse.up();
   const after=await p.evaluate(()=>surface.rotated());
   assert.deepEqual(after.changes,[1]);assert(!after.busy&&!after.locked&&!after.sent.length);
 };
 let actions=0;
 const finish=async(portal,expected)=>{
   const before=await state();
   assert(before.busy&&before.locked&&!before.sent.length);
   const done=await run();assert.deepEqual(done.sent,[portal.choice]);
   assert(done.done&&done.locked&&!done.busy);
   assert.deepEqual(done.actors,[portal.steps.at(-1).point]);
   if(expected)assert.deepEqual(done.trace,expected);
   await tap(portal.point);assert.deepEqual((await run()).sent,[portal.choice]);actions++;
   return done.trace;
 };
 const capture=async name=>{
   if(record)await p.locator('#session-room').screenshot({path:path.resolve(__dirname,
     '../evidence/production/death-house/surface-ui-'+width+'-'+name+'.png')});
 };
 await start(primary);await capture('room');
 await tap(stair.point);const trace=await finish(stair);
 assert.deepEqual(trace,width===320?[0,1,2,3,4,5]:[0,0,0,5]);
 await start();await action(0);await finish(stair,trace);
 await start();await route(0);await finish(stair,trace);
 await start();await route(0,true);await finish(stair,trace);
 await start();await tap(stair.at);const staged=await run();
 assert.deepEqual(staged.sent,[]);assert.equal(staged.staged,stair.at);assert.deepEqual(staged.trace,trace);
 await tap(stair.point);assert.deepEqual((await run()).sent,[stair.choice]);actions++;
 for(const enter of [()=>tap(stair.point),()=>route(0),()=>action(0)]){
   await start();await enter();await p.evaluate(()=>surface.advance());await p.locator('.rv-stop').tap();
   const restored=await run();assert(!restored.locked&&!restored.busy&&!restored.sent.length);assert.deepEqual(restored.actors,[0]);
 }
 await start();await action(0);await turn();await capture('turn');
 await tap(door.point);await finish(door);
 await start(shared);await tap(one.steps.at(-1).point);const idle=await run();
 assert(!idle.busy&&!idle.sent.length&&idle.staged===null);
 await tap(two.point);await finish(two);
 await start();await action(1);await finish(one);
 const result=await state();await p.evaluate(()=>surface.close());await p.close();assert.deepEqual(errors,[]);
 console.log('PASS',width+'x'+height,JSON.stringify({frames:result.frames,actions,stops:3,
   bytes:primary.bytes,sharedBytes:shared.bytes,manual:1,rotation:1,network:errors.length}));
}
(async()=>{
 checkInputs();
 const {chromium}=require('playwright');
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--disable-background-networking','--mute-audio']});
 try{for(const [w,h] of [[320,568],[390,844]])await check(browser,w,h)}
 finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,750));process.exitCode=1});
