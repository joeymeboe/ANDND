'use strict';
// Installed only by the disposable #42 package driver. Observe the actual
// selected WebGL actor and final canvas blits. All actions use page controls.
const fs=require('node:fs'),path=require('node:path');
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
function install(){
 const now=()=>performance.now(),slots=new WeakMap(),cam={};
 const area='.rv-room:not([hidden]):not([inert])';
 const room=()=>document.querySelector('#session-room '+area);
 const board=()=>room()?.querySelector('.rv-board');
 const stop=()=>document.querySelector('.oh-play .oh-hud .rv-stop:not([hidden]):enabled')||room()?.querySelector('.rv-stop:not([hidden]):enabled');
 const distance=(p,q)=>Math.hypot(...p.map((n,i)=>n-q[i]));
 let view,pose,gait,trace,active,leg,locations=[],lastBlit,rendered,drawn=[];

 const gl=WebGLRenderingContext.prototype,get=gl.getUniformLocation,vec=gl.uniform3fv;
 const motion=gl.uniform4f,base=gl.uniform1f;
 gl.getUniformLocation=function(a,name){
   const k=get.call(this,a,name);if(k)slots.set(k,name);
   return k;
 };
 gl.uniform3fv=function(k,v){
   const key=slots.get(k);
   if(['target','scale','right','up','origin'].includes(key))cam[key]=Array.from(v);
   return vec.call(this,k,v);
 };
 gl.uniform4f=function(k,...args){
   if(slots.get(k)==='gait')gait=args.slice(0,2);
   return motion.call(this,k,...args);
 };
 gl.uniform1f=function(k,v){
   if(window.journeyTrace&&v===0&&slots.get(k)==='base')drawn.push(cam.origin);
   if(v===1&&slots.get(k)==='base')pose={p:cam.origin,stride:gait[0],phase:gait[1]};
   return base.call(this,k,v);
 };
 const ctx=CanvasRenderingContext2D.prototype,draw=ctx.drawImage,arc=ctx.arc;
 ctx.drawImage=function(image,...args){
   const result=draw.call(this,image,...args);
   if(this.canvas.matches('.rv-board')&&image instanceof HTMLCanvasElement&&!image.matches('.rv-board')){
     lastBlit={...pose,t:now(),revision:view?.revision,board:this.canvas};
     if(window.stepClock&&pose)stepClock.samples.push({t:lastBlit.t,p:pose.p.slice(0,2)});
     rendered={...cam};
     if(window.journeyTrace&&pose){journeyTrace.blit(lastBlit,rendered,drawn);drawn=[]}
     if(active&&pose){
       const {board,...sample}=lastBlit;
       leg.draws.push({...sample,camera:[cam.target,cam.right,cam.up,cam.scale]});
     }
     locations=[];
   }
   return result;
 };
 ctx.arc=function(x,y,r,...args){
   if(this.canvas.matches('.rv-board'))locations.push([x,y,r]);
   return arc.call(this,x,y,r,...args);
 };
 function world(frame,i){
   return frame.orbit.points[i].map((n,j)=>n+(frame.floor.offset[j]||0));
 }
 function candidates(remembered=false,square=null,offsetX=0){
   const f=view.frame,b=board(),box=b.getBoundingClientRect();
   function project(p){
     const cam=rendered;
     const dot=v=>v.reduce((s,x,i)=>s+(p[i]-cam.target[i])*x,0);
     return [b.width/2*(1+dot(cam.right)*cam.scale[0]),b.height/2*(1-dot(cam.up)*cam.scale[1])];
   }
   if(remembered)return (f.floor.waypoints||[]).map(t=>{
     const [i,j]=t.cell,[u,v]=project([i+.5,j+.5,0]);
     const x=box.left+u*box.width/b.width,y=box.top+v*box.height/b.height;
     const clearance=Math.min(...locations.map(([a,c])=>Math.hypot(u-a,v-c)*box.width/b.width));
     return {...t,x,y,clearance};
   }).filter(p=>document.elementFromPoint(p.x,p.y)===b&&p.clearance>12)
     .sort((a,b)=>b.clearance-a.clearance);
   return f.walk.routes.filter(r=>square?square.every((n,i)=>f.orbit.points[r.path.at(-1)][i]===n):
     r.path.length>=3&&r.path.length<=8).map(r=>{
     const points=r.path.map(i=>world(f,i)),aim=points.at(-1).slice();
     aim[0]+=offsetX;
     const [u,v]=project(aim);
     const x=box.left+u*box.width/b.width,y=box.top+v*box.height/b.height;
     const clear=locations.every(([a,c])=>Math.hypot(u-a,v-c)*box.width/b.width>23);
     return {x,y,points,clear:(!!square||clear)&&document.elementFromPoint(x,y)===b};
   }).filter(p=>p.clear).sort((a,b)=>b.points.length-a.points.length);
 }
 function begin(kind,target,place,t){
   leg={kind,t,target,place,draws:[],sends:[],answers:[],frames:[],progress:[]};
   trace.push(leg);
 }
 function fail(reason){active=false;roomJourney.error=reason}
 function finish(){active=false;roomJourney.done=true}
 function sample(){
   if(!active)return;
   const t=now(),b=board(),v=fixture.view;
   if(fixture.failed||CampaignApp.screen==='sessionRetry')return fail('Worker or reader rejected movement');
   if(t-leg.t>18000)return fail('No settlement for '+leg.kind+' at '+v.revision+' expected '+leg.target);
   leg.frames.push({t,board:!!b,stop:!!stop(),revision:v.revision});
   if(leg.kind==='stop'&&stop()&&!leg.cancelled){
     leg.cancelled=now();stop().click();
   }
   if(leg.kind==='stop'&&leg.cancelled&&!stop())leg.unlocked??=t;
   if(leg.kind==='partial'&&stop()&&!leg.cancelled&&distance(lastBlit.p,leg.points[2])<.75){
     leg.cancelled=now();stop().click();
   }
   if(v.revision>leg.target)return fail('Extra committed movement');
   if(v.revision===leg.target&&v.place===leg.place&&!v.pending&&v.walk&&b&&leg.answers.length===leg.sends.length&&
      !stop()&&lastBlit?.board===b&&lastBlit.revision===v.revision&&
      (leg.kind==='door'||distance(lastBlit.p,world(view.frame,view.frame.actors[0]))<.0001)){
     leg.end=t;leg.draw=lastBlit.t;leg.proof=v.proof;
     if(leg.kind==='door')leg.landing=world(view.frame,view.frame.actors[0]);
     if(leg.kind==='stop'){
       if(!leg.cancelled||v.proof!==roomJourney.startProof)return fail('Stop changed committed position');
       finish();return;
     }
     if(leg.kind==='partial'){
       if(!leg.cancelled||distance(lastBlit.p,leg.points[1])>.0001||v.proof===roomJourney.startProof||
          !leg.progress.some(r=>r.end&&r.n===1))return fail('Stop saved beyond the reached prefix');
       finish();return;
     }
     if(leg.kind==='walk'&&distance(lastBlit.p,leg.points.at(-1))>.0001)return fail('Wrong walk landing');
     if(trace.length===7){finish();return}
     const dest=v.place==='Library'?'Upper hall':'Library';
     const choices=v.actions.filter(a=>a.verb==='go'&&a.label.endsWith('· '+dest));
     if(choices.length!==1)return fail('No unique reverse');
     const action=choices[0];
     const label=[...room().querySelectorAll('.rv-actions button')].find(node=>
       node.querySelector('.rv-label')?.textContent===action.label);
     const button=label||document.querySelector('#session-action-'+v.actions.indexOf(action));
     if(!button||button.disabled||button.hidden)return fail('No enabled reverse');
     // No driver round trip, readiness hint, screenshot or timer. Issue
     // the next gesture in the same callback that sees the usable board.
     const steps=view.frame.floor?.passages?.find(p=>p.id===action.id)?.path.length;
     if(!steps)return fail('Missing authorized route');
     begin('door',v.revision+steps+1,dest,now());
     leg.steps=steps;
     leg.startRev=v.revision;
     button.click();
   }
   if(active)requestAnimationFrame(sample);
 }
 window.roomJourney={
   feet:()=>lastBlit.p.slice(0,2),
   lens:()=>rendered&&[rendered.scale,rendered.right,rendered.up,rendered.target],
   markers:()=>locations.filter(p=>p[2]===10).length,
   markerCenters(){
     const b=board(),box=b.getBoundingClientRect();
     return locations.filter(p=>p[2]===10).map(([x,y])=>
       [box.left+x*box.width/b.width,box.top+y*box.height/b.height]);
   },
   overhead:()=>!!rendered&&Math.abs(rendered.up[2])<1e-7,
   project(p){
     const b=board().getBoundingClientRect(),c=rendered;
     const dot=v=>v.reduce((s,x,i)=>s+(p[i]-c.target[i])*x,0);
     return [b.left+b.width/2*(1+dot(c.right)*c.scale[0]),b.top+b.height/2*(1-dot(c.up)*c.scale[1])];
   },
   centered(){return !!view?.frame?.walk&&lastBlit?.board===board()&&
     distance(lastBlit.p,world(view.frame,view.frame.actors[0]))<.0001},
   sent(m){
     if(!active)return;
     if(m.op==='play')leg.sends.push({t:now(),op:m.command.op});
     if(m.op==='reach')leg.progress.push({t:now(),kind:'reach',n:m.count,end:!!m.end});
   },
   received(d){
     if(active&&Number.isInteger(d.limit))leg.progress.push({t:now(),kind:'limit',n:d.limit});
     if(!d.proof)return;
     view=d.value;
     if(active&&leg.steps&&view.place===leg.place&&view.revision>=leg.startRev+2&&view.revision<=leg.target)
       leg.target=view.revision;
     if(active)leg.answers.push({t:now(),revision:view.revision,stopped:view.stopped===true,
       trail:view.trail?.map(r=>r.revision),timing:d.timing});
   },
   candidates,
   arm({target,cancel}){
     this.error=null;this.done=false;this.startProof=fixture.view.proof;
     const initial=fixture.view.revision;
     trace=this.trace=[];this.missed=false;
     const b=board(),here=pose.p;
     document.addEventListener('pointerup',()=>{
       active=true;
       if(cancel==='partial')begin('partial',initial+1,fixture.view.place,now());
       else begin(cancel?'stop':'walk',initial+(cancel?0:target.points.length),fixture.view.place,now());
       leg.points=[here,...target.points];
     },{capture:true,once:true});
     b.addEventListener('pointerup',()=>{
       if(!stop()){
         active=false;this.missed=true;
         if(leg.sends.length||room().querySelector('dialog[open]'))fail('Ground tap intercepted');
         return;
       }
       requestAnimationFrame(sample);
     },{once:true});
   }
 };
}
const ms=n=>Math.round(n*10)/10;
function analyze(leg){
 const {t,end,frames,draws,sends,answers,progress}=leg;
 const times=[t,...frames.map(r=>r.t)];
 const gaps=times.slice(1).map((n,i)=>n-times[i]);
 const result={kind:leg.kind,totalMs:ms(end-t),toDrawMs:ms(leg.draw-t),
   frameGapMs:ms(Math.max(...gaps)),blankFrames:frames.filter(f=>!f.board).length,
   sends:sends.map(a=>a.op),replies:answers.length,progress:progress.length,
   toSendMs:sends.length?ms(sends[0].t-t):null,
   sendToUsableMs:sends.length?ms(end-sends[0].t):null,
   lastReplyToDrawMs:answers.length?ms(leg.draw-answers.at(-1).t):null};
 check(!result.blankFrames,'Missing board during movement');
 if(leg.kind==='stop'){
   if(sends.length)check(sends.length===1&&sends[0].op==='walk'&&answers.length===1&&
     answers[0].stopped&&answers[0].revision===leg.target&&progress.some(r=>r.end&&r.n===0),
     'Missing zero-step stopped receipt');
   return {...result,stopped:answers[0]?.stopped??false,unchangedRevision:leg.target,
     stopToControlsMs:ms(leg.unlocked-leg.cancelled)};
 }
 if(leg.kind==='door'){
   check(leg.steps,'Missing authorized door landings');
   check(sends.length===1&&sends[0].op==='walk'&&answers.length===1&&
     answers[0].trail?.length===leg.target-leg.startRev-1&&answers[0].trail.every((rev,i)=>rev===leg.startRev+1+i)&&
     progress.some(r=>r.kind==='reach'&&r.n===leg.steps&&r.end),'Lost approach or crossing decision');
   const moving=draws.some(r=>r.stride>0&&r.revision<leg.target);
   check(moving&&draws.some(r=>r.revision===leg.target&&Math.hypot(...r.p.map((x,i)=>x-leg.landing[i]))<.001),'Missing continuous door walk');
   return {...result,continuous:true,approachSamples:draws.filter(r=>r.stride>0).length};
 }
 const n=leg.points.length-1;
 check(sends[0]?.op==='walk'&&sends.length===1&&answers.length===1&&answers[0].trail?.length===n-1&&
     answers[0].trail.every((rev,i)=>rev===leg.target-n+1+i),'Wrong local walk lineage');
 check(progress.some(r=>r.kind==='reach'&&r.n===n&&r.end),'Missing final reached count');

 const samples=draws.filter(r=>r.t<=leg.draw);
 check(samples.some(r=>r.stride>0)&&frames.some(r=>r.stop),'No walking animation');
 const moving=[],camera=JSON.stringify(samples[0].camera);
 let last=-1;
 for(const r of samples){
   check(camera===JSON.stringify(r.camera),'Camera shifted on walk');
   const d=leg.points.slice(1).findIndex((p,i)=>{
     const a=leg.points[i];
     return Math.abs(Math.hypot(r.p[0]-p[0],r.p[1]-p[1])+Math.hypot(r.p[0]-a[0],r.p[1]-a[1])-1)<.0001;
   });
   check(d>=0,'Off path animation');
   const p=leg.points[d],position=d+Math.hypot(r.p[0]-p[0],r.p[1]-p[1]);
   check(position>=last-.0001,'Backward jump during walk');
   if(position>last+.0001)moving.push({t:r.t,position,stride:r.stride});
   last=position;
 }
 check(Math.abs(last-n)<.0001,'Missing animated arrival');
 const shifts=moving.slice(1).map((p,i)=>({delta:p.position-moving[i].position,ms:p.t-moving[i].t}));
 return {...result,squares:n,samples:moving.length,firstMoveMs:ms(moving[1].t-t),
   maxShift:Math.round(Math.max(...shifts.map(s=>s.delta))*1000)/1000,
   maxMotionGapMs:ms(Math.max(...shifts.map(s=>s.ms))),idleBetween:moving.filter(p=>p.position>.001&&p.position<n-.001&&!p.stride).length};
}
async function run({page,device,where}){
 const board=page.locator('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
 await board.waitFor({state:'visible'});await board.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>roomJourney.centered());
 await page.evaluate(()=>document.querySelector('#session-room .rv-locate').click());
 const touch=device.touch??((x,y)=>page.touchscreen.tap(x,y));
 const initial=await page.evaluate(()=>fixture.view.revision);
 const targets=await page.evaluate(()=>roomJourney.candidates());
 let selected;
 const log=async name=>{
   const r=await page.evaluate(()=>({error:roomJourney.error,missed:roomJourney.missed,trace:roomJourney.trace}));
   fs.writeFileSync(path.join(where,name+'.json'),JSON.stringify(r),{mode:0o600});
   check(!r.error,r.error);return r;
 };
 for(const target of targets){
   await page.evaluate(target=>roomJourney.arm({target,cancel:true}),target);
   await touch(target.x,target.y);
   await page.waitForFunction(()=>roomJourney.done||roomJourney.error||roomJourney.missed);
   const trial=await log('stop');
   if(!trial.missed){selected=target;break}
 }
 check(selected,'No clear multi-square ground target ('+targets.length+' candidates)');
 await page.evaluate(target=>roomJourney.arm({target,cancel:false}),selected);
 await touch(selected.x,selected.y);
 await page.waitForFunction(()=>roomJourney.done||roomJourney.error||roomJourney.missed,null,{timeout:60000});
 const {trace}=await log('journey');
 check(trace.length===7&&new Set(trace.map(r=>r.proof)).size===7,'Missing distinct decisions');
 const stop=JSON.parse(fs.readFileSync(path.join(where,'stop.json'))).trace[0];
 const legs=trace.map(analyze),doors=legs.slice(1);
 if(legs[0].sends[0]==='walk')check(stop.answers[0]?.stopped,'Missing stopped acknowledgment');
 const summary={initial,stop:analyze(stop),legs,approachSamples:doors[0].approachSamples,
   lateDoors:doors.filter(r=>r.sendToUsableMs>100).length,
   wideFrameGaps:doors.filter(r=>r.frameGapMs>1000/30).length};
 if(process.env.ROOM_PARTIAL){
   check(doors.every(row=>row.continuous),'Missing continuous crossing');
   await page.waitForFunction(()=>roomJourney.centered());
   const partial=await page.evaluate(()=>roomJourney.candidates());
   for(const target of partial){
     await page.evaluate(target=>roomJourney.arm({target,cancel:'partial'}),target);
     await touch(target.x,target.y);
     await page.waitForFunction(()=>roomJourney.done||roomJourney.error||roomJourney.missed);
     const trial=await log('partial');
     if(trial.missed)continue;
     const leg=trial.trace[0];
     check(leg.target===trace.at(-1).target+1&&leg.answers.length===1&&
       leg.answers[0].trail?.length===0,'Incorrect saved prefix');
     summary.partial={revision:leg.target,stoppedAfter:1,remaining:target.points.length-1,
       stopToReadyMs:ms(leg.end-leg.cancelled)};
     break;
   }
   check(summary.partial,'No target for partial stop');
 }
 fs.writeFileSync(path.join(where,'journey-summary.json'),JSON.stringify(summary,null,2)+'\n',{mode:0o600});
 return {summary,finish:summary.partial?.revision??trace.at(-1).target,place:trace.at(-1).place};
}
module.exports={install,run};
