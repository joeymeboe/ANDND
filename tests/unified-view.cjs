'use strict';
// Same WebGL renderer, input layer and handoff as the app. Map and
// independent expectations remain outside the APK and the public evidence.
const assert=require('node:assert/strict'),verify=require('./continuous-view.cjs');
const fixture=require('./unified-integration.cjs');
async function browser(frame){
 const {width,floor,orbit,portals}=frame;
 const check=(ok,why)=>{if(!ok)throw Error(why)};
 document.querySelector('#areaRoot').innerHTML='<div class="ar-page"><div class="ar-inner"><main id="session-room"></main></div></div>';
 const host=document.querySelector('#session-room'),choices=[],cameras=new Map();
 const hud={blocked:()=>false,dismiss:()=>false,select:row=>choices.push(row.choices[0])};
 const actions=portals.map(p=>({id:p.choice,verb:'inspect',label:p.label}));
 const focus=orbit.points[portals[0].point];
 const lens={key:floor.key,width,yaw:0,tilt:1.14,scale:width/5,target:[focus[0]-.35,focus[1],.2]};
 cameras.set(floor.key,lens);
 let view,room;
 const tick=()=>new Promise(f=>requestAnimationFrame(f));
 async function mount(combat,actor='hero'){
   const handoff=room?.handoff();
   view={actor,place:'test',actions,frame,encounter:!!combat,combat};
   const t=performance.now();
   room=RoomView.mount(host,frame,()=>{throw Error('unexpected dispatch')},
     {hud,view,cameras,hints:false,handoff,allowed:c=>actions.some(a=>a.id===c.choice)});
   check(await room.ready,'view unavailable');room.board.setPointerCapture=()=>{};
   const dt=performance.now()-t;
   await tick();
   return dt;
 }
 const cold=await mount(),board=room.board;
 function tap([x,y,z]){
   const {target,yaw,tilt,scale}=cameras.get(floor.key),b=board.getBoundingClientRect();
   const X=x-target[0],Y=y-target[1],Z=z-target[2];
   const clientX=b.x+b.width*(.5+(X*Math.cos(yaw)+Y*Math.sin(yaw))*scale/board.width);
   const clientY=b.y+b.height*(.5+((Y*Math.cos(yaw)-X*Math.sin(yaw))*Math.sin(tilt)-Z*Math.cos(tilt))*scale/board.height);
   for(const event of ['pointerdown','pointerup'])board.dispatchEvent(new PointerEvent(event,
     {bubbles:true,button:0,isPrimary:true,pointerId:42,clientX,clientY}));
 }
 tap([focus[0],focus[1],.19]);
 check(choices.length===1,'object tap');
 room.hints(true);tap(focus);check(choices.length===2,'label tap');
 const before=cameras.get(floor.key),stat=RoomMesh.stats();
 const combat={positioned:true,units:[{id:'hero',side:'party',point:orbit.points[0]},
    {id:'ally',side:'party',point:[orbit.points[0][0],orbit.points[0][1]+1,0]}],moves:[],targets:[]};
 const lensCheck=()=>{
   const next=cameras.get(floor.key);
   check(board===room.board&&['yaw','scale','tilt'].every(k=>next[k]===before[k]),'camera discontinuity');
   check(next.target.every((n,i)=>Math.abs(n-before.target[i])*before.scale<=1),'anchor drift');
 };
 const start=await mount(combat);lensCheck();
 await mount(combat,'ally');lensCheck();
 RoomMesh.clear();
 const back=await mount(null);lensCheck();
 tap([focus[0],focus[1],.19]);check(choices.length===3,'evicted tap');
 const after=RoomMesh.stats();check(after.bytes<=stat.maxBytes&&after.builds>stat.builds,'rebuild');
 host.insertAdjacentHTML('beforebegin','<h1 id="areaTitle">Test</h1><div id="session-map"></div>');
 const menu=ObjectSession.mount({v:{...view,name:'Test',sheet:{hp:8,max:8},journal:[]},
   play:'5'.repeat(32),el:id=>document.getElementById('session-'+id),models:['wizard'],
   photos:{showFace:()=>true},allowed:()=>true,blocked:()=>false,
   act:id=>choices.push(actions[Number(id.split('-')[1])].id)});
 menu.connect(room);
 document.querySelector('[data-oh="all"]').click();
 document.querySelector('.oh-panel .oh-row').click();
 check(choices.length===4,'listed action');
 menu.dispose();room.dispose();
 return {choices,cold,start,back,bytes:after.bytes};
}
verify(async(page,width)=>{
 const result=await page.evaluate(browser,fixture.getFrame(width));
 assert.equal(result.choices.length,4);
 for(const id of result.choices)fixture.apply(id);
 delete result.choices;
 console.log('PASS',width,'object, label, listed action, same canvas, turn change, eviction',result);
}).catch(e=>{console.error(e);process.exitCode=1});
