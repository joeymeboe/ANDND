'use strict';
// Offline fixtures only. Compare projected samples and the actual blit, including
// retained WebGL resources, clipped cutaways and non-interactive remembered props.
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const source=name=>fs.readFileSync(path.join(__dirname,'../game',name+'.js'),'utf8');

function compare(){
 const check=(ok,label)=>{if(!ok)throw Error(label)};
 const contexts=new Set(),proto=WebGLRenderingContext.prototype;
 let uploads=0,deleted=0,draws=0,gl;
 const upload=proto.bufferData,remove=proto.deleteBuffer,draw=proto.drawArrays;
 proto.drawArrays=function(...args){draws++;return draw.apply(this,args)};
 proto.bufferData=function(...args){
   contexts.add(gl=this);uploads++;return upload.apply(this,args);
 };
 proto.deleteBuffer=function(...args){deleted++;return remove.apply(this,args)};
 function room(color){
   const xyz=[],rgb=[],tri=[],cuts=[[0,1]],points=[[.5,.9,0]];
   function face(vertices,tint,cut=-1){
     const i=vertices.map(p=>{
       const id=xyz.findIndex(q=>p.every((v,j)=>v===q[j]));
       return id<0?xyz.push(p)-1:id;
     });
     const k=rgb.push(tint)-1;
     tri.push([i[0],i[1],i[2],k,cut],[i[0],i[2],i[3],k,cut]);
   }
   function box(x,y,z,w,d,h,c){
     const base=[[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]];
     const top=base.map(([a,b])=>[a,b,z+h]);
     face(top,c);
     for(let i=0;i<4;i++){
       const j=(i+1)%4;
       face([base[i],base[j],top[j],top[i]],c);
     }
   }
   face([[0,0,0],[1,0,0],[1,1,0],[0,1,0]],[192,153,117]);
   box(.08,.3,.01,.41,.47,.39,[159,81,43]);
   box(.06,.27,.4,.45,.53,.07,color);
   box(.25,.77,.24,.08,.04,.15,[255,212,76]);
   box(.65,.36,0,.17,.21,.58,[127,136,242]);
   box(.63,.35,.59,.21,.21,.2,[234,173,114]);
   // Deliberately last. It must remain behind the chest and figure, then cut away.
   face([[0,.02,0],[1,.02,0],[1,.02,1.27],[0,.02,1.27]],[77,182,147],0);
   return {v:1,xyz,rgb,tri,points,cuts,lights:[]};
 }
 const key='a'.repeat(24),left=room([252,174,65]),right=room([115,202,248]);
 const hall={v:1,key,offset:[1,-1],cells:[],walls:[]};
 const den={...hall,offset:[2,-1],cells:[[1,-1]],walls:[[[1,-1],[2,-1]]]};
 const copy=o=>structuredClone(o);
 const diff=(a,b)=>a.reduce((sum,v,i)=>sum+(v!==b[i]),0);
 const sheet=document.createElement('canvas'),h=320;
 sheet.width=3*390;sheet.height=h*2;
 const out=sheet.getContext('2d'),surface=[],layers=[],controls=[],pacing=[];
 for(const w of [320,390]){
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
   const pen=canvas.getContext('2d',{willReadFrequently:true});
   const prior={key,width:w,yaw:0,tilt:.7,target:[2,-.5,.42],scale:w/2.65};
   const make=(o,f,p=prior)=>RoomOrbit.create(o,w,h,f,p);
   const show=(orbit,slot)=>{
     check(orbit.draw(pen)===false,'memory scheduled an actor');
     check(gl.getError()===0,'GL error');
     if(slot!==undefined)out.drawImage(canvas,slot*390,w===320?0:h);
     return pen.getImageData(0,0,w,h).data;
   };
   const rgb=(o,point)=>{
     const [x,y]=o.project(point);
     return Array.from(pen.getImageData(Math.floor(x),Math.floor(y),1,1).data.slice(0,3));
   };
   const lid=[1.3,-.45,.47],head=[1.74,-.44,.79],wall=[1.57,-.98,1.12];
   const a=make(left,hall),first=show(a,0),n=contexts.size;
   const live=rgb(a,lid),person=rgb(a,head),landmark=a.project(lid);
   check(live[0]>175&&live[2]<80,'missing gold lid');
   check(a.covered(...landmark,0),'live prop absent from hit test');
   const observation=copy(RoomMesh.capture(left,hall));
   check(observation.length===1&&observation[0].cuts?.length,'missing clipped memory');
   const camera=a.camera();a.dispose();a.dispose();
   check(!a.remember(observation),'late observation accepted');
   let refused=false;try{show(a)}catch{refused=true}check(refused,'disposed renderer drew');
   const b=make(right,den,camera);
   const drift=Math.hypot(...b.project(lid).map((v,i)=>v-landmark[i]));
   check(drift<1e-8,'same-floor drift');
   check(b.remember(observation),'rejected observation');
   const second=show(b,1),dim=rgb(b,lid),pose=rgb(b,head),panel=rgb(b,wall);
   check(dim.every((v,i)=>Math.abs(v-live[i]*[.54,.60,.68][i])<2),'incorrect lid tint or depth');
   check(pose.every((v,i)=>Math.abs(v-person[i]*[.54,.60,.68][i])<2),'wrong frozen pose');
   check(!b.covered(...landmark,0),'memory intercepted tap');
   check(b.covered(...b.project([2.3,-.45,.47]),0),'live target lost');
   const warm=uploads;
   observation[0].data.fill(0);
   check(diff(second,show(b))===0,'mutation changed observation');
   const good=RoomMesh.capture(left,hall);
   const unknown=RoomMesh.capture(left,{...hall,offset:[0,-1]});
   const active=RoomMesh.capture(left,den);
   check(b.remember([...good,...unknown,...active]),'out of slice rows affected valid memory');
   check(!diff(second,show(b)),'unknown or live geometry appeared');
   b.rotate(w/2,0);show(b,2);
   const turned=rgb(b,wall);
   check(panel[1]>turned[1]+15,'remembered wall did not cut');
   b.overview();show(b);b.pan(8,5);b.zoom(1.15);show(b);
   const resident=RoomMesh.stats();
   const returnA=make(copy(left),copy(hall),camera);
   check(!diff(first,show(returnA)),'warm return to first room diverged');
   b.dispose();returnA.dispose();
   const returnB=make(copy(right),copy(den),camera);
   check(returnB.remember(copy(good))&&!diff(second,show(returnB)),'warm replay changed');
   const repeatUploads=uploads-warm;
   check(!repeatUploads&&contexts.size===n,'context churn or repeated upload');
   check(RoomMesh.stats().builds===resident.builds,'repeated live build');
   const changed=copy(good);changed[0].data[3]=.01;
   check(returnB.remember(changed),'rejected new tile');show(returnB);
   check(uploads===warm+1,'changed more than one tile');
   const malformed=copy(good);malformed[0].data[0]=2.2;
   check(!returnB.remember(malformed),'out of cell accepted');
   const fallback=show(returnB);
   check(diff(fallback,second)>1000,'invalid memory stayed visible');
   check(returnB.remember([])&&!diff(fallback,show(returnB)),'stale memory in bare grid');
   // A tall foreground surface can project over a live prop from another cell.
   const front=make(right,{...den,cells:[[2,0]],walls:[]});
   show(front);
   const point=[2.3,-.45,.47],before=rgb(front,point);
   const foreground=RoomMesh.capture(left,{...hall,offset:[2,0]});
   check(front.remember(foreground),'foreground missing');show(front);
   check(!diff(before,rgb(front,point)),'memory covered live geometry');
   front.dispose();
   // Reuse an authorized visible tile while another lies well outside the
   // camera. Floor view must reveal that other tile without a new observation.
   const distant=RoomMesh.capture(left,{...hall,offset:[14,-1]});
   const far=make(right,{...den,cells:[[1,-1],[14,-1]]});
   check(far.remember([...good,...distant]),'distant observation rejected');
   const firstDraw=draws;
   check(!diff(second,show(far)),'offscreen tile changed image');
   const inView=draws-firstDraw;
   const nextDraw=draws,startUploads=uploads;
   check(far.remember(copy([...good,...distant])),'same tiles rejected');
   check(!diff(second,show(far))&&draws-nextDraw===2&&inView===2,'submitted offscreen tile');
   far.overview();
   const wideDraw=draws;show(far);
   check(draws-wideDraw===3&&uploads===startUploads+1,'distant tile missing from Floor view or uploaded early');
   pacing.push({w,visibleBatches:inView,overviewBatches:draws-wideDraw,uploadOnReveal:uploads-startUploads,
     repeatBuilds:0,repeatUploads});
   far.dispose();
   const duplicate=copy(left);duplicate.xyz.push(duplicate.xyz[0]);
   refused=false;try{make(duplicate,hall)}catch{refused=true}check(refused,'duplicate position');
   const count=deleted;
   for(let i=0;i<13;i++){
     const other=make(left,{...hall,offset:[i+5,-1]});show(other);other.dispose();
   }
   check(deleted>count,'unbounded live cache');
   check(returnB.remember(good)&&!diff(second,show(returnB)),'evicted open view diverged');
   gl.getExtension('WEBGL_lose_context').loseContext();
   refused=false;try{show(returnB)}catch{refused=true}check(refused,'lost context drew');
   returnB.dispose();
   const restored=make(right,den,camera);
   check(restored.remember(good)&&!diff(second,show(restored))&&contexts.size===n+1,'context recovery');
   restored.dispose();
   surface.push({w,drift,repeatUploads,contextsDuringReturn:1,recovered:true,evictionRebuilt:true});
   layers.push({w,live,dim,person,pose,panel,turned,mutationDifferences:0,unknownDifferences:0,foregroundDifferences:0});
   controls.push({w,livePickCovered:true,memoryPickCovered:false,disposedDrawRefused:true,lateObservationRefused:true});
 }
 return {surface,layers,controls,pacing,png:sheet.toDataURL().split(',')[1]};
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   const page=await browser.newPage({offline:true});
   await page.addScriptTag({content:['room-mesh','room-orbit'].map(source).join('\n;\n')});
   const {png,...proof}=await page.evaluate(compare);
   if(process.argv[2]==='--reference'){
     const old=fs.readFileSync(path.join(__dirname,'../evidence/production/room-memory/r1/display/frames.png'));
     const changed=await page.evaluate(async images=>{
       const canvas=document.createElement('canvas'),pen=canvas.getContext('2d',{willReadFrequently:true});
       const read=async bytes=>{
         const image=new Image();image.src='data:image/png;base64,'+bytes;await image.decode();
         canvas.width=image.width;canvas.height=image.height;pen.drawImage(image,0,0);
         return pen.getImageData(0,0,image.width,image.height).data;
       };
       const a=await read(images[0]),b=await read(images[1]);
       return a.length===b.length?a.reduce((n,v,i)=>n+(v!==b[i]),0):-1;
     },[old.toString('base64'),png]);
     if(changed)throw Error('Renderer changed '+changed+' reference channels');
     console.log(JSON.stringify({changedChannels:changed,rows:proof.pacing}));
     return;
   }
   console.log(JSON.stringify(proof));
   if(process.argv[2]){
     const dir=process.argv[2];fs.mkdirSync(dir,{recursive:true});
     for(const [key,result] of Object.entries(proof))fs.writeFileSync(path.join(dir,key+'.json'),JSON.stringify(result,null,2)+'\n');
     fs.writeFileSync(path.join(dir,'frames.png'),Buffer.from(png,'base64'));
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
