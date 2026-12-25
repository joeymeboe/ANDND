'use strict';
// Public scene and its actual controller and draw calls. The test clock
// advances inside one browser task. It never edits a map, path or saved state.
const a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const html=fs.readFileSync(process.argv[2]||'ANDND-Play.html','utf8');
const hash=require('node:crypto').createHash('sha256').update(html).digest('hex');
async function run(context,hz,url){
 const p=await context.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:360,height:780}});
 try{
   const errors=[];p.setDefaultTimeout(9000);
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('unexpected request')});
   await p.goto(url);
   await p.locator('#opening').waitFor({state:'hidden'});
   if(await p.locator('#areaLane').isVisible())await p.locator('#areaLane').tap();
   for(const id of ['beginQuest','pause','adventures','beacon'])await p.locator('#'+id).tap();
   await p.locator('.sq-board canvas').waitFor();
   const traces=await p.evaluate(fps=>{
     const view=()=>SquareUI.current,board=()=>view().state,target=()=>view().surface;
     const world=Board3D.view(),normal=world.drawStage;
     const queue=new Map(),tasks=new Map(),trace=[];
     const saved=[requestAnimationFrame,cancelAnimationFrame,setTimeout,clearTimeout];
     let tick=10000,seq=0,clip=null;
     const button=k=>document.querySelector('[data-sq="'+k+'"]').click();
     const send=([q,r])=>document.querySelector('.sq-cell[data-q="'+q+'"][data-r="'+r+'"]')
       .dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
     const snap=()=>({revision:board().revision,floor:board().floor,arrivals:board().arrivals,
       positions:board().positions,selected:board().selected,walking:!!board().walk,history:board().history.map(h=>h.kind)});
     const frames=t=>{
       tick=t;
       const callbacks=Array.from(queue.values());queue.clear();for(const cb of callbacks)cb(t);
     };
     const deadlines=until=>{
       while(tasks.size){
         const [id,{at,cb}]=[...tasks].sort((a,b)=>a[1].at-b[1].at)[0];
         if(at>until)break;
         tasks.delete(id);tick=at;cb();
       }
     };
     function journey(label,action,cancel=0){
       const start=tick,origin=board().positions.hero,xy=target().xy;
       clip={label,start,before:snap(),poses:[]};trace.push(clip);
       if(Array.isArray(action))send(action);else button('go-'+action);
       const walk=board().walk;
       if(!walk)throw Error('missing path '+label);
       clip.path=[origin,...walk.path];clip.points=clip.path.map(xy);
       const duration=Math.max(560,190*walk.path.length);
       clip.duration=duration;clip.cancel=cancel;
       const n=Math.ceil(duration*fps/1000);
       for(let i=1;i<=n;i++){
         const next=start+i*1000/fps;deadlines(next);frames(next);
         if(cancel&&i===Math.round(cancel*fps/1000))button('stop');
       }
       clip.end=snap();
       clip.expected=target().xy(board().positions.hero);
       // Advance beyond all completion deadlines, then force the visibility
       // redraw for a second, real idle pose at the same canonical cell.
       deadlines(start+duration+900);frames(start+duration+900);
       document.dispatchEvent(new Event('visibilitychange'));
       clip.idle=snap();
       if(Area.canonical(AreaUI.vault.current.board)!==Area.canonical(board()))throw Error('write mismatch');
       clip=null;
     }
     try{
       Object.defineProperty(performance,'now',{configurable:true,value:()=>tick});
       window.requestAnimationFrame=f=>{queue.set(++seq,f);return seq};
       window.cancelAnimationFrame=id=>queue.delete(id);
       window.setTimeout=(f,delay,...args)=>{tasks.set(++seq,{at:tick+delay,cb:()=>f(...args)});return seq};
       window.clearTimeout=id=>tasks.delete(id);
       world.drawStage=function(cam,t,o){
         const actor=o.actors.find(u=>u.id==='hero');
         if(clip&&actor)clip.poses.push({ms:tick-clip.start,floor:board().floor,walking:!!board().walk,
           x:actor.x,y:actor.y,z:actor.z,yaw:actor.yaw,stride:actor.stride||0,phase:actor.phase||0,scale:actor.scale,stepOffset:actor.stepOffset,anchor:cam.xy({x:0,y:0})});
         return normal.call(this,cam,t,o);
       };
       journey('straight',[2,2]);
       journey('corner',[0,4]);
       journey('stop',[4,0],400);
       journey('cancel-stairs','ascend',400);
       journey('up','ascend');
       journey('roof',[2,2]);
       journey('down','descend');
       return trace;
     }finally{
       world.drawStage=normal;
       [window.requestAnimationFrame,window.cancelAnimationFrame,window.setTimeout,window.clearTimeout]=saved;
       delete performance.now;
     }
   },hz);
   a.deepEqual(errors,[]);
   return traces;
 }finally{await p.close()}
}
const round=x=>Math.round(x*10000)/10000;
const dist=(p,q)=>Math.hypot(q.x-p.x,q.y-p.y);
const angle=(x,y)=>Math.abs(Math.atan2(Math.sin(x-y),Math.cos(x-y)));
function verify(hz,traces){
 const poses=[];
 for(const c of traces){
   const tag=hz+' '+c.label,walking=c.poses.filter(p=>p.walking),still=c.poses.filter(p=>!p.walking);
   a(walking.length>=5&&still.length>=2,tag+' samples');
   a.equal(c.end.walking,false);a.deepEqual(c.end,c.idle);
   a.equal(c.end.revision,c.before.revision+2);a.equal(c.end.history.at(-1),c.cancel?'stop':'finish');
   a.equal(c.end.arrivals,c.before.arrivals+Number(['up','down'].includes(c.label)));
   if(c.cancel)a.deepEqual(c.end.positions,c.before.positions);
   if(c.label==='up')a.deepEqual([c.end.floor,c.end.positions.hero],['roof',{q:0,r:1}]);
   if(c.label==='down')a.deepEqual([c.end.floor,c.end.positions.hero],['yard',{q:5,r:4}]);
   if(c.before.floor===c.end.floor&&!c.cancel)a.deepEqual(c.end.positions.hero,c.path.at(-1));
   let maxError=0,maxTurn=0,turns=0,left=false,right=false;
   for(const [i,p] of walking.entries()){
     const f=p.ms/c.duration*(c.points.length-1),k=Math.floor(f),v=f-k;
     const from=c.points[k],to=c.points[k+1];
     const expected={x:from.x+(to.x-from.x)*v,y:from.y+(to.y-from.y)*v};
     maxError=Math.max(maxError,dist(p,expected));a.equal(p.z,0,tag+' floor');
     a(Math.abs(p.phase/(Math.PI*2)-f)<1e-6,tag+' phase');
     a(p.stride>=0&&p.stride<=1);a.equal(p.floor,c.before.floor);
     if(i)maxTurn=Math.max(maxTurn,angle(p.yaw,walking[i-1].yaw));
     if(v<.7)a(angle(p.yaw,Math.atan2(to.x-from.x,from.y-to.y))<1e-6,tag+' facing');
     if(k+2<c.points.length&&v>.72){
       const next=c.points[k+2],a0=Math.atan2(to.x-from.x,from.y-to.y),a1=Math.atan2(next.x-to.x,to.y-next.y);
       if(angle(a0,a1)>.1&&angle(a0,p.yaw)>.01&&angle(a1,p.yaw)>.01)turns++;
     }
     // Shader lift for a low vertex on each side of the actor's legs.
     const lift=[-1,1].map(side=>Math.max(0,-side*Math.cos(p.phase))*.139*p.stride*p.scale);
     a.equal(Math.min(...lift),0);left||=lift[0]>.05;right||=lift[1]>.05;
   }
   a(left&&right&&maxError<1e-6,tag+' alternating lift and path');
   if(c.label==='corner')a(turns>0,tag+' eased corner');
   let resting=still;
   if(c.cancel){
     const before=walking.at(-1),start=still[0];
     a.equal(c.before.selected,c.end.selected);
     a.deepEqual(c.before.positions,c.end.positions);
     a(dist(before,start)<1e-6,tag+' continuous cancellation');
     a(angle(before.yaw,start.yaw)<1e-6,tag+' continuous facing');
     const returning=still.filter(p=>p.stride>0);
     resting=still.filter(p=>!p.stride);
     a(returning.length>2&&resting.length>=2,tag+' rewind then rest');
     a(resting[0].ms-before.ms<=320+1000/hz+.01,tag+' bounded duration');
     let previous=before.phase,peak=0;
     for(const [i,p] of returning.entries()){
       a(p.phase<=previous+1e-8&&p.phase>=0,tag+' backwards');
       previous=p.phase;
       const f=p.phase/(2*Math.PI),k=Math.floor(f),v=f-k;
       const from=c.points[k],to=c.points[k+1];
       a(dist(p,{x:from.x+v*(to.x-from.x),y:from.y+v*(to.y-from.y)})<1e-6,tag+' exact path reversal');
       if(i)peak=Math.max(peak,dist(returning[i-1],p)/dist(c.points[0],c.points[1]));
     }
     for(const p of c.poses)a.deepEqual(p.anchor,before.anchor,tag+' fixed camera');
     console.log('PASS',tag,'Stop discontinuity',round(dist(before,start)), 'peak return step',round(peak),'squares',returning.length,'return poses, settled in',round(resting[0].ms-before.ms),'ms. Selected actor, both positions, camera and saved state match.');
   }
   for(const p of resting){
     a.equal(p.stride,0);a.equal(p.z,0);
     a(dist(p,c.expected)<1e-6&&angle(p.yaw,resting[0].yaw)<1e-6,tag+' rest');
   }
   const idx=c.label==='corner'?walking.findIndex(p=>p.phase>1.45*Math.PI):Math.floor(walking.length/2);
   const rows=[walking[0],walking[idx],walking.at(-1),still[0],still.at(-1)].map(p=>
     [round(p.ms),p.floor,round(p.x),round(p.y),round(p.z),round(p.yaw),round(p.stride),round(p.phase)]);
   poses.push({hz,label:c.label,frames:walking.length,turnSamples:turns,maxYawChange:round(maxTurn),
     pathError:round(maxError),path:c.path.map(p=>[p.q,p.r]),landing:c.end.positions,rows});
 }
 // A low, planted shoe vertex has no vertical lift for the middle half
 // of the first straight cycle. Its sideways coordinate is constant, so
 // the shader's forward translation gives its exact longitudinal travel.
 const first=traces[0],stance=first.poses.filter(p=>p.walking&&p.phase>=Math.PI/2&&p.phase<=Math.PI*1.5);
 a(stance.length>=2&&stance.every(p=>angle(p.yaw,Math.PI)<1e-6&&p.stride===1));
 const y=stance.map(p=>p.y+p.scale*(p.stepOffset-.075));
 const slip=(Math.max(...y)-Math.min(...y))/dist(first.points[0],first.points[1]);
 console.log('PASS',hz,'Hz scripted clock, real renderer.',poses.reduce((n,p)=>n+p.frames,0),'moving poses. Paths, turns, grounded roots, landings, Stop and idle verified.');
 a(slip<1e-6,'planted contact');
 console.log('PASS',hz,'Hz, first straight contact sample spans',round(slip),'square widths along the path. No intermediate vertical stair poses.');
 return poses;
}
(async()=>{
 a(html.includes('p.y+=side*leg*(stepOffset-stride*.075)')&&html.includes('max(0.,-side*cos(phase))*leg*.139*stride'));
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-stride-')),file=path.join(directory,'game.html');
 fs.writeFileSync(file,html,{flag:'wx',mode:0o600});
 let browser;
 try{
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
     args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   console.log('Offline Chromium',browser.version(),'360×780 · candidate HTML SHA-256',hash);
   const url=pathToFileURL(file).href,slow=await run(browser,30,url),fast=await run(browser,60,url);
   for(const [i,c] of slow.entries()){
     a.deepEqual(c.end,fast[i].end);a.deepEqual(c.path,fast[i].path);
     for(const p of c.poses.filter(p=>p.walking)){
       const other=fast[i].poses.find(x=>x.walking&&Math.abs(x.ms-p.ms)<1e-5);
       a(other&&dist(p,other)<1e-6&&angle(p.yaw,other.yaw)<1e-6,c.label+' shared times');
     }
   }
   const output=[...verify(30,slow),...verify(60,fast)];
   console.log('PASS identical paths, poses at shared timestamps and final square pairs.');
   if(process.env.STRIDE_POSES)fs.writeFileSync(process.env.STRIDE_POSES,JSON.stringify(output)+'\n',{flag:'wx'});
 }finally{
   await browser?.close();fs.unlinkSync(file);fs.rmdirSync(directory);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
