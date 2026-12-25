'use strict';
// Temporary hookup in the browser's source string only. Public geometry.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,'../game',n+'.js'),'utf8');
const sources=['magic-materials','magic-directed','magic-area','magic-burst','magic-draw','magic-player',
  'magic-map-render','room-hero'].map(read);
const orbit=read('room-orbit')
 .replace('function cleanup(){','let spellPass;function cleanup(){spellPass?.dispose();')
 .replace('pen.clearRect(0,0,w,h);',`spellPass??=MagicMapRender.create(gl);
 window.sample(gl,spellPass,{target,right,up,dir,scale:units});
 pen.clearRect(0,0,w,h);`);
async function render(){
 const check=(ok,text)=>{if(!ok)throw Error(text)};
 const sheet=document.createElement('canvas');sheet.width=390*4;sheet.height=300*6;
 const art=sheet.getContext('2d'),results=[];
 const room={v:1,xyz:[[-3,-3,0],[3,-3,0],[3,3,0],[-3,3,0],
   [-2.5,.8,0],[2.5,.8,0],[2.5,.8,3.1],[-2.5,.8,3.1]],
   rgb:[[120,130,145],[180,120,70]],tri:[[0,1,2,0,-1],[0,2,3,0,-1],[4,5,6,1,0],[4,6,7,1,0]],
   cuts:[[0,1]],lights:[],points:[[0,0,0]]};
 const floor={v:1,key:'a'.repeat(24),offset:[18,-24],walls:[],cells:[]};
 const cue=(kind,phase='hit',count=1,material='force')=>({id:(MagicDraw.kinds.indexOf(kind)+1).toString(16).padStart(16,'0'),
   kind,material,count,phase,from:'actor',to:'target'});
 for(const w of [320,390]){
   const h=300,c=document.createElement('canvas');c.width=w;c.height=h;
   const pen=c.getContext('2d',{willReadFrequently:true});
   const o=RoomOrbit.create(room,w,h,floor),P=(...v)=>o.world(v);
   const proto=WebGLRenderingContext.prototype,upload=proto.bufferData,draw=proto.drawArrays;
   let input=[],ids,trace=[],last,drift=0,draws=0;
   const mean=(a,b)=>a.map((x,i)=>(x+b[i])/2);
   const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
   proto.bufferData=function(k,d,mode){
     if(mode===this.STREAM_DRAW)last=Array.from({length:d.length/5},(_,i)=>Array.from(d.slice(i*5,i*5+3)));
     upload.call(this,k,d,mode);
   };
   proto.drawArrays=function(mode,start,n){
     draw.call(this,mode,start,n);
     if(mode!==this.TRIANGLE_FAN)return;
     const gl=this,program=gl.getParameter(gl.CURRENT_PROGRAM);
     check(gl.isEnabled(gl.DEPTH_TEST)&&!gl.getParameter(gl.DEPTH_WRITEMASK),'depth state');
     const [target,right,up,scale]=['target','right','up','scale'].map(k=>gl.getUniform(program,gl.getUniformLocation(program,k)));
     for(const p of last){
       const dot=b=>b.reduce((v,x,i)=>v+x*(p[i]-target[i]),0);
       drift=Math.max(drift,distance(o.project(p),[w/2*(1+dot(right)*scale[0]),h/2*(1-dot(up)*scale[1])]));
     }
     trace.push(last);draws++;
   };
   window.sample=(gl,pass,camera)=>{
     const state=()=>[gl.getParameter(gl.CURRENT_PROGRAM),gl.getParameter(gl.ARRAY_BUFFER_BINDING),
       gl.getParameter(gl.DEPTH_WRITEMASK),gl.isEnabled(gl.BLEND),gl.getParameter(gl.TEXTURE_BINDING_2D),
       gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),gl.getParameter(gl.ACTIVE_TEXTURE)];
     const before=state();ids=pass.draw(camera,input);
     check(state().every((v,i)=>v===before[i])&&gl.getError()===0,'GL state leak or error');
   };
   const show=(frames,slot,poses=[])=>{
     input=frames;trace=[];const prior=JSON.stringify(input);
     check(o.draw(pen,poses)===!!poses.length,'hero return');
     check(prior===JSON.stringify(input),'mutated input');
     if(slot!==undefined)art.drawImage(c,(slot%4)*390,300*((w===320?0:3)+Math.floor(slot/4)));
     return pen.getImageData(0,0,w,h).data;
   };
   const diff=(a,b,allow=()=>true)=>{
     let n=0;
     for(let i=0;i<a.length;i+=4)if((a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])&&allow(i/4%w+.5,Math.floor(i/4/w)+.5))n++;
     return n;
   };
   const pose=x=>({position:P(x,0,0),yaw:0,phase:0,stride:0,selected:true});
   const ward=x=>({cue:cue('ward','hold'),point:P(x,0,.48),t:.6,age:1});
   const ray={cue:cue('missile'),from:P(-1.5,0,.4),targets:[P(1.5,0,.9)],t:.45};
   const arc={cue:cue('arc','hit',3,'lightning'),from:P(-2,0,.4),targets:[P(0,0,.7),P(1.6,.7,.5),P(1.6,-.7,1.1)]};
   const stop={...ray,cue:cue('beam','block',1,'fire'),targets:[P(.1,0,.4)],t:.76};
   const patch=(x,y,a,b)=>[[x,y,.02],[a,y,.02],[a,b,.02],[x,b,.02]].map(o.world);
   const vines={cue:cue('vines','hold',1,'nature'),pieces:[patch(-2,-1,-.45,1),patch(.45,-1,2,1)]};
   const wall=(x,y,a,b)=>[[x,y,.02],[a,b,.02],[a,b,1.1],[x,y,1.1]].map(o.world);
   const walls={cue:cue('wall','hold',1,'ice'),pieces:[wall(-2,0,-.45,0),wall(.45,0,1.1,0),wall(1.1,0,2,.8)]};
   const burst={cue:cue('burst','hit',1,'fire'),point:P(.2,0,1.1),t:.34};
   function mask(base,img,pieces){
     const polygons=pieces.map(poly=>poly.map(o.project));
     return diff(base,img,(x,y)=>!polygons.some(poly=>{
       const side=poly.map(([a,b],i)=>{
         const [r,s]=poly[(i+1)%poly.length];
         return ((x-a)*(s-b)-(y-b)*(r-a))/Math.hypot(r-a,s-b);
       });
       return side.every(d=>d>=-1)||side.every(d=>d<=1);
     }));
   }
   try{
     o.rotate(-.63*w/(2*Math.PI),0);
     const covered=diff(show([],0),show([ward(0),ray,stop],1));
     check(covered===0,'wall leaked '+covered);
     o.rotate(w/2,0);o.zoom(1.4);o.pan(4,-7);
     const base=show([]),wardOnly=show([ward(0)]);
     check(diff(base,wardOnly)>100,'ward missing');
     show([ward(-.5)],2,[pose(-.5)]);show([ward(.5)],3,[pose(.5)]);
     const center=p=>distance(o.project(mean(trace[0][0],trace[0][2])),o.project(p));
     check(center(ward(.5).point)<1,'moving ward');
     const raised=show([burst],4);check(center(burst.point)<1&&diff(base,raised)>80,'raised impact');
     const missile=[.08,.4,.72].map((t,i)=>{
       const img=show([{...ray,t}],5+i);
       check(trace.length===1&&distance(mean(trace[0][0],trace[0][3]),ray.from)<1e-4&&
         distance(mean(trace[0][1],trace[0][2]),ray.targets[0])<1e-4,'missile endpoints');return img;
     });
     check(diff(missile[0],missile[1])>50&&diff(missile[1],missile[2])>50,'travel '+[diff(missile[0],missile[1]),diff(missile[1],missile[2])]);
     const count=[.2,.45,.68].map(t=>{show([{...arc,t}]);return trace.length});
     check(String(count)==='1,2,3','fork order '+count);
     for(const target of arc.targets)check(trace.some(v=>distance(mean(v[1],v[2]),target)<1e-4),'fork endpoint');
     const block=show([stop],8),edge=o.project(stop.targets[0])[0];
     const beyond=diff(base,block,x=>x<edge-1);
     check(diff(base,block)>40&&!beyond,'beam stop');
     const plant=show([vines],9),spill=mask(base,plant,vines.pieces);
     const ice=show([walls],10),gap=mask(base,ice,walls.pieces);
     check(!spill&&!gap&&diff(base,plant)>150&&diff(base,ice)>150,'surface gap or missing fill');
     const modes={};
     for(const kind of MagicDraw.kinds){
       const f=['field','vines'].includes(kind)?{...vines,cue:cue(kind,'hold')}:
         kind==='wall'?walls:kind==='arc'?{...arc,t:.65}:['missile','beam','ray'].includes(kind)?{...ray,cue:cue(kind)}:
         {...burst,cue:cue(kind)};
       const changed=diff(base,show([f]));
       if(['spray','wave'].includes(kind))check(!ids.length&&!changed,'unsupported sweep');
       else check(ids.length===1&&changed>10,kind+' missing');
       modes[kind]=changed;
     }
     const triplet={...ray,cue:cue('missile','hit',3),targets:Array(3).fill(ray.targets[0])};
     check(diff(show([triplet]),missile[1])>20&&trace.length===1,'repeated missile lanes');
     const still=show([{...burst,reduced:true,t:.02}]);
     check(diff(still,show([{...burst,reduced:true,t:.99}]))===0,'still mode');
     check(diff(base,show([{...arc,targets:arc.targets.slice(0,2)},{...ward(.5),point:[NaN,1,1]},
       {...vines,pieces:[[P(0,0,0),P(1,0,0),P(.1,.1,0),P(0,1,0)]]}]))===0&&!ids.length,'invalid geometry');
     o.rotate(w*.069,31);o.pan(-6,11);o.zoom(.97);
     const moved=show([]),movedPlant=show([vines]);
     check(!mask(moved,movedPlant,vines.pieces),'ground drift');
     show([vines,{...arc,t:.65},ward(-2),burst],11,[pose(-2)]);
     check(ids.length===4&&trace.length===7&&drift<1,'combined scene');
     check(diff(moved,show([]))===0,'terrain changed');
     results.push({width:w,draws,drift,covered,beyond,spill,gap,forkCounts:count,changedPixels:modes});
   }finally{proto.bufferData=upload;proto.drawArrays=draw;o.dispose();o.dispose()}
 }
 return {results,image:sheet.toDataURL().split(',')[1]};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const page=await browser.newPage({offline:true});
   await page.addScriptTag({content:[require('../game/hero-pack.cjs').script(),...sources,orbit].join('\n;\n')});
   const {results,image}=await page.evaluate(render);
   const proof=JSON.stringify({browser:browser.version(),results},null,2);
   console.log(proof);
   if(process.argv.includes('--evidence')){
     const dir=path.join(__dirname,'../evidence/production/spells/overnight/map-preview');
     fs.mkdirSync(dir,{recursive:true});
     fs.writeFileSync(path.join(dir,'proof.json'),proof+'\n');
     fs.writeFileSync(path.join(dir,'sheet.png'),Buffer.from(image,'base64'));
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
