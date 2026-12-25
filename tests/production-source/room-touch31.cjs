'use strict';
// Offline local fixture. Keep all private IDs in the host. Project only
// current visible geometry and anonymous command ordinals into Chromium.
const {access}=require('../../private/campaigns/production-maps/access31.cjs');
const {model}=require('../../private/campaigns/production-maps/models31.cjs');
const {fit,raster}=require('../../campaign/room-preview31.cjs');
const {movement}=require('../../campaign/room-decision31.cjs');
const {mount}=require('../../campaign/room-touch31.cjs');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {route}=require('./party-decisions31.cjs');
const a=require('node:assert/strict'),{PNG}=require('pngjs'),{chromium}=require('playwright');
const api=access(),nav=movement(api),area=A.read(JSON.stringify(api.area));
const center=([z,x,y])=>[x+.5,y+.5,.03];
function exportFrame(head,planned,width){
 const actor=head.position.actor;
 const party=head.position.party;
 const place=party[actor].place;
 const candidates=P.options(area,head.play).filter(o=>o.verb==='go');
 const visible=new Set(candidates.map(o=>o.id));
 const mesh=model(api,place,visible);
 const spots=[],addresses=new Map();
 const point=p=>{
   const key=p.join(',');
   if(!addresses.has(key)){addresses.set(key,spots.length);spots.push(p)}
   return addresses.get(key);
 };
 const tile=p=>p?point(center(p)):null;
 const actors=['hero','ally'].map(k=>party[k].place===place?tile(party[k].at):null);
 const proposals=[];
 const portals=mesh.targets.map(t=>{
   const at=tile(t.at),id=point(t.center);
   const action=t.route===planned.action.route?planned.action:{route:t.route,mode:planned.action.mode};
   let proposal;
   try{proposal=nav.preview(head,action)}
   catch(e){
     if(action===planned.action||!/No approach|one verified center|lacks directional permission|Overlapping seats|Regroup before travel/.test(e.message))throw e;
   }
   proposals.push(proposal);
   return {point:id,at,available:!!proposal,steps:(proposal?.receipt.steps||[]).map(s=>({point:tile(s.to),actor:Number(s.actor==='ally')}))};
 });
 const chosen=mesh.targets.findIndex(t=>t.route===planned.action.route);a(chosen>=0);
 a.deepEqual(proposals[chosen],planned);
 for(const o of portals.filter(o=>o.available&&o.at===portals[chosen].at))a.deepEqual(o.steps,portals[chosen].steps);
 const height=336;
 const cameras=[.52,.27].map(angle=>fit(mesh,{width,height,pad:44,angle:place===area.entry?angle-.38:angle,pitch:place===area.entry?.1:.88}));
 const pivot=actors[actor==='hero'?0:1]??portals[chosen].point;
 const anchor=cameras[0].project(spots[pivot]);
 const views=cameras.map(camera=>{
   const p=camera.project(spots[pivot]),scale=cameras[0].scale/camera.scale;
   const project=u=>camera.project(u).map((v,i)=>i===2?v:anchor[i]+(v-p[i])*scale);
   const {pixels}=raster(mesh,{...camera,project});
   const image='data:image/png;base64,'+PNG.sync.write({width,height,data:pixels}).toString('base64');
   const points=spots.map(t=>project(t).slice(0,2));
   return {image,points};
 });
 a.deepEqual(views[0].points[pivot],views[1].points[pivot]);
 const frame={views,actors,portals,width,height};
 const hidden=api.scene.places.get(place).links.filter(x=>!visible.has(x.route));
 for(const x of hidden)a(!mesh.targets.some(r=>r.route===x.route));
 return {frame,chosen,proposals,pivot,hidden:hidden.length};
}
async function bind(page,frame){
 await page.evaluate(async frame=>{
   const host=document.querySelector('main');
   window.panel?.dispose();window.events=[];window.allow=true;window.frames=[];
   for(const view of frame.views){
     const image=new Image();image.src=view.image;await image.decode();view.image=image;
   }
   window.data=frame;
   window.panel=mount(host,frame,id=>{
     if(!window.allow)return false;
     window.events.push(id);return true;
   });
   window.trace();
 },frame);
}
async function check(browser,rows,width){
 const page=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width,height:width===320?568:844}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(!r.url().startsWith('data:'))errors.push('network')});
 await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0"><main></main>');
 await page.addScriptTag({content:mount.toString()});
 await page.evaluate(()=>{
   let n=0;const q=new Map();
   window.requestAnimationFrame=f=>{q.set(++n,f);return n};
   window.cancelAnimationFrame=id=>q.delete(id);
   window.trace=()=>{
     const box=node=>{const {x,y,width,height}=node.getBoundingClientRect();return [x,y,width,height]};
     const {board,buttons}=panel;
     frames.push([...box(board),...box(buttons),...box(board.parentNode)]);
   };
   window.tick=(limit=40)=>{
     let i=0;
     while(q.size&&i++<limit){const list=[...q.values()];q.clear();for(const f of list)f(i*20);trace()}
     trace();
     if(frames.some(f=>!f.every((n,j)=>n===frames[0][j])))throw Error('Moving map');
     return {events:[...events],frames:frames.length,state:panel.sample()};
   };
 });
 const seen=new Set();
 const stats={width,records:0,directions:0,taps:0,frames:0,manual:0,stops:0,revoked:0,hidden:0,rotations:0,interruptions:0,labels:0};
 for(const [head,planned] of rows){
   const {frame,chosen,proposals,hidden}=exportFrame(head,planned,width);
   const original=A.hash(A.canonical(head));
   await bind(page,frame);
   const ref=await page.evaluate(()=>{
     const b=panel.board.getBoundingClientRect();
     const labels=[...panel.buttons.children].map(q=>q.getBoundingClientRect()).map(({width,height,x,y})=>[width,height,x,y]);
     return {x:b.x,y:b.y,labels,text:document.body.innerText};
   });
   a(!/(walking|joystick|d[- ]?pad)/i.test(ref.text));
   a(ref.labels.every(([w,h,x,y])=>w>=44&&h>=44&&x>=0&&y>=0&&x+w<=width&&y+h<=(width===320?568:844)));
   const item=frame.portals[chosen];
   const tap=async (id,turn=0)=>{
     const [x,y]=frame.views[turn].points[id];await page.touchscreen.tap(ref.x+x,ref.y+y);
   };
   // Unconfirmed walk, Stop and rotation never commit an opening.
   await tap(item.point);
   const before=await page.evaluate(()=>tick(0));a(before.state.busy&&!before.events.length);
   await page.locator('button',{hasText:'Stop'}).tap();
   const stopped=await page.evaluate(()=>tick());a(!stopped.state.busy&&!stopped.events.length);stats.stops++;
   await tap(item.point);await page.evaluate(()=>{panel.reset();tick()});
   a.deepEqual(await page.evaluate(()=>events),[]);stats.interruptions++;
   await page.evaluate(()=>{allow=false});await tap(item.point);
   const denied=await page.evaluate(()=>tick());a(!denied.state.done&&!denied.events.length);stats.revoked++;
   await page.evaluate(()=>{allow=true});
   await page.mouse.move(width*.4,ref.y+48);await page.mouse.down();await page.mouse.move(width*.75,ref.y+48);await page.mouse.up();
   a.equal(await page.evaluate(()=>panel.sample().angle),1);
   a.deepEqual(await page.evaluate(()=>events),[]);stats.rotations++;
   await tap(item.point,1);
   const result=await page.evaluate(()=>tick());a.deepEqual(result.events,[chosen]);stats.taps++;
   const next=nav.commit(head,proposals[result.events[0]]);
   a.deepEqual(next.position,planned.next);a.throws(()=>nav.commit(next,planned));
   await bind(page,frame);
   if(item.at!==null){
     await tap(item.at);
     const manual=await page.evaluate(()=>tick());a(!manual.events.length&&!manual.state.busy);
     a.deepEqual(manual.state.staged,item.at);stats.manual++;stats.frames+=manual.frames;
   }
   const [w,h,x,y]=ref.labels[chosen];
   await page.touchscreen.tap(x+w/2,y+h/2);
   const backup=await page.evaluate(()=>tick());a.deepEqual(backup.events,[chosen]);
   a.deepEqual(nav.commit(head,proposals[backup.events[0]]),next);
   stats.labels++;stats.frames+=result.frames+backup.frames;stats.hidden+=hidden;
   a.equal(A.hash(A.canonical(head)),original);
   a.deepEqual(errors,[]);seen.add(planned.action.route+'/'+head.play.at[head.play.actor]);stats.records++;
 }
 stats.directions=seen.size;
 a.equal(seen.size,32);a.equal(stats.records,82);
 console.log('PASS',JSON.stringify(stats));
 await page.close();
}
async function main(){
 const rows=[];
 for(const idx of [0,1])route(idx,(s,p)=>{if(p.action.route)rows.push([s,p])});
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
 try{for(const width of [320,390])await check(browser,rows,width)}
 finally{await browser.close()}
}
if(require.main===module)main().catch(e=>{
 console.error('HALT panel',e.name,e.stack?.split('\n').filter(s=>s.includes('31.cjs')).map(s=>s.match(/31.cjs:(\d+)/)?.[1]));
 process.exitCode=1;
});
module.exports={exportFrame};
