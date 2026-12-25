// Public fixtures. Reproduce the saved walk up to each crossing with the real
// controller and clock, then compare drawn feet with the visible tread centers.
'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const {journey}=require('../campaign/autoplay-linked.cjs');
const digest=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const file=path.resolve(process.argv[2]||'ANDND-Play.html');
const baseline=digest(fs.readFileSync(file)),out=path.resolve(__dirname,'../evidence/production/27');
let previous;
const checkpoints={};
journey(7,{observe(slot,x){
  if(x.kind==='passage')checkpoints[x.id]=previous;
  previous=slot.board;
}});
function verify({checkpoints,hz,reduced}){
 const check=(x,m)=>{if(!x)throw Error(m)};
 const host=document.createElement('div');
 host.style.cssText='position:fixed;inset:0;z-index:999';document.body.append(host);
 const world=Board3D.view(),draw=world.drawStage;
 const queue=new Map(),deadlines=new Map(),traces=[],states=[];
 let now=10000,id=0,writes=0,saved,frames,latest;
 Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
 window.requestAnimationFrame=f=>{queue.set(++id,f);return id};
 window.cancelAnimationFrame=i=>queue.delete(i);
 window.setTimeout=(cb,time,...args)=>{deadlines.set(++id,{at:now+time,cb:()=>cb(...args)});return id};
 window.clearTimeout=i=>deadlines.delete(i);
 const state=()=>SquareUI.current.state,surface=()=>SquareUI.current.surface;
 const mount=(map,state)=>SquareUI.mount(host,{map,state,save(s){saved=Area.copy(s);writes++;return true},close(){}});
 const frame=dt=>{
   const t=now+dt;
   for(;;){
     const d=[...deadlines].sort((a,b)=>a[1].at-b[1].at)[0];
     if(!d||d[1].at>t)break;
     deadlines.delete(d[0]);now=d[1].at;d[1].cb();
   }
   now=t;
   const batch=[...queue.values()];queue.clear();for(const cb of batch)cb(now);
 };
 world.drawStage=function(cam,t,config){
   const u=config.actors.find(i=>i.id==='hero');
   if(u){
     latest={ms:now,x:u.x,y:u.y,z:u.z,yaw:u.yaw,step:u.tread!==undefined,anchor:cam.xy({x:0,y:0})};
     if(frames)frames.push(latest);
   }
   draw.call(this,cam,t,config);
 };
 const button=(id,scope='sq')=>{
   const b=host.querySelector('[data-'+scope+'="'+id+'"]');
   check(b&&!b.disabled,id);b.click();
 };
 function settle(){
   const walk=state().walk;
   if(walk)frame(Math.max(560,walk.path.length*190));
 }
 function cross(id,mode,back){
   const previous=state(),count=writes,initial=previous.arrivals;
   frames=[];
   if(mode==='model'){
     const s=surface(),t=s.targets.find(x=>x.id===id),p=s.cam.xy(t,t.height*.45);
     check(s.pick(s.cam,p.x,p.y),'unpicked '+id);
   }else button('go-'+id);
   const walking=!!state().walk;
   if(walking)frames=[];
   settle();
   check(state().arrivals===initial+1&&state().floor!==previous.floor,'arrival '+id);
   check(writes===count+1+Number(walking),'extra write '+id);
   const label=previous.floor+' / '+id,landing=surface().xy(state().positions.hero);
   const treads=surface().flights.get(back)||[];
   for(let i=0;i<hz;i++)frame(1000/hz);
   const still=latest;
   check(Math.hypot(still.x-landing.x,still.y-landing.y,still.z)<1e-7,'endpoint '+id);
   const steps=frames.filter(p=>p.step),at=frames[0].ms;
   if(!reduced&&treads.length){
     check(steps.length>=treads.length,'missing steps '+label);
     const knots=[...treads,{...landing,z:0}];
     for(const v of steps){
       const k=Math.min(treads.length-1,Math.floor((v.ms-at+1e-6)/51));
       const f=knots[k],g=knots[k+1],span=k+1===treads.length?140:51;
       const q=(v.ms-at-51*k)/span;
       check(q>=-1e-6&&q<=1+1e-6,'unexpected time');
       check(Math.hypot(v.x-f.x-(g.x-f.x)*q,v.y-f.y-(g.y-f.y)*q)<1e-5,'walked off treads');
       check(Math.abs(v.z-f.z-(g.z-f.z)*q*q*(3-2*q))<1e-5,'missed height');
       check(JSON.stringify(v.anchor)===JSON.stringify(still.anchor),'moving camera');
     }
     check(Math.abs(steps[0].z)>.7,'first riser');
     check(id==='ascend'?steps[0].z<0:steps[0].z>0,'climb direction');
   }else check(!steps.length,'unexpected stair animation');
   const rows=steps.filter((p,i)=>!i||i===Math.floor(steps.length/2)||i===steps.length-1).concat(still)
     .map(p=>[p.ms-at,p.x,p.y,p.z,p.yaw].map(z=>+z.toFixed(4)));
   traces.push({label,hz,reduced,mode,walking,treads:treads.length,frames:steps.length,rows});
   check(Area.canonical(saved)===Area.canonical(state())&&writes===count+1+Number(walking),'changed snapshot');
   states.push(Area.hash(Area.canonical(state())));
   frames=null;
 }
 mount(SquareDemo,Square.create(SquareDemo,7,'wizard'));
 button('go-ascend');frame(185);button('stop');frame(900);
 check(!state().arrivals&&!state().walk&&!latest.step,'cancelled');
 cross('ascend','model','descend');
 const n=writes;
 mount(SquareDemo,saved);
 check(!latest.step&&writes===n,'reload');
 cross('descend','button','ascend');
 mount(LockhouseMap,checkpoints.enter);
 cross('enter','button','leave');
 button('take');settle();
 check(Area.canonical(state())===Area.canonical(checkpoints.ascend),'public approach');
 cross('ascend','model','descend');
 button('engage');settle();
 check(state().battle?.active==='hero','turn is unavailable');
 button('more','tac');button('choose-dodge','tac');
 const before=writes;button('confirm','tac');frame(800);
 const hero=state().battle.units.hero;
 check(!hero.action&&hero.dodge&&writes===before+1,'confirmed cost');
 states.push(Area.hash(Area.canonical(state())));
 mount(LockhouseMap,checkpoints.descend);
 cross('descend','button','ascend');
 cross('leave','button','enter');
 return {states,traces};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   let first;
   const traces=[];
   for(const [hz,reduced] of [[30,false],[60,false],[60,true]]){
     const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:360,height:780},reducedMotion:reduced?'reduce':'no-preference'});
     const errors=[];
     p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('external request')});
     p.on('pageerror',e=>errors.push(e.message));
     await p.goto(pathToFileURL(file).href);
     await p.locator('#opening').waitFor({state:'hidden'});
     const results=await p.evaluate(verify,{checkpoints,hz,reduced});
     a.deepEqual(errors,[]);
     if(first)a.deepEqual(results.states,first);
     else first=results.states;
     a.deepEqual(results.traces.map(t=>t.treads),[7,7,0,6,12,0]);
     traces.push(...results.traces);
     console.log('PASS',hz+' Hz',reduced?'reduced':'normal','stair poses',results.traces.map(x=>x.frames).join('/'),'one commit per crossing, two light settings, a Dodge action and 7 identical state hashes');
     await p.close();
   }
   a.equal(digest(fs.readFileSync(file)),baseline);
   console.log('PASS public 3D route, abort and reload · HTML',baseline,'· state digest',digest(JSON.stringify(first)));
   fs.writeFileSync(path.join(out,'flight31.json'),JSON.stringify({baseline,states:first,traces},null,2)+'\n');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
