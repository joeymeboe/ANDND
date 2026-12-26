'use strict';
// #56. Catalog-level coverage, separate from the earned session in
// interaction-markers-ui.cjs. Exercise synthetic offers on the registered
// subjects and meshes. Mutually exclusive offers can coexist in this audit.
// No rule writer, player history, deployment or hidden labels are needed.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const mod=n=>require('../campaign/'+n+'.cjs');
const catalog=mod('mapmaking/v2/release/catalog');
const {project,picks}=mod('mapmaking/v2/runtime/projection');
const {camera}=mod('mapmaking/v2/runtime/camera');
// The browser exercises the vector reader. Supply empty raster slots to
// skip all unrelated still renders but retain the actual frame and mesh code.
const delivery=mod('room-build/delivery/index').create((visible,width)=>({
 width,height:276,views:anchors=>[0,1].map(()=>({
   points:anchors.map(()=>[0,0]),image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg=='
 }))
}));
const renderer=mod('room-orbit-furnished').create(delivery,{oriented:true});
const {registeredFloor}=mod('dm-house-crossings43');
const {unitsPerSquare:U}=mod('room-build/placement/coordinates');
const {read,markerInRange}=require('../game/room-travel.js');
// Positive expectation is the registration, not the number of portals.
// Exceptions have no verified physical subject. A new or newly modeled
// offer must be considered explicitly, never accepted as missing by default.
const exclusions={
 carried:['read','spells'],
 missingModel:['doll','frame','model','take-remains0','take-remains1','approach','nature','wake'],
 uncertainControl:['signal15']
};
const omit=new Set(Object.values(exclusions).flat());
const distance=(p,q)=>Math.hypot(...[0,1].map(i=>Math.floor(p[i])-Math.floor(q[i])));
function fixture(row,samples,here,{actor='hero',missing,spent,lit=true,stale=false}={}){
 const {registered:r}=row,place=r.id,position=here.at;
 const stamp={play:'d'.repeat(32),revision:1,actor,head:'9'.repeat(64)};
 const member={place,position,known:[],visited:[place],cells:[position],facts:[],status:'alive',facing:null};
 const state={play:{...stamp,members:{[actor]:member},completed:spent?[spent]:[],cleared:{},npc:{}}};
 const o={...stamp,...member,floor:r.registration.floor,trail:{visits:{[place]:'Room'}},
   pending:false,paused:false,combat:false,concluded:false,exits:[]};
 const choices=r.actions.map(({key,op},i)=>({id:'a'+i,label:'Offer '+i,verb:op,target:key,op:'interact'}));
 const actions=choices.filter(a=>a.target!==missing).map(({id,verb,label})=>({id,verb,label}));
 const dm={head:()=>stamp.head,observe:()=>o,view:()=>({...o,actions}),
   scene:()=>({...o,at:{[actor]:place},positions:{[actor]:position},actions:choices,head:stale?'old':stamp.head}),
   walkGraph:()=>({cells:samples,manual:true})};
 const request={...row,dm,state,stamp,canSee:()=>lit,session:{actions},walk:true};
 return {result:project(request),actions,choices,actor,stamp};
}
function wire(row,input){
 const {result:v,actions,actor,stamp}=input;
 const starts=[],orientation=camera(v,row.scene,320,row.review?.bearing);
 orientation.turns=0;
 const frame=renderer.frame({...v,orientation,pieceStarts:starts,stamp,current:()=>stamp,
   width:320,house:{...stamp,frame:null},session:{actor,actions,frame:null}},true,mod('reply-limits').zeroTier);
 A(frame?.orbit,'missing mesh');
 const {views,...f}=frame;
 f.vector=1;f.walk=v.walk;
 f.picks=picks(v,row.scene,f,starts)||[];
 A(read({actor,actions,frame:f}),'unreadable walk');
 return f;
}
function compare(expected,f){
 const ids=f.picks.flatMap(g=>g.portals.map(p=>f.portals[p].choice));
 A.deepEqual(ids.sort(),expected.slice().sort(),'missing or unauthorized surface');
 A.deepEqual(f.portals.map(p=>p.choice).sort(),ids,'unlinked portal');
 A(f.portals.every(p=>p.at===null&&p.available&&!p.disabled&&!p.steps.length));
}
function groups(f){
 const source=f.orbit.points[f.actors[0]],out=[];
 for(const group of f.picks){
   const visible=new Set();
   for(const i of group.portals){
     const at=f.orbit.points[f.portals[i].point];
     if(distance(source,at)>3||visible.has(at.join()))continue;
     visible.add(at.join());
     out.push({i,ids:group.portals.map(p=>f.portals[p].choice)});
   }
 }
 return out.sort((a,b)=>a.i-b.i);
}
function enumerate(){
 const lookup=catalog.lookup(),cases=[],seen=new Set(),failures=[];
 const report={rooms:0,registered:0,nonvisual:0,excluded:{},linked:0,roomsWithObjects:0,
   samples:0,near:0,far:0,neverNear:0,negative:0};
 for(const [room,id] of Object.keys(catalog.current().rooms).entries()){
   const row=lookup(id),r=registeredFloor(row.registered),samples=r.samples.filter(p=>!p.solid);
   report.rooms++;report.samples+=samples.length;
   const expected=[];
   for(const [i,a] of r.actions.entries()){
     report.registered++;
     if(!a.visual){report.nonvisual++;continue}
     if(omit.has(a.key)){seen.add(a.key);continue}
     expected.push('a'+i);
   }
   if(!r.actions.length)continue;
   const actor=room%2?'hero':'ally',input=fixture(row,samples,samples[0],{actor});
   if(!input.result){failures.push({room,reason:'no frame'});continue}
   const f=wire(row,input);
   try{compare(expected,f)}catch{
     const rows=f.picks.flatMap(g=>g.portals.map(p=>f.portals[p].choice));
     failures.push({room,missing:expected.filter(id=>!rows.includes(id)),extra:rows.filter(id=>!expected.includes(id))});
     continue;
   }
   if(!expected.length)continue;
   report.roomsWithObjects++;report.linked+=expected.length;
   if(!report.negative){
     A.throws(()=>compare(expected,{...f,picks:f.picks.slice(1)}));report.negative++;
   }
   // Compare every legal source square, then run the fewest browser
   // examples that exercise every nearby subject at least once.
   const unseen=new Set(expected),options=[];
   for(const here of samples){
     const origin=here.point.map(n=>n/U);
     const nearby=f.portals.filter(p=>{
       const q=f.orbit.points[p.point],inRange=distance(origin,q)<=3;
       A.equal(markerInRange(origin,q),inRange);
       return inRange;
     }).map(p=>p.choice);
     report.near+=nearby.length;report.far+=expected.length-nearby.length;
     options.push({here,nearby});
   }
   while(unseen.size){
     const gain=x=>x.nearby.filter(id=>unseen.has(id)).length;
     options.sort((a,b)=>gain(b)-gain(a));
     const next=options.shift();if(!next||!gain(next))break;
     const run=next.here===samples[0]?input:fixture(row,samples,next.here,{actor});
     const frame=run===input?f:wire(row,run);compare(expected,frame);
     const pins=groups(frame);
     A(pins.length);
     for(const id of next.nearby)unseen.delete(id);
     cases.push({room,actor,actions:run.actions,frame,pins});
   }
   if(unseen.size){report.neverNear+=unseen.size;failures.push({room,reason:'beyond range',count:unseen.size})}
   // Withdraw the inspection while leaving the mesh and prior scene row.
   // Check a stale head, darkness and a consumed object independently.
   if(r.actions.some(a=>a.key==='locker')){
     const here=samples[0];
     const missing=fixture(row,samples,here,{missing:'locker'});
     compare(expected.filter(id=>id!==input.choices.find(c=>c.target==='locker').id),wire(row,missing));
     A(!fixture(row,samples,here,{lit:false}).result);
     A(!fixture(row,samples,here,{stale:true}).result);report.negative+=3;
   }
   if(r.actions.some(a=>a.key==='jewels')){
     const spent=fixture(row,samples,samples[0],{spent:'take-case'});
     compare([],wire(row,spent));report.negative++;
   }
 }
 A.deepEqual(seen,omit);
 for(const [why,rows] of Object.entries(exclusions))report.excluded[why]=rows.length;
 console.log(JSON.stringify({...report,cases:cases.length,failures}));
 A.deepEqual(failures,[]);
 A.equal(new Set(cases.flatMap(c=>c.pins.flatMap(p=>p.ids.map(id=>c.room+'/'+id)))).size,report.linked);
 return cases;
}
async function exercise(cases){
 const host=document.querySelector('#session-room'),root=host.parentNode;
 const failures=[],covered=new Set();
 let centers=[],hits=0;
 const ctx=CanvasRenderingContext2D.prototype,clear=ctx.clearRect,arc=ctx.arc;
 ctx.clearRect=function(){
   if(this.canvas.classList.contains('rv-board'))centers=[];
   return clear.apply(this,arguments);
 };
 ctx.arc=function(x,y,r){
   if(r===10&&this.canvas.classList.contains('rv-board'))centers.push([x,y]);
   return arc.apply(this,arguments);
 };
 for(const {room,actor,actions,frame,pins} of cases){
   let card=null,submitted=0;centers=[];
   root.querySelector('.oh-hud')?.remove();
   root.insertAdjacentHTML('beforeend',ObjectHUD.html({title:'Room',floor:'Level',count:actions.length,hints:true,
     party:[{name:'Player',hp:10,max:10,active:true},{name:'Companion',hp:10,max:10}]}));
   const view={actor,frame,actions};
   const hud={select(c){card=c},dismiss:()=>false,blocked:()=>false};
   const rv=RoomView.mount(host,frame,()=>submitted++,{view,hud,hints:true,cameras:new Map(),
     allowed:c=>actions.some(a=>a.id===c.choice&&a.label===c.label)});
   try{
     if(!await rv.ready)throw Error('mount '+room);
     const b=rv.board,box=b.getBoundingClientRect();
     if(Math.abs(box.width-innerWidth)>1)throw Error('board width '+box.width);
     b.setPointerCapture=()=>{};
     if(centers.length!==pins.length){
       failures.push({room,paint:centers.length,expected:pins.length});continue;
     }
     for(const [j,[x,y]] of centers.entries()){
       card=null;
       const clientX=box.left+x*box.width/b.width,clientY=box.top+y*box.height/b.height;
       const el=document.elementFromPoint(clientX,clientY);
       if(el!==b){
         failures.push({room,j,covered:el?.closest('[data-oh]')?.dataset.oh||el?.tagName||'outside'});continue;
       }
       for(const type of ['down','up'])b.dispatchEvent(new PointerEvent('pointer'+type,
         {button:0,pointerId:1,isPrimary:true,clientX,clientY,bubbles:true}));
       if(submitted||JSON.stringify(card?.choices)!==JSON.stringify(pins[j].ids)){
         failures.push({room,j,selected:card?.choices?.length||0,expected:pins[j].ids.length,submitted});continue;
       }
       hits++;for(const id of card.choices)covered.add(room+'/'+id);
     }
   }finally{rv.dispose()}
 }
 return {width:innerWidth,hits,choices:covered.size,failures};
}
async function touch(cases){
 const game=name=>fs.readFileSync(path.join(__dirname,'../game',name),'utf8');
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const page=await browser.newPage({offline:true,hasTouch:true,viewport:{width:320,height:700}});
   await page.setContent('<div id="areaRoot"><div class="ar-page oh-play"><div class="ar-inner"><main id="session-room"></main><div id="session-map"><button class="cm-trigger"></button></div></div></div></div>');
   await page.addStyleTag({content:game('minimap.css')+game('object-hud.css')+
     '*{box-sizing:border-box}body{margin:0}.ar-page{width:100vw;height:100vh}'});
   await page.addScriptTag({content:['room-travel','room-mesh','room-orbit','minimap','object-hud'].map(n=>game(n+'.js')).join('\n;\n')});
   const errors=[];
   const data=await page.evaluateHandle(fixtures=>fixtures,cases);
   for(const width of [320,390]){
     if(width===390)await page.setViewportSize({width,height:844});
     const result=await page.evaluate(exercise,data);
     console.log(JSON.stringify(result));errors.push(...result.failures);
   }
   A.equal(errors.length,0,'inaccessible pins');
 }finally{await browser.close()}
}
module.exports={enumerate,touch};
if(require.main===module){
 const cases=enumerate();
 if(process.argv.includes('--touch'))touch(cases).catch(e=>{console.error(e);process.exitCode=1});
}
