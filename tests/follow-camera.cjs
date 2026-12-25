'use strict';
// A disposable two-room floor in the actual Android page. No saved play,
// network or service. Pin only the frame clock and substitute action receipts.
const {chromium}=require('playwright'),{assemble}=require('../game/build.cjs');
async function exercise(width){
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const host=document.createElement('main');
 document.querySelector('#areaRoot').innerHTML='<div class="ar-page"><div class="ar-inner"></div></div>';
 document.querySelector('.ar-inner').append(host);host.id='session-room';
 let t=0,id=0,rv,arrival,orders=0;
 const frames=new Map(),cameras=new Map(),key='a'.repeat(24);
 Object.defineProperty(performance,'now',{value:()=>t});
 window.requestAnimationFrame=fn=>{frames.set(++id,fn);return id};
 window.cancelAnimationFrame=i=>frames.delete(i);
 async function tick(ms=50){
   t+=ms;const list=[...frames.values()];frames.clear();
   list.forEach(fn=>fn(t));await Promise.resolve();await Promise.resolve();
 }
 const camera=()=>cameras.get(key),target=()=>camera().target;
 const lens=()=>[camera().yaw,camera().tilt,camera().scale];
 const same=(p,q)=>p.every((x,i)=>Math.abs(x-q[i])<1e-6);
 const tool=cls=>host.querySelector('.rv-'+cls);
 const box=()=>{const b=rv.board.getBoundingClientRect();return [b.left,b.top,b.width,b.height]};
 async function mount(room=0,ally=false,still=false){
   const pts=[[.5,1.5,0],[1.5,1.5,0],[2.5,1.5,0],[3.5,1.5,0],[3.5,2.5,0],[4.5,2.5,0],[.5,3.5,0]];
   const actor=ally?'ally':'hero',actors=ally?[6,0]:[0,6];
   const offset=[7+5*room,-3+room],party=actors.map(point=>({point,slot:point?'ally':'hero'}));
   const frame={width,height:276,actors,vector:1,floor:{v:1,key,offset,cells:[],walls:[],
       passages:[{id:'go',path:[[1,1],[2,1],[3,1],[3,2],[4,2],[5,2]].map(([x,y])=>[x+offset[0],y+offset[1],0])}]},
     orbit:{v:1,points:pts,xyz:[[0,0,0],[5,0,0],[5,4,0],[0,4,0]],
       tri:[[0,1,2,0,-1],[0,2,3,0,-1]],rgb:[[111,64,53]],cuts:[],lights:[]},
     portals:[{label:'Door',choice:'go',available:true,point:5,at:5}],
     walk:{v:1,key:'c'.repeat(16),party,routes:ally?[]:[{choice:'east',path:[1,2]}]}};
   const view={actor,frame,actions:[{id:'east',verb:'step'},{id:'go',verb:'go'}]};
   rv=RoomView.mount(host,frame,()=>{throw Error('unexpected direct choice')},{
     view,cameras,still,settled:value=>{arrival=value},
     submitRoute(route){
       orders++;
       let finish;
       const reply=new Promise(resolve=>finish=resolve);
       return {reply,reach(n,end){if(end)finish(n?{choice:route.choice,n}:view)}};
     }
   });
   check(await rv.ready&&tool('follow').offsetHeight>=44,'map and toolbar');
 }
 function pointer(type,pointerId,x,y){
   const [a,b]=box();
   rv.board.dispatchEvent(new PointerEvent('pointer'+type,{pointerId,button:0,clientX:a+x,clientY:b+y}));
 }
 function gesture(x1,x2){
   pointer('down',1,80,80);pointer('down',2,160,80);
   pointer('move',1,x1,80);pointer('move',2,x2,80);
   pointer('up',2,x2,80);pointer('up',1,x1,80);
 }
 await mount();
 const initial=box(),steady=target();
 check(rv.cameraMode==='sticky'&&camera().follow.mode==='sticky','Sticky Follow default');
 rv.board.setPointerCapture=()=>{};
 rv.cycleCamera();
 check(rv.cameraMode==='free'&&!camera().follow,'free');
 rv.travelToChoice('go');await tick(180);check(same(target(),steady),'steady when free');
 rv.stop.click();await tick();
 tool('follow').click();check(same(box(),initial)&&same(target(),[7.5,-1.5,.68]),'stable area and focus');
 check(rv.cameraMode==='follow','single tap to Follow');
 pointer('down',1,80,90);pointer('move',1,88,82);pointer('up',1,88,82);
 const rotated=lens();gesture(60,180);
 check(lens()[0]!==.63&&lens()[2]>rotated[2]&&!camera().follow.paused&&same(target(),[7.5,-1.5,.68]),'rotation and pinch');
 const lock=lens();
 gesture(108,188);
 check(rv.cameraMode==='free'&&!camera().follow&&localStorage.getItem('andnd.camera.mode.1')==='free','pan breaks ordinary Follow');
 rv.cycleCamera();rv.cycleCamera();
 check(rv.cameraMode==='sticky'&&same(lock,lens()),'sticky lens');
 // Project an actual route endpoint through the adjusted camera, then Stop.
 const [a,b,w,h]=box(),[yaw,tilt,scale]=lock;
 const u=w*(.5+2*Math.cos(yaw)*scale/width);
 const v=h*(.5-(2*Math.sin(yaw)*Math.sin(tilt)-.68*Math.cos(tilt))*scale/276);
 check(u>0&&u<w&&v>0&&v<h,'route in view');
 pointer('down',1,u,v);pointer('up',1,u,v);await tick(100);
 check(rv.walking&&orders===2,'projected destination '+JSON.stringify({orders,u,v,box:box(),camera:camera(),sample:rv.sample()}));
 rv.stop.click();await tick();check(!rv.walking,'stop');
 for(let i=0;i<12;i++)await tick();
 check(rv.travelToChoice('go'),'door walk');
 await tick(50);
 const first=target()[0]-7.5;
 check(first>0&&first<.28,'ease in');
 for(let i=0;i<10;i++)await tick();
 const lead=target()[0]-7.5-550/355;
 check(lead>0&&lead<1.1,'bounded look ahead');
 gesture(108,188);
 const inspected=target();check(camera().follow.paused&&inspected[2]===.68,'pan pauses without dropping focus');
 await tick(200);check(rv.walking&&same(inspected,target()),'pan preserved during travel');
 tool('locate').click();
 check(!camera().follow.paused&&target()[0]>9.5&&same(lock,lens()),'resume');
 for(let i=0;i<28;i++)await tick();
 check(orders===3&&arrival?.choice==='go'&&arrival.n===6&&same(lock,lens()),'one crossing, lens fixed');
 const last=target();
 await mount(1);
 check(same(target(),last)&&same(lock,lens())&&rv.cameraMode==='sticky','door continuity');
 await tick(16);check(target()[0]>last[0]&&target()[0]<12.5,'landing glide');
 for(let i=0;i<17;i++)await tick();
 check(same(target(),[12.5,-.5,.68])&&!frames.size,'no idle drift');
 tool('overview').click();check(camera().follow.paused,'overview');
 tool('locate').click();check(same(lock,lens()),'restore lens');
 rv.board.setPointerCapture=()=>{};
 gesture(155,235);
 const away=target();
 check(camera().follow.paused&&same(lock,lens()),'sticky pan held at original zoom');
 await tick(1000);rv.redraw();check(same(target(),away),'no timeout');
 check(rv.travelToChoice('go')&&rv.walking,'waypoint after pan');
 await tick(16);
 check(!camera().follow.paused&&!same(target(),away)&&!same(target(),[12.5,-.5,.68])&&same(lock,lens()),'smooth return on walk');
 rv.stop.click();await tick();
 await mount(1,true);check(same(target(),[12.5,1.5,.68]),'selected ally');
 await mount(0,false,true);
 rv.travelToChoice('go');await tick(125);check(same(target(),[7.5,-1.5,.68]),'reduced motion');
 rv.stop.click();tool('follow').click();rv.dispose();
 check(!frames.size&&orders===5,'clean teardown, no extra actions');
 return {width,first,lead,orders};
}
// Run both phone overlays on a disposable decision, using the mode saved
// just before reload. A camera tap must never dispatch a game choice.
async function controls(){
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const el=k=>document.getElementById('session-'+k);
 document.getElementById('areaRoot').innerHTML='<div class="ar-page"><div class="ar-inner"><h1 id="areaTitle">Room</h1><div id="session-map"></div><div id="session-room"></div></div></div>';
 const unit={id:'hero',side:'party',name:'Traveler',hp:5,max:8,point:[.5,.5,0]};
 const v={name:unit.name,actor:unit.id,place:'Room',sheet:unit,actions:[],journal:[]};
 const opts={el,v,play:'a'.repeat(32),live:()=>true,allowed:()=>true,models:['wizard'],photos:{showFace:()=>true},
   act:()=>{throw Error('Camera dispatched a game action')}};
 const host=el('room');
 const find=()=>document.querySelector('[data-oh=camera]');
 const checkMode=mode=>{
   const b=find();
   check(b.dataset.mode===mode&&b.clientWidth>=42&&getComputedStyle(b.querySelector('svg')).display!=='none','visible '+mode);
   check(!document.querySelector('.oh-panel,.ch-drawer:not([hidden])'),'no dialog');
   return b.querySelector('path').getAttribute('d');
 };
 const data={v:1,key:'e'.repeat(24),offset:[0,0],cells:[],walls:[]};
 const frame=v.frame={width:320,height:276,actors:[0],floor:data,vector:1,portals:[],
   orbit:{v:1,points:[unit.point],xyz:[[0,0,0],[2,0,0],[2,2,0],[0,2,0]],tri:[[0,1,2,0,-1],[0,2,3,0,-1]],rgb:[[111,64,53]],cuts:[],lights:[]}};
 const paths=[];
 for(const combat of [false,true]){
   if(combat)v.combat={active:unit.id,order:[unit.id],positioned:true,round:1,units:[unit],moves:[],targets:[],end:'end'};
   const hud=(combat?CombatHUD:ObjectSession).mount(opts);
   const rv=RoomView.mount(host,frame,opts.act,{view:v,hud});
   check(await rv.ready,'camera surface');
   hud.connect(rv);
   paths.push(checkMode('free'));
   for(const mode of ['follow','sticky','free']){
     find().click();paths.push(checkMode(mode));
   }
   check(document.querySelector('.camera-name')?.textContent==='Free','mode name');
   rv.dispose();hud.dispose();
 }
 return paths;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:720}});
   await page.route('https://example.test/',r=>r.fulfill({contentType:'text/html',body:assemble()}));
   await page.goto('https://example.test/');
   console.log('PASS follow camera',await page.evaluate(exercise,320));
   await page.reload();
   const paths=await page.evaluate(controls);
   const expected=['free','follow','sticky-follow','free'].map(name=>require('node:fs')
     .readFileSync(__dirname+'/../design/camera-icons/'+name+'.svg','utf8').match(/<path [^>]*?d="([^"]+)"/)[1]);
   require('node:assert/strict').deepEqual(paths,expected.concat(expected));
   console.log('PASS saved mode, exploration and combat buttons, exact icon paths, no panel');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
