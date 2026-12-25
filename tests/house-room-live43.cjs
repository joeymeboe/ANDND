'use strict';
// In-memory recipient of authorized display outputs only. A successful
// submission here increments a counter. No save, command or URL is accepted.
const fs=require('node:fs'),path=require('node:path');
const ok=x=>{if(!x)throw Error('Invalid room presentation')};
function fields(o,names){
 ok(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>names.includes(k)));
}
const text=x=>typeof x==='string'&&x.trim().length&&x.length<=256;
const token=x=>Number.isSafeInteger(x)||text(x);
function admit(row){
 fields(row,['width','frame','chart','id']);
 const {width,frame:f,chart:packet,id}=row;
 ok((width===320||width===390)&&text(id));
 fields(f,['width','height','actors','portals','views']);
 ok(f.width===width&&f.height===276&&Array.isArray(f.actors)&&f.actors.length===1&&f.actors[0]===0);
 ok(Array.isArray(f.views)&&f.views.length===2&&Array.isArray(f.portals)&&f.portals.length<=64);
 const size=f.views[0].points.length;
 const index=i=>Number.isInteger(i)&&i>=0&&i<size;
 for(const v of f.views){
   fields(v,['image','points']);
   ok(typeof v.image==='string'&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/u.test(v.image));
   ok(Array.isArray(v.points)&&v.points.length===size);
   for(const p of v.points)ok(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
     p[0]>0&&p[1]>0&&p[0]<f.width&&p[1]<f.height);
 }
 ok(f.views[0].points[0].every((v,i)=>v===f.views[1].points[0][i]));
 ok(Buffer.byteLength(JSON.stringify(f))<135000);
 fields(packet,['revision','chart','trail']);
 const {chart:c,trail}=packet;
 fields(c,['revision','floor','floors','active']);
 ok(Number.isSafeInteger(packet.revision)&&packet.revision===c.revision&&token(c.floor));
 fields(c.active,['name','q','r','facing']);
 const point=p=>ok(Number.isInteger(p.q)&&Number.isInteger(p.r));
 point(c.active);ok(text(c.active.name)&&(c.active.facing==null||Number.isFinite(c.active.facing)));
 ok(Array.isArray(c.floors));
 for(const floor of c.floors){
   fields(floor,['id','name','cells','links']);ok(token(floor.id)&&text(floor.name));
   ok(Array.isArray(floor.cells)&&Array.isArray(floor.links));
   for(const cell of floor.cells){
     fields(cell,['q','r','wall','height']);point(cell);
     ok((cell.wall===undefined||typeof cell.wall==='boolean')&&(cell.height===undefined||Number.isFinite(cell.height)));
   }
   for(const link of floor.links){
     fields(link,['id','label','q','r','kind','locked','available','passive','to']);point(link);
     ok(token(link.id)&&['up','down','door'].includes(link.kind)&&(link.label==null||text(link.label)));
     for(const k of ['locked','available','passive'])ok(link[k]===undefined||typeof link[k]==='boolean');
     if(link.to!==undefined)ok(c.floors.some(f=>f.id===link.to));
   }
 }
 if(trail){
   fields(trail,['visits','exits','byFloor']);
   const labels=list=>ok(Array.isArray(list)&&Array.from(list).every(text));
   labels(trail.visits);labels(trail.exits);
   if(trail.byFloor!==undefined){
     fields(trail.byFloor,['here','other']);labels(trail.byFloor.here);labels(trail.byFloor.other);
   }
 }
 const here=c.floors.find(f=>f.id===c.floor);
 for(const p of f.portals){
   fields(p,['label','choice','point','at','available','steps']);
   ok(text(p.choice)&&text(p.label)&&p.available===true&&index(p.point)&&(p.at===null||index(p.at)));
   ok(Array.isArray(p.steps)&&p.steps.length<=4096);
   for(const s of p.steps){fields(s,['actor','point']);ok(s.actor===0&&index(s.point))}
   const matches=here.links.filter(x=>x.id===p.choice);
   ok(matches.length===1&&matches[0].label===p.label&&!matches[0].locked&&!matches[0].passive&&matches[0].available!==false);
 }
 const chosen=f.portals.filter(p=>p.choice===id);
 ok(chosen.length===1&&chosen[0].steps.length>0);
 const portal=chosen[0];
 ok(portal.at===null||portal.at===portal.steps.at(-1).point);
 return {label:f.portals.indexOf(portal),route:here.links.findIndex(l=>l.id===id),shared:portal.at===null};
}

// Never return labels, images, choices or locations. Tap coordinates only
// exist in the disposable page and its controlling Node process.
function install({frame,chart,id}){
 const verify=x=>{if(!x)throw Error('Room invariant')};
 const host=document.querySelector('#session-room'),mini=document.querySelector('#session-map');
 const trigger=()=>mini.querySelector('.cm-trigger');
 const here=chart.chart.floors.find(f=>f.id===chart.chart.floor);
 const routeIndex=here.links.findIndex(l=>l.id===id),index=frame.portals.findIndex(c=>c.choice===id);
 const portal=frame.portals[index],end=portal.steps.at(-1).point;
 const jobs=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let room,serial=0,time=0,baseline,frames=0,calls=0,mapCalls=0,invalid=false,turns=0;
 window.requestAnimationFrame=fn=>{jobs.set(++serial,fn);return serial};
 window.cancelAnimationFrame=k=>jobs.delete(k);
 const map=ContextMap.mount(mini,{onPassage:(choice,revision)=>{
   if(choice!==id||revision!==chart.revision||map.expanded||!room.passage(choice))invalid=true;
   mapCalls++;
 }});
 const row=()=>room.buttons.children[index];
 function geometry(){
   const b=room.board,{x,y,width,height}=b.getBoundingClientRect();
   return JSON.stringify([x,y,width,height,b.width,b.height]);
 }
 function fixed(){verify(geometry()===baseline);frames++}
 function tick(){
   const pending=[...jobs.values()];jobs.clear();time+=100;
   for(const f of pending)f(time);
   fixed();
 }
 function idle(){
   const s=room.sample();
   verify(!s.busy&&!s.done&&s.staged===null&&s.actors[0]===0&&!trigger().disabled&&!invalid&&
     !calls&&!mapCalls&&!jobs.size&&room.stop.hidden&&!row().disabled);
 }
 async function mount(){
   room?.dispose();map.update(null);map.update(chart);
   calls=mapCalls=turns=0;
   room=RoomView.mount(host,frame,choice=>{
     if(choice!==id||!room.sample().done)invalid=true;
     calls++;
   },{map,onViewChange:angle=>{if(angle!==1)invalid=true;turns++}});
   verify(await room.ready);
   baseline=geometry();
   const b=row().getBoundingClientRect();
   verify(b.width>=44&&b.height>=44&&row().scrollWidth<=row().clientWidth+1);
   verify(row().querySelector('.rv-label').textContent===portal.label);
   idle();
 }
 function pos(kind){
   const rect=room.board.getBoundingClientRect();
   const [x,y]=frame.views[room.sample().angle].points[kind==='marker'?portal.point:end];
   const X=rect.x+x*rect.width/frame.width,Y=rect.y+y*rect.height/frame.height;
   verify(X>0&&X<innerWidth&&Y>0&&Y<innerHeight&&document.elementFromPoint(X,Y)===room.board);
   return [X,Y];
 }
 function busy(fromMap=false){
   verify(!invalid&&mapCalls===Number(fromMap)&&!calls&&room.sample().busy&&
     !room.stop.hidden&&trigger().disabled&&row().disabled&&!room.passage(id));
   fixed();
 }
 function walk(manual,fromMap=false){
   busy(fromMap);
   const n=portal.steps.length,limit=reduced?3:Math.max(n,3);
   for(let i=0;i<=limit;i++){
     tick();
     const count=reduced?(i===limit?n:0):Math.min(n,i),s=room.sample();
     verify(!invalid&&s.actors[0]===(count?portal.steps[count-1].point:0)&&s.busy===(i<limit));
     verify(calls===Number(i===limit&&!manual));
   }
   verify(!jobs.size&&mapCalls===Number(fromMap));
   if(manual)verify(room.sample().staged===end&&!room.sample().done&&!trigger().disabled);
 }
 function done(fromMap=false){
   verify(room.sample().done&&trigger().disabled&&room.stop.hidden&&!room.passage(id));
   row().click();trigger().click();tick();
   verify(!invalid&&!map.expanded&&calls===1&&mapCalls===Number(fromMap)&&!jobs.size);
 }
 window.liveRoom={
   mount,pos,walk,done,idle,
   swipe(){
     busy();tick();
     const b=room.board.getBoundingClientRect();
     return [b.x+b.width*.36,b.y+b.height*.5];
   },
   turned(){idle();verify(turns===1&&room.sample().angle===1);fixed()},
   focus(){row().focus();verify(document.activeElement===row())},
   stop(fromMap){
     busy(fromMap);tick();tick();
     const b=room.stop.getBoundingClientRect();
     verify(document.activeElement===room.stop&&b.width>=44&&b.height>=44&&room.sample().busy);
   },
   stopped(fromMap){
     verify(mapCalls===Number(fromMap)&&document.activeElement===(fromMap?trigger():row()));
     mapCalls=0;
     for(let i=0;i<6;i++){tick();idle()}
   },
   opened(){
     const button=mini.querySelectorAll('.cm-route')[routeIndex];
     verify(map.expanded&&document.activeElement===mini.querySelector('.cm-close')&&!room.passage(id));
     verify(button?.tagName==='BUTTON'&&button.querySelector('.cm-label').textContent===portal.label);
   },
   async retire(){
     const old=room,label=row();
     trigger().click();
     const route=mini.querySelectorAll('.cm-route')[routeIndex];
     verify(route&&map.back()&&old.passage(id));tick();
     verify(old.sample().busy&&!calls);
     await mount();
     verify(!old.board.isConnected&&!route.isConnected&&!label.isConnected&&!old.passage(id));
     trigger().click();route.click();verify(map.expanded&&map.back());
     label.click();tick();idle();
   },
   finish(){idle();room.dispose();map.destroy();verify(!host.childElementCount&&!mini.childElementCount);return frames}
 };
}

async function run(cases){
 let browser,stage='inputs';
 const counts={cases:0,viewports:0,stops:0,markers:0,labels:0,manual:0,shared:0,rotations:0,
   map:0,retired:0,actions:0,frames:0,focus:0,keyboard:0};
 try{
   ok(Array.isArray(cases)&&cases.length>0);
   const indexes=Array.from(cases,admit);
   counts.viewports=new Set(cases.map(c=>c.width)).size;
   stage='offline browser';
   ok(!process.env.PWDEBUG&&!/(?:pw:|\*)/.test(process.env.DEBUG||''));
   const {chromium}=require('playwright'),read=n=>fs.readFileSync(path.join(__dirname,'../game',n),'utf8');
   const js=read('minimap.js'),css=read('campaign.css')+'\n'+read('minimap.css');
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
     args:['--disable-background-networking','--disable-breakpad','--disable-crash-reporter',
       '--disable-gpu-shader-disk-cache','--disable-application-cache','--disk-cache-size=0','--mute-audio']});
   for(const [i,c] of cases.entries()){
     stage='mount';
     const {width}=c,{label,route,shared}=indexes[i];
     const p=await browser.newPage({viewport:{width,height:width===320?568:844},
       serviceWorkers:'block',offline:true,isMobile:true,hasTouch:true,reducedMotion:width===390?'reduce':'no-preference'});
     let errors=0;
     p.setDefaultTimeout(4000);
     p.on('request',r=>{if(!r.url().startsWith('data:'))errors++});
     p.on('pageerror',()=>errors++);p.on('console',m=>{if(m.type()==='error')errors++});
     await p.route('**/*',r=>r.abort());
     await p.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+
       '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
       '<div id="areaRoot" class="'+(width===390?'ar-large':'')+'"><main class="ar-page"><div class="ar-inner">'+
       '<div id="session-map"></div><div id="session-room"></div></div></main></div>');
     await p.addStyleTag({content:css});await p.addScriptTag({content:js});await p.evaluate(install,c);
     const mount=()=>p.evaluate(()=>liveRoom.mount());
     const tap=async k=>p.touchscreen.tap(...await p.evaluate(t=>liveRoom.pos(t),k));
     const mark=()=>tap('marker');
     const row=()=>p.locator('.rv-action').nth(label).tap();
     const open=async()=>{
       await p.locator('.cm-trigger').tap();
       await p.evaluate(()=>liveRoom.opened());
       await p.locator('.cm-route').nth(route).tap();
     };
     const stop=async (viaMap,keyboard=false)=>{
       await p.evaluate(m=>liveRoom.stop(m),viaMap);
       if(keyboard){await p.keyboard.press('Enter');counts.keyboard++}
       else await p.locator('.rv-stop').tap();
       await p.evaluate(m=>liveRoom.stopped(m),viaMap);counts.stops++;counts.focus++;
     };
     const finish=async (manual=false,fromMap=false)=>{
       await p.evaluate(([a,b])=>liveRoom.walk(a,b),[manual,fromMap]);
       if(manual)await mark();
       await mark();await p.evaluate(m=>liveRoom.done(m),fromMap);counts.actions++;
     };
     await mount();stage='rotation';
     await mark();
     const [x,y]=await p.evaluate(()=>liveRoom.swipe());
     const touch=await p.context().newCDPSession(p);
     for(const [type,dx] of [['touchStart',0],['touchMove',22],['touchMove',65],['touchEnd',0]]){
       await touch.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx,y}]});
     }
     await touch.detach();await p.evaluate(()=>liveRoom.turned());counts.rotations++;
     stage='marker';await mark();await finish();counts.markers++;
     stage='label stop';await mount();await p.evaluate(()=>liveRoom.focus());await row();await stop(false);
     stage='keyboard stop';await p.keyboard.press('Enter');await stop(false,true);
     stage='label';await row();await finish();counts.labels++;
     stage='approach';await mount();await tap('center');
     if(shared){await p.evaluate(()=>liveRoom.idle());counts.shared++}
     else{await finish(true);counts.manual++}
     stage='map stop';await mount();await open();await stop(true);
     stage='map';await open();await finish(false,true);counts.map++;
     stage='retirement';await mount();await p.evaluate(()=>liveRoom.retire());counts.retired++;
     stage='closing';counts.frames+=await p.evaluate(()=>liveRoom.finish());await p.close();
     stage='isolation';ok(!errors);counts.cases++;
   }
   ok(counts.actions===3*cases.length+counts.manual);
   return counts;
 }catch{throw Error('Phone map check held at room '+stage)}
 finally{if(browser)try{await browser.close()}catch{throw Error('Phone map check held at room cleanup')}}
}
module.exports={run};
