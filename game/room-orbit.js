// Standalone, read-only orthographic room renderer. Coordinates are square units,
// +X right, +Y down the floor, +Z up. The caller owns gestures and game state.
const RoomOrbit=(()=>{
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const sub=(a,b)=>a.map((v,i)=>v-b[i]);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=a=>{const n=Math.hypot(...a);return n>1e-10?a.map(v=>v/n):[0,0,1];};
 const finite=n=>Number.isFinite(n)&&Math.abs(n)<=512;
 const integer=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<max;
 const fail=()=>{throw new TypeError('Invalid room orbit');};
 function array(a,max,min=0){
   if(!Array.isArray(a)||a.length<min||a.length>max)fail();
   for(let i=0;i<a.length;i++)if(!Object.hasOwn(a,i))fail();
 }
 function tuple(a,n,test){
   array(a,n,n);if(!a.every(test))fail();
 }
 function validate(o){
   if(!o||o.v!==1)fail();
   array(o.points,4096);
   for(const p of o.points)tuple(p,3,finite);
   // RoomMesh checks all remaining fields while building or comparing
   // its immutable input record. Anchors are intentionally outside it.
   if(typeof RoomMesh!=='undefined')return;
   array(o.xyz,12000,3);array(o.rgb,256,1);array(o.tri,20000,1);
   array(o.cuts,1024);array(o.lights,32);
   const seen=new Set();
   for(const p of o.xyz){tuple(p,3,finite);const k=p.join(',');if(seen.has(k))fail();seen.add(k);}
   for(const c of o.rgb)tuple(c,3,n=>integer(n,256));
   for(const c of o.cuts){tuple(c,2,finite);if(Math.hypot(...c)<1e-8)fail();}
   for(const l of o.lights){
     array(l,5,5);if(!l.slice(0,3).every(finite)||!Number.isFinite(l[3])||l[3]<=0||l[3]>1024||
       ![0,1].includes(l[4]))fail();
   }
   for(const t of o.tri){
     array(t,5,5);
     if(!t.slice(0,3).every(i=>integer(i,o.xyz.length))||!integer(t[3],o.rgb.length)||
       !(t[4]===-1||integer(t[4],o.cuts.length)))fail();
   }
 }
 const vertex= `
 attribute vec3 aPosition;
 attribute vec3 aColor;
 uniform vec3 uTarget;
 uniform vec3 uRight;
 uniform vec3 uUp;
 uniform vec3 uDir;
 uniform vec3 uScale;
 uniform vec3 uTint;
 uniform vec3 uFollow;
 varying mediump vec3 vColor;
 varying mediump vec4 vRelative;
 varying mediump vec4 vView;
 void main(){
   vec3 p=aPosition-uTarget;
   vec3 eye=vec3(dot(p,uRight),dot(p,uUp),dot(p,uDir));
   gl_Position=vec4(eye.xy*uScale.xy,-eye.z*uScale.z,1.0);
   // uTarget includes the deck translation. This space is shared by
   // live meshes, remembered tiles, bare grids, stairs and the party.
   vView=vec4(eye,p.z);
   vColor=aColor*uTint;
   vec3 q=aPosition-uFollow;
   // Signed distance to the vertical plane through the actor. A tall
   // surface behind the actor must not qualify by height alone.
   float front=dot(q.xy,uDir.xy)/max(.0001,uUp.z);
   vRelative=vec4(dot(q,uRight),dot(q,uUp),front,q.z);
 }`;
 const fragment= `
 precision mediump float;
 varying mediump vec3 vColor;
 varying mediump vec4 vRelative;
 varying mediump vec4 vView;
 uniform vec4 uBody;
 uniform vec4 uFirst;
 uniform vec4 uSecond;
 uniform float uHeight;
 uniform float uStreet;
 // Fixed screen coverage lets overlapping faces share a soft edge without
 // sorting, extra passes, or writing depth where the hero should show.
 float bayer2(vec2 p){
   vec2 b=mod(floor(p),2.);
   return 2.*abs(b.x-b.y)+b.y;
 }
 // Camera-space capsule around a standing figure. Compare against the
 // nearest point along the projected body, including the caps. A roof
 // directly above a head can obscure it even with no horizontal offset.
 float windowAt(vec4 feet){
   vec4 q=vView-feet;
   if(abs(q.x)>=1.04||q.w<=.06||q.z<=0.)return 0.;
   float t=clamp(q.y/uBody.x,0.,1.);
   float front=q.z-t*uBody.y;
   if(front<=0.)return 0.;
   float r=length(vec2(q.x,q.y-t*uBody.x));
   return (1.-smoothstep(.5,1.04,r))*smoothstep(0.,.13,front)*smoothstep(.06,.19,q.w);
 }
 void main(){
   if(uBody.z>0.){
     float cut=windowAt(uFirst);
     if(uBody.z>1.)cut=max(cut,windowAt(uSecond));
     if(cut>0.){
       // Same sample mask at every depth. Stacked floors cannot fill
       // each other's holes. With no MSAA the shared screen threshold
       // still produces a feather without a second scene pass.
       float d=(4.*bayer2(gl_FragCoord.xy)+bayer2(gl_FragCoord.xy*.5)+.5)/16.;
       float coverage=floor((1.-cut)*uBody.w+d)/uBody.w;
       if(coverage<=0.)discard;
       vec3 mist=mix(vColor,vec3(.53,.65,.72),cut*(1.-cut));
       gl_FragColor=vec4(mist,coverage);
       return;
     }
   }
   // Only a streamed outdoor shell in front of the tracked party gets
   // this broader opening. Keep the pavement and the door sill in view.
   if(uStreet>0. && vRelative.z>0. && vRelative.w>.07){
     vec2 center=vec2(0.,clamp(vRelative.y,-.75,uHeight+.25));
     float distanceToEdge=length(vRelative.xy-center);
     float fade=1.-smoothstep(2.35,2.7,distanceToEdge);
     if(16.*fade>4.*bayer2(gl_FragCoord.xy)+bayer2(gl_FragCoord.xy*.5)+.5)discard;
   }
   if(uHeight>0. && vRelative.z>0. && vRelative.w>.16 && abs(vRelative.x)<.85){
     float y=clamp(vRelative.y,0.,uHeight);
     float radius=length(vRelative.xy-vec2(0.,y));
     float fade=(1.-smoothstep(.46,.85,radius))*smoothstep(0.,.14,vRelative.z)
                *smoothstep(.16,.24,vRelative.w);
     if(16.*fade>4.*bayer2(gl_FragCoord.xy)+bayer2(gl_FragCoord.xy*.5)+.5)discard;
   }
   gl_FragColor=vec4(vColor,1.0);
 }
 `;
 function canvas(w,h){
   const c=typeof document!=='undefined'?document.createElement('canvas'):
     typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(w,h):null;
   if(!c)throw Error('WebGL unavailable');
   c.width=w;c.height=h;return c;
 }
 // Only the reader's remembered cells can receive a frozen tile. Keep the
 // original bare grid for older observations with no witnessed geometry.
 function architecture(f,distant=false){
   if(f.v!==1||typeof f.key!=='string'||!/^[a-f0-9]{24}$/.test(f.key))fail();
   const grid=n=>Number.isInteger(n)&&finite(n);
   tuple(f.offset,2,grid);array(f.cells,4096);array(f.walls,8192);
   const allowed=new Set();
   for(const cell of f.cells){
     tuple(cell,2,grid);
     if(allowed.has(cell.join()))fail();
     allowed.add(cell.join());
   }
   for(const edge of f.walls){
     array(edge,2,2);for(const p of edge)tuple(p,2,grid);
     const [[x,y],[a,b]]=edge;
     if(Math.abs(a-x)+Math.abs(b-y)!==1)fail();
   }
   function gridMesh(occupied){
     const data=[];
     function quad(a,b,c,d,rgb){
       for(const p of [a,b,c,a,c,d])data.push(...p,...rgb);
     }
     for(const [x,y] of f.cells){
       if(occupied.has(x+','+y))continue;
       const z=-.032;
       if(distant){
         // Older saves may have a witnessed plan but no local snapshot.
         // Give the cutaway a solid edge without inventing furnishings.
         quad([x,y,z],[x+1,y,z],[x+1,y+1,z],[x,y+1,z],[.23,.31,.35]);
         continue;
       }
       quad([x,y,z],[x+1,y,z],[x+1,y+1,z],[x,y+1,z],[.125,.194,.227]);
       const l=x+.016,r=x+.984,t=y+.016,b=y+.984;
       quad([l,t,z+.008],[r,t,z+.008],[r,b,z+.008],[l,b,z+.008],
         (x+y)&1?[.215,.294,.315]:[.205,.278,.302]);
     }
     for(const [[x,y],[a,b]] of f.walls){
       // A detailed tile owns its boundary, including a cut-away wall.
       const i=Math.min(x,a),j=Math.min(y,b);
       if(occupied.has(i+','+j)||occupied.has((x===a?i-1:i)+','+(y===b?j-1:j)))continue;
       const dx=(b-y)*.045,dy=(x-a)*.045,h=distant ? .6 : .26;
       quad([x,y,distant?-.14:-.03],[a,b,distant?-.14:-.03],[a,b,h],[x,y,h],[.13,.205,.245]);
       quad([x-dx,y-dy,h],[a-dx,b-dy,h],[a+dx,b+dy,h],[x+dx,y+dy,h],[.48,.55,.54]);
     }
     return {key:f.key+':'+f.offset.join(',')+':'+occupied.size,data:new Float32Array(data)};
   }
   return {allowed,gridMesh};
 }
 const normalGap=1.55,separation=2.6;
 const deck=([x,y,z],lens)=>[x,y,z*(lens.expanded?separation:normalGap)];
 function crossings(f,levels,spread){
   const data=[],heights=new Set([0,...levels.map(l=>l.offset[2])]);
   function face(a,b,c,d,color){
     for(const p of [a,b,c,a,c,d])data.push(...p,...color);
   }
   function plank(x,y,z,angle,length,width,height,top,side){
     const a=Math.cos(angle),b=Math.sin(angle);
     const ring=h=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>
       [x+(i*length*a-j*width*b)/2,y+(i*length*b+j*width*a)/2,h]);
     const hi=ring(z),lo=ring(z-height);
     face(...hi,top);
     face(...lo,side);
     for(let i=0;i<4;i++){
       const j=(i+1)%4;
       face(lo[i],lo[j],hi[j],hi[i],i===3?side.map(n=>n*1.4):side);
     }
   }
   const wood=[.62,.39,.19],shadow=[.28,.16,.085],brass=[.89,.65,.31];
   array(f.joins,12);
   for(const {from,to,kind} of f.joins){
     tuple(from,3,finite);tuple(to,3,finite);
     const [x,y,z]=from,[dx,dy,dz]=sub(to,from);
     if(!heights.has(z)||!heights.has(to[2])||dz<=0||!['hatch','stairs'].includes(kind))fail();
     const {shape,points}=(typeof RoomTravel==='undefined'?require('./room-travel.js'):RoomTravel).traverse(from,to,kind);
     const rise=dz*spread,count=Math.ceil(dz/.24),step=rise/count;
     if(shape==='hatch'){
       for(const i of [-1,1])plank(x+i*.27,y,to[2]*spread,0,.07,.09,rise,brass,wood);
       for(let i=1;i<=count;i++)plank(x,y,z*spread+i*step,0,.54,.09,.06,brass,wood);
     }else if(shape==='spiral'){
       const turns=Math.max(1,Math.round(count/14));
       for(let i=1;i<=count;i++){
         const [a,b,h]=points[i];
         plank(a,b,h*spread,i/count*turns*2*Math.PI,.53,.22,step,wood,shadow);
       }
     }else{
       if(shape==='switchback')for(const i of [2,5]){
         const [a,b,h]=points[i];
         plank(a,b,h*spread,Math.atan2(dy,dx),.88,.88,.18,[.57,.3,.2],shadow);
       }
       for(let i=1;i<points.length;i++){
         const a=points[i-1],[u,v,r]=sub(points[i],a);
         if(r)flight(a[0],a[1],a[2]*spread,u,v,r*spread);
       }
     }
   }
   function flight(x,y,z,dx,dy,rise){
     const run=Math.hypot(dx,dy),angle=Math.atan2(dy,dx),count=Math.ceil(rise/.31);
     const step=rise/count,tread=[.63,.31,.21],stone=[.33,.14,.11];
     for(let i=1;i<=count;i++){
       const t=(i-.5)/count,h=z+step*i-.025;
       plank(x+t*dx,y+t*dy,h,angle,run/count+.012,.86,step+.06,tread,stone);
       plank(x+(i-1)*dx/count,y+(i-1)*dy/count,h+.012,angle,.04,.88,.041,brass,wood);
       if(i<count&&i%2)for(const sign of [-1,1]){
         const a=x+t*dx-sign*.39*dy/run,b=y+t*dy+sign*.39*dx/run;
         plank(a,b,h+.3,angle,.045,.045,.3,brass,wood);
       }
     }
     for(const sign of [-1,1]){
       const a=x-sign*.39*dy/run,b=y+sign*.39*dx/run;
       const rail=(i,j,k)=>[a+i*dx-j*dy/run,b+i*dy+j*dx/run,z+step/2+.26+i*rise+k];
       face(rail(0,-.035,0),rail(1,-.035,0),rail(1,.035,0),rail(0,.035,0),brass);
       for(const j of [-.035,.035])face(rail(0,j,0),rail(1,j,0),rail(1,j,-.07),rail(0,j,-.07),wood);
     }
   }
   return {key:f.key+':links:'+spread,data:new Float32Array(data)};
 }
 function otherFloors(f){
   if(!f?.levels?.length)return [];
   array(f.levels,5);
   const ids=new Set([f.key]),heights=new Set([0]);
   let count=0;
   return f.levels.map(l=>{
     tuple(l.offset,3,finite);
     const [x,y,z]=l.offset;
     if(ids.has(l.key)||heights.has(z)||Math.abs(z)>16||!Number.isInteger(z*2))fail();
     ids.add(l.key);heights.add(z);
     const chart=architecture({...l,offset:[x,y]},true);
     if((count+=l.cells.length)>4096)fail();
     return {...chart,key:l.key,offset:[x,y,z],cells:l.cells,tiles:[],visible:[]};
   });
 }
 const MiB=1024*1024;
 // Each draw resolves its own leases. A concurrent preview or an eviction
 // cannot leave another view pointing at a deleted or repurposed buffer.
 function buffers(gl,limit,max){
   const cache=new Map();
   let bytes=0;
   function remove(key){
     const entry=cache.get(key);gl.deleteBuffer(entry.buffer);
     bytes-=entry.data.byteLength;cache.delete(key);
   }
   function same(a,b){
     if(a.length!==b.length)return false;
     for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
     return true;
   }
   function bind(mesh){
     const {key,data}=mesh;
     let entry=cache.get(key);
     if(entry&&entry.data!==data&&!same(entry.data,data)){remove(key);entry=null}
     if(entry){
       cache.delete(key);
       entry.data=data;
       gl.bindBuffer(gl.ARRAY_BUFFER,entry.buffer);
     }else{
       if(data.byteLength>limit)fail();
       while(cache.size>=max||bytes+data.byteLength>limit)remove(cache.keys().next().value);
       const buffer=gl.createBuffer();if(!buffer)throw Error('Buffer allocation failed');
       gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
       gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
       entry={data,buffer};bytes+=data.byteLength;
     }
     cache.set(key,entry);
   }
   // Always compare with the stored copy. An observer's current footprint
   // is authorized by the caller before a cached tile can be considered.
   bind.match=(key,data)=>{
     const entry=cache.get(key);
     return entry&&same(entry.data,data)?entry.data:null;
   };
   bind.release=mesh=>{if(cache.get(mesh.key)?.data===mesh.data)remove(mesh.key)};
   return bind;
 }
 // A single private surface is blitted synchronously. No DOM, observer,
 // camera, pose or active selection is attached to a retained GL context.
 let shared=null;
 function surface(w,h){
   if(shared&&!shared.gl.isContextLost())return shared;
   shared=null;
   const c=canvas(w,h),gl=c.getContext('webgl',{alpha:false,antialias:true,depth:true,preserveDrawingBuffer:true})||
     c.getContext('experimental-webgl',{alpha:false,antialias:true,depth:true,preserveDrawingBuffer:true});
   if(!gl)throw Error('WebGL unavailable');
   let program=null;
   const shaders=[];
   function shader(type,source){
     const s=gl.createShader(type);if(!s)throw Error('Shader allocation failed');
     shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);
     if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('Shader compilation failed');
     return s;
   }
   try{
     const vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment);
     program=gl.createProgram();if(!program)throw Error('Program allocation failed');
     gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
     if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Program linking failed');
     const pos=gl.getAttribLocation(program,'aPosition'),col=gl.getAttribLocation(program,'aColor');
     const u=Object.fromEntries(['uTarget','uRight','uUp','uDir','uScale','uTint','uFollow','uHeight','uStreet','uBody','uFirst','uSecond']
       .map(k=>[k,gl.getUniformLocation(program,k)]));
     if(pos<0||col<0||Object.values(u).some(v=>v===null))throw Error('Shader inputs unavailable');
     const samples=Math.max(1,gl.getParameter(gl.SAMPLES)||1);
     return shared={gl,c,program,pos,col,u,samples,hero:null,live:buffers(gl,8*MiB,12),chunks:buffers(gl,16*MiB,1024),
       tiles:buffers(gl,16*MiB,4096),grid:buffers(gl,4*MiB,12)};
   }catch(e){if(program)gl.deleteProgram(program);throw e}
   finally{for(const s of shaders)gl.deleteShader(s)}
 }
 // Compatibility for pages containing just the standalone orbit script.
 function standalone(o,world){
   const xyz=o.xyz.map(world),cuts=o.cuts.map(p=>unit([p[0],p[1],0]));
   const lights=o.lights.map(l=>[...world(l),l[3],l[4]]),sun=unit([-.36,-.48,.8]);
   const data=new Float32Array(o.tri.length*18);
   const groups=o.tri.map((t,i)=>{
     const p=t.slice(0,3).map(j=>xyz[j]),n=unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));
     const base=o.rgb[t[3]],normal=cuts[t[4]];
     for(const [j,v] of p.entries()){
       let rgb=base.map((b,k)=>b/255*(.45+.40*Math.abs(dot(n,sun)))*(k===2?1.04:1));
       for(const [x,y,z,r,warm] of lights){
         const delta=sub([x,y,z],v),d=Math.hypot(...delta);
         if(d>=r)continue;
         const strength=(1-d/r)**2*(.25+.75*Math.abs(dot(n,unit(delta))))*.9;
         const tint=warm?[1,.66,.31]:[.52,.72,1];
         rgb=rgb.map((a,k)=>a+base[k]/255*tint[k]*strength);
       }
       data.set([...v,...rgb.map(n=>clamp(n,0,1))],i*18+j*6);
     }
     return {first:i*3,count:3,normal,plane:normal?dot(p[0],normal):0};
   });
   return {xyz,data,groups,key:null};
 }
 const tileBounds=new WeakMap(),liveBounds=new WeakMap();
 function tile(cache,key,{x,y,data,cuts}){
   if(!(data instanceof Float32Array)||!data.length||data.length%18)fail();
   let stored=cache.match(key,data);
   if(!stored){
     let min=Infinity,max=-Infinity;
     for(let i=0;i<data.length;i+=6){
       if(!(data[i]>=x&&data[i]<=x+1&&data[i+1]>=y&&data[i+1]<=y+1&&finite(data[i+2])))fail();
       min=Math.min(min,data[i+2]);max=Math.max(max,data[i+2]);
       for(let j=i+3;j<i+6;j++)if(!(data[j]>=0&&data[j]<=1))fail();
     }
     stored=data.slice();
     tileBounds.set(stored,{z:(min+max)/2,half:(max-min)/2});
   }
   const groups=[];
   if(cuts){
     if(!(cuts instanceof Float32Array)||cuts.length%5)fail();
     let end=0;
     for(let i=0;i<cuts.length;i+=5){
       const first=cuts[i],count=cuts[i+1],normal=[cuts[i+2],cuts[i+3],0],plane=cuts[i+4];
       if(!(Number.isInteger(first)&&Number.isInteger(count)&&first>=end&&first%3===0&&
         count>0&&count%3===0&&first+count<=data.length/6&&Number.isFinite(plane)&&
         Math.abs(Math.hypot(...normal)-1)<.001))fail();
       groups.push({first,count,normal,plane});end=first+count;
     }
   }
   return {key,data:stored,groups,x:x+.5,y:y+.5,...tileBounds.get(stored)};
 }
 // Only cut ranges need testing. Adjacent visible faces share a draw,
 // including ordinary triangles between sparse remembered cut ranges.
 function visible(mesh,cam){
   // From directly above no wall faces the viewer. Panning across a
   // boundary must not make the cap or its mounted art blink in and out.
   if(!cam)return [[0,mesh.data.length/6]];
   let start=0;
   const ranges=[];
   for(const {first,count,normal,plane} of mesh.groups){
     if(!normal||dot(cam,normal)>=plane-1e-7)continue;
     if(first>start)ranges.push([start,first-start]);
     start=first+count;
   }
   if(start<mesh.data.length/6)ranges.push([start,mesh.data.length/6-start]);
   return ranges;
 }
 // Intersect the actor-to-eye ray with a building's measured wings,
 // never a triangle scan or an invented interior. Ordinary room inputs
 // have no streetShell and always retain the original cutaway settings.
 function streetOccludes(wings,feet,dir,dx,dy){
   if(!Array.isArray(feet)||feet.length!==3||!feet.every(Number.isFinite))return false;
   return wings.some(({x,y,w,h,top})=>{
     let near=0,far=top/dir[2];
     for(const [origin,axis,size] of [[feet[0]-dx-x,dir[0],w],[feet[1]-dy-y,dir[1],h]]){
       if(Math.abs(axis)<1e-6){if(origin<-.27||origin>size+.27)return false;continue}
       const a=(-.27-origin)/axis,b=(size+.27-origin)/axis;
       near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
     }
     return near<far;
   });
 }
 function checkSize(w,h){
   if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>4096||h>4096||w*h>8388608)fail();
 }
 // Only plain static terrain from the reader is eligible for transfer.
 // Every door, model and ground sample must match. Never transfer the
 // observer's anchors, live triangles, remembered tiles or hit regions.
 const terrainOwners=new WeakMap();
 function sameWire(a,b){
   if(a===b)return true;
   if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
   if(Array.isArray(a)) {
     if(!Array.isArray(b)||a.length!==b.length)return false;
     for(let i=0;i<a.length;i++)if(!sameWire(a[i],b[i]))return false;
     return true;
   }
   if(Object.getPrototypeOf(a)!==Object.prototype||Object.getPrototypeOf(b)!==Object.prototype)return false;
   const keys=Object.keys(a);
   return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameWire(a[k],b[k]));
 }
 function terrainChunks(terrain){
     const {area,doors,assets}=terrain;
     const chunks=WorldGeometry.chunks({...area,dynamicDoors:new Set(doors)},null,assets);
     // Only streamed props, never architecture, may be cut away around
     // a second visible figure. Keep live marker meshes out of this pass.
     for(const chunk of chunks){
       if(!chunk.kind||chunk.kind==='building')continue;
       const build=chunk.build,[x,y]=chunk.min,[a,b]=chunk.max;
       chunk.build=level=>{
         const prop=build(level);
         if(prop.xyz.length)prop.occluder=[{x:x+.4,y:y+.4,w:a-x-.8,h:b-y-.8,
           top:prop.xyz.reduce((z,p)=>Math.max(z,p[2]),0)}];
         return prop;
       };
     }
     return chunks;
 }
 // Keep each compact triangle block in draw order, including cut faces.
 // A ray outside its projected box cannot hit any of its triangles.
 const pickBoxes=new WeakMap();
 function indexMesh(mesh,input){
   const {xyz}=mesh,boxes=[];
   for(let first=0;first<input.tri.length;first+=32){
     let l=Infinity,t=l,z=l,r=-l,b=r,h=r;
     for(let i=first;i<Math.min(first+32,input.tri.length);i++)for(let j=0;j<3;j++){
       const [x,y,v]=xyz[input.tri[i][j]];
       l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);z=Math.min(z,v);h=Math.max(h,v);
     }
     boxes.push([(l+r)/2,(t+b)/2,(z+h)/2,(r-l)/2,(b-t)/2,(h-z)/2]);
   }
   pickBoxes.set(xyz,boxes);
   return mesh;
 }
 function terrainStream(chunks,dx,dy,release){
   const placement={offset:[dx,dy]};
   return RoomDistance.stream(chunks,[dx,dy,0],input=>{
     validate(input);
     return indexMesh(typeof RoomMesh==='undefined'?standalone(input,([x,y,z])=>[x+dx,y+dy,z]):RoomMesh.transient(input,placement),input);
   },release);
 }
 function create(o,w,h,floor=null,prior=null,immersive=false,overhead=prior?.topDown===true,previous=null){
   validate(o);
   let chart=null;
   if(floor)try{chart=architecture(floor)}catch{floor=null}
   const [dx,dy]=floor?.offset??[0,0];
   const world=([x,y,z])=>[x+dx,y+dy,z];
   checkSize(w,h);
   const surfaceGL=surface(w,h),{gl,c,program,pos,col,u}=surfaceGL;
   const old=terrainOwners.get(previous);
   const reuse=old&&old.surfaceGL===surfaceGL&&old.dx===dx&&old.dy===dy&&sameWire(old.terrain,o.terrain);
   if(o.terrain)globalThis.WalkDebug?.trace?.terrain(reuse);
   if(o.terrain)o={...o,chunks:reuse?old.chunks:terrainChunks(o.terrain)};
   let dead=false,disabled=false,magicPass=null,magicOff=false;
   const prepare=input=>typeof RoomMesh!=='undefined'?RoomMesh.prepare(input,floor):standalone(input,world);
   const stream=reuse?old.stream:o.chunks?.length?terrainStream(o.chunks,dx,dy,surfaceGL.chunks.release):null;
   let sections=[],revision=0;
   const live=stream&&!o.tri.length?{xyz:[],groups:[],data:new Float32Array(0)}:prepare(o);
   if(stream&&o.tri.length&&!pickBoxes.has(live.xyz))indexMesh(live,o);
   const {xyz}=live,points=o.points.map(world);
   let tiles=[],onScreen=[],grid=null;

   let levels=[],links=null,expandedLinks=null,expanded=false;
   try{levels=otherFloors(floor)}catch{}
   if(levels.length)try{links=crossings(floor,levels,normalGap)}catch{}
   function remember(rows){
     if(dead||!chart)return false;
     tiles=[];onScreen=[];grid=null;dirty=true;
     const occupied=new Set();
     const layers=new Map(levels.map(l=>[l.key,{...l,tiles:[],occupied:new Set()}]));
     let size=0;
     try{
       array(rows,4096);
       for(const row of rows){
         const {x,y}=row;
         if(!Number.isInteger(x)||!Number.isInteger(y))fail();
         const key=x+','+y;
         const layer=row.floor===undefined?null:layers.get(row.floor);
         if(row.floor!==undefined&&!layer)continue;
         if(!(layer??chart).allowed.has(key))continue;
         const taken=layer?.occupied??occupied;
         if(taken.has(key))fail();
         size+=row.data.byteLength+(row.cuts?.byteLength??0);
         if(size>16*MiB)fail();
         taken.add(key);
         (layer?.tiles??tiles).push(tile(surfaceGL.tiles,(layer??floor).key+':'+key,row));
       }
     }catch{tiles=[];return false}
     for(const l of levels){
       const selected=layers.get(l.key);
       l.tiles=selected.tiles;
       l.grid=l.gridMesh(selected.occupied);
     }
     grid=chart.gridMesh(occupied);
     return true;
   }
   let bounds=liveBounds.get(live);
   if(!bounds){
     // Indexed display inputs require unique vertices. A capture-only
     // mesh can have independent triangles sharing a cell boundary.
     if(typeof RoomMesh!=='undefined'){
       const seen=new Set();
       for(const p of o.xyz){const id=p.join(',');if(seen.has(id))fail();seen.add(id)}
     }
     const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
     for(const p of xyz)for(let i=0;i<3;i++){min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i]);}
     liveBounds.set(live,bounds={min,max});
   }
   const lo=bounds.min.slice(),hi=bounds.max.slice();
   if(stream)for(const chunk of o.chunks)for(const corner of [chunk.min,chunk.max]){
     const pos=world(corner);
     for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],pos[i]);hi[i]=Math.max(hi[i],pos[i])}
   }
   for(const p of points)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i]);}
   // A single revealed tile may have no wall or portal above the feet.
   // Fit the tallest costume through its gait (2.24 + .034) * .83 / 1.18.
   // Tile anchors share a walking plane below the optional portal markers.
   if(!floor&&points.length)hi[2]=Math.max(hi[2],Math.min(...points.map(p=>p[2]))+1.6);
   const center=lo.map((v,i)=>(v+hi[i])/2),current=[lo.slice(),hi.slice()];
   for(const p of floor?.cells??[])for(let i=0;i<2;i++){
     lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i]+1);
   }
   // The current floor still owns the initial zoom and the Floor command.
   // Only an explicit All floors view fits the vertically separated stack.
   const lower=lo.slice(),upper=hi.slice();
   for(const {cells,offset:[x,y,z]} of levels){
     lower[2]=Math.min(lower[2],z*separation);
     upper[2]=Math.max(upper[2],z*separation+1.6);
     for(const [a,b] of cells){
       lower[0]=Math.min(lower[0],x+a);upper[0]=Math.max(upper[0],x+a+1);
       lower[1]=Math.min(lower[1],y+b);upper[1]=Math.max(upper[1],y+b+1);
     }
   }
   const span=hi.map((v,i)=>v-lo[i]);
   const radius=Math.max(1,Math.hypot(...span)/2),distance=radius*4+10;
   // Start from the street side of a nearby facade. Retain the saved
   // orientation through all later actions and camera handoffs.
   function openingAngle(){
     if(o.terrain?.area?.outdoor&&o.focus){
       const distance=({front:[x,y]})=>Math.hypot(x-o.focus[0],y-o.focus[1]);
       const nearest=o.terrain.area.objects.filter(a=>a.front).sort((a,b)=>distance(a)-distance(b))[0];
       if(nearest&&distance(nearest)<=2){
         const [,,u,v]=nearest.front;
         return Math.atan2(-u,v)-.43;
       }
     }
     // A fresh view near a boundary should look into the visible floor.
     // A restored lens and the outdoor facade orientation take precedence.
     if(!prior&&!stream&&floor&&o.focus&&!overhead){
       const [x,y]=world(o.focus),u=center[0]-x,v=center[1]-y;
       if(Math.hypot(u,v)>3)return Math.atan2(u,-v);
     }
     return -.725;
   }
   const initialYaw=immersive?openingAngle():.63,initialTilt=immersive ? .922 : .70,minTilt=25*Math.PI/180,maxTilt=78*Math.PI/180;
   let yaw,tilt,target=center.slice(),zoomLevel=1,right,up,dir,scale,dirty=true;
   function orient(){
     yaw=overhead?0:initialYaw;tilt=overhead?Math.PI/2:initialTilt;
   }
   function basis(){
     if(overhead){
       right=[1,0,0];up=[0,-1,0];dir=[0,0,1];
     }else{
       const a=Math.cos(yaw),b=Math.sin(yaw),s=Math.sin(tilt),t=Math.cos(tilt);
       right=[a,b,0];up=[b*s,-a*s,t];dir=[-b*t,a*t,s];
     }
     dirty=true;scale=baseScale*zoomLevel;
   }
   // Fit the full bounding box at the initial orientation. Zoom and rotation
   // keep this reference scale stable, so dragging never changes magnification.
   function fit([min,max],pitch=initialTilt){
     if(overhead)return Math.min(w*.84/Math.max(1,max[0]-min[0]),h*.84/Math.max(1,max[1]-min[1]));
     const a=Math.cos(initialYaw),b=Math.sin(initialYaw),s=Math.sin(pitch),t=Math.cos(pitch);
     const ext=axis=>Math.max(1,axis.reduce((sum,x,i)=>sum+Math.abs(x)*(max[i]-min[i]),0));
     return Math.min(w*.84/ext([a,b,0]),h*.84/ext([b*s,-a*s,t]));
   }
   // The portrait HUD has room above and below the party. Give that space
   // to scenery and leave the zoomed-out composition to Floor.
   const roomScale=()=>floor&&immersive?Math.min(w/4.8,h/4.8,fit(current)*1.44):
     floor?Math.min(w/8,fit(current)):fit(current);
   // Large streamed areas retain a phone-scale view around the party.
   // The explicit overview still fits the complete authorized surface.
   let baseScale=immersive&&stream?Math.min(w/7,h/7):roomScale(),wide=fit([lo,hi]);
   if(immersive&&stream&&!prior&&o.focus){
     tuple(o.focus,3,finite);
     target=world(o.focus);
   }
   function restore(lens){
     orient();
     expanded=false;
     if(lens&&lens.key===floor?.key&&lens.width===w&&!!lens.topDown===overhead&&
       Array.isArray(lens.target)&&lens.target.length===3&&lens.target.every(finite)&&
       (overhead||Number.isFinite(lens.yaw)&&lens.tilt>=minTilt&&lens.tilt<=maxTilt)&&
       lens.scale>0&&lens.scale<=w*6){
       if(!overhead){yaw=lens.yaw;tilt=lens.tilt}
       expanded=!!levels.length&&!overhead&&lens.expanded===true;
       target=lens.target.slice();zoomLevel=lens.scale/baseScale;
     }
     basis();
   }
   restore(floor?prior:null);
   function camera(){return {key:floor?.key,width:w,scale,yaw,tilt,target:target.slice(),...(overhead?{topDown:true}:{}),
     ...(expanded?{expanded:true}:{})}}
   function setTopDown(value,lens){
     alive();
     if(overhead===!!value)return;
     if(expanded&&!lens){target=center.slice();zoomLevel=1}
     overhead=!!value;baseScale=roomScale();wide=fit([lo,hi]);
     // First switch keeps the current center and square size. Later
     // switches can restore a separate view of this floor in either mode.
     if(!expanded||lens)zoomLevel=scale/baseScale;
     restore(lens);
   }
   function resize(width,height){
     alive();checkSize(width,height);
     if(width===w&&height===h)return;
     // Keep the focal point and lens. Only the fit and pan basis depend
     // on the viewport. Neither the mesh nor the remembered cells change.
     w=width;h=height;baseScale=roomScale();wide=fit([lo,hi]);basis();
   }
   function overview(all=false){
     alive();orient();
     expanded=all===true&&!overhead&&levels.length>0;
     if(!expanded){
       zoomLevel=wide/baseScale;target=lo.map((x,i)=>(x+hi[i])/2);basis();return;
     }
     // Face the foot of a flight. Frame the projected silhouettes instead
     // of the unoccupied corners of a large rectangular bounding box.
     const flight=links&&floor.joins.find(e=>e.kind==='stairs'&&(!e.from[2]||!e.to[2]));
     yaw=flight?Math.atan2(flight.to[1]-flight.from[1],flight.to[0]-flight.from[0])+.54:.54;
     tilt=minTilt;basis();
     let left=Infinity,rightmost=-Infinity,bottom=Infinity,top=-Infinity;
     function include(p){
       const x=dot(right,p),y=dot(up,p);
       left=Math.min(left,x);rightmost=Math.max(rightmost,x);
       bottom=Math.min(bottom,y);top=Math.max(top,y);
     }
     for(const p of xyz)include(p);
     for(const {cells,offset:[x,y,z]} of [{cells:floor.cells,offset:[0,0,0]},...levels]){
       for(const [a,b] of cells)for(const i of [0,1])for(const j of [0,1]){
         include([x+a+i,y+b+j,z*separation]);
         include([x+a+i,y+b+j,z*separation+1.6]);
       }
     }
     zoomLevel=Math.min(.83*w/(rightmost-left),.64*h/(top-bottom))/baseScale;
     const mid=lower.map((v,i)=>(v+upper[i])/2);
     const along=(left+rightmost)/2-dot(right,mid)+.035*w/(zoomLevel*baseScale);
     const high=(bottom+top)/2-dot(up,mid)-.035*h/(zoomLevel*baseScale);
     target=mid.map((v,i)=>v+along*right[i]+high*up[i]);basis();
   }
   function project(p){
     tuple(p,3,finite);
     const d=sub(p,target);return [w/2+dot(d,right)*scale,h/2-dot(d,up)*scale];
   }
   // The camera always looks down. Along one orthographic ray, larger
   // world Z is closer. Equal depth draws the later face (gl.LEQUAL).
   // Only the live mesh can be picked, never the dimmed pass below it.
   function surfaceAt(x,y){
     if(dead||!(x>=0&&y>=0&&x<w&&y<h))return null;
     updateRanges();
     let index=-1,z=-Infinity,touched=false;
     function pick(xyz,tri,ranges,base){
     const boxes=pickBoxes.get(xyz),projected=[];
     let last=-1;
     const vertex=i=>projected[i]??=project(xyz[i]);
     for(const [first,count] of ranges)for(let i=first/3;i<(first+count)/3;i++){
       if(boxes&&last!==(i>>5)){
         last=i>>5;
         const [a,b,c,l,m,n]=boxes[last],dx=a-target[0],dy=b-target[1],dz=c-target[2];
         if(Math.abs(dx*right[0]+dy*right[1]-(x-w/2)/scale)>l*Math.abs(right[0])+m*Math.abs(right[1])+1e-7||
            Math.abs(dx*up[0]+dy*up[1]+dz*up[2]+(y-h/2)/scale)>l*Math.abs(up[0])+m*Math.abs(up[1])+n*Math.abs(up[2])+1e-7){
           i=(last+1)*32-1;last=-1;continue;
         }
       }
       const [a,b,c]=tri[i];
       if(Math.max(xyz[a][2],xyz[b][2],xyz[c][2])<z-1e-8)continue;
       const [u,v]=vertex(a),[r,s]=vertex(b),[m,n]=vertex(c);
       if(x<Math.min(u,r,m)||x>Math.max(u,r,m)||y<Math.min(v,s,n)||y>Math.max(v,s,n))continue;
       const det=(r-u)*(n-v)-(m-u)*(s-v);
       if(Math.abs(det)<1e-8)continue;
       const t=((x-u)*(n-v)-(m-u)*(y-v))/det,k=((r-u)*(y-v)-(x-u)*(s-v))/det;
       if(t< -1e-8||k< -1e-8||t+k>1+1e-8)continue;
       const height=xyz[a][2]*(1-t-k)+xyz[b][2]*t+xyz[c][2]*k;
       if(height>=z-1e-8){z=height;index=base?i:-1;touched=true}
     }
     }
     for(const row of sections)pick(row.mesh.xyz,row.input.tri,row.ranges,false);
     pick(xyz,o.tri,ranges,true);
     return touched?{index,z}:null;
   }
   // Carpet and shallow trim remain walkable. Reuse an object hit when
   // both decisions are needed for the same tap.
   function covered(x,y,z,hit=surfaceAt(x,y)){return !!hit&&hit.z>z+.16}
   function floorAt(x,y){
     const rx=(x-w/2)/scale,ry=-(y-h/2)/scale;
     const det=right[0]*up[1]-right[1]*up[0];
     return [target[0]+(rx*up[1]-right[1]*ry)/det,
       target[1]+(right[0]*ry-rx*up[0])/det,target[2]];
   }
 // A fixed orthographic ray intersects each height exactly once. Bound
 // the whole CSS snap box at both extreme heights before projecting cells.
 function tapBounds(x,y,sx,sy,low,high){
   const a=floorAt(x,y),k=dir[2];
   const r=20/(scale*Math.min(sx,sy)*k)*Math.SQRT2+.500001;
   const p=(low-a[2])/k,q=(high-a[2])/k;
   return [a[0]+Math.min(dir[0]*p,dir[0]*q)-r,a[1]+Math.min(dir[1]*p,dir[1]*q)-r,
     a[0]+Math.max(dir[0]*p,dir[0]*q)+r,a[1]+Math.max(dir[1]*p,dir[1]*q)+r];
 }
   function boundTarget(boundHeight=true){
     // A gesture moves in the current focal plane. Preserve its height
     // when panning away from a walker over flat floor geometry.
     const [min,max]=!overhead&&levels.length?[lower,upper]:[lo,hi];
     target=target.map((v,i)=>i===2?(boundHeight?clamp(v,lo[i],hi[i]):v):
       clamp(v,min[i]-span[i]*.1,max[i]+span[i]*.1));
   }
   const deltaOK=(...v)=>v.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6);
   let ranges=[[0,live.data.length/6]];
   function inView(tile,eye=target){
     // Project the full cell prism, including tall wall art, and keep a
     // one-pixel raster margin. A turn or pan recomputes this before draw.
     const x=tile.x-eye[0],y=tile.y-eye[1],z=tile.z-eye[2];
     if(typeof RoomDistance!=='undefined'&&RoomDistance.level(Math.hypot(x,y,z))===3){
       // The witnessed snapshot belongs to the save. Only its disposable
       // graphics buffer can be evicted by the lens.
       surfaceGL.tiles.release(tile);
       return false;
     }
     const rx=(Math.abs(right[0])+Math.abs(right[1]))/2;
     const ry=(Math.abs(up[0])+Math.abs(up[1]))/2+tile.half*Math.abs(up[2]);
     return Math.abs(x*right[0]+y*right[1])<=(w/2+1)/scale+rx&&
       Math.abs(x*up[0]+y*up[1]+z*up[2])<=(h/2+1)/scale+ry;
   }
   function alive(){if(dead||gl.isContextLost())throw Error('Room orbit unavailable');}
   function updateRanges(){
     if(typeof RoomDistance!=='undefined'&&revision!==RoomDistance.revision()){
       dirty=true;revision=RoomDistance.revision();
     }
     if(!dirty)return;
     const cam=overhead?null:target.map((v,i)=>v+dir[i]*distance);
     ranges=xyz.length?visible(live,cam):[];
     if(stream){
       sections=stream.update(target,right,up,w,h,scale);
       for(const row of sections)row.ranges=visible(row.mesh,cam);
     }
     onScreen=tiles.filter(t=>inView(t));
     for(const tile of onScreen)tile.ranges=visible(tile,cam);
     if(!overhead)for(const l of levels){
       const [x,y,z]=l.offset,delta=[x,y,z*(expanded?separation:normalGap)];
       l.eye=sub(target,delta);
       const localCamera=sub(cam,delta);
       l.visible=l.tiles.filter(t=>inView(t,l.eye));
       for(const t of l.visible)t.ranges=visible(t,localCamera);
     }
     dirty=false;
   }
   const bodyValues=new Float32Array(4);
   function maskUniform(slot,x,y,z,w){
     bodyValues[0]=x;bodyValues[1]=y;bodyValues[2]=z;bodyValues[3]=w;
     gl.uniform4fv(slot,bodyValues);
   }
   let firstDraw=true;
   function draw(pen,poses=[],frames=[],shown=[],followPoint=null,visibleFeet=[],forecast=[]){
     alive();
     const trace=globalThis.WalkDebug?.trace,started=trace&&performance.now();
     let vertices=0,batches=0;
     if(samples&&stream?.reserve(forecast))dirty=true;
     if(c.width!==w)c.width=w;
     if(c.height!==h)c.height=h;
     updateRanges();
     gl.viewport(0,0,w,h);gl.clearColor(.075,.13,.17,1);gl.clearDepth(1);
     gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
     gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);
     gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(col);
     gl.uniform3fv(u.uTarget,target);gl.uniform3fv(u.uRight,right);gl.uniform3fv(u.uUp,up);gl.uniform3fv(u.uDir,dir);
     // Include the full scene and bounded pan in the depth range.
     const units=[2*scale/w,2*scale/h,1/(floor?1024:radius*3+10)];
     gl.uniform3fv(u.uScale,units);
     // Actual drawn positions include gait, landings and a visible peer
     // on a different deck. A free camera has no followPoint.
     let count=0;
     if(chart&&!overhead&&!o.terrain&&!stream&&poses.length<=2){
       for(const {position:p} of poses){
         if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))continue;
         const x=p[0]-target[0],y=p[1]-target[1],z=p[2]-target[2];
         maskUniform(count?u.uSecond:u.uFirst,x*right[0]+y*right[1],
           x*up[0]+y*up[1]+z*up[2],x*dir[0]+y*dir[1]+z*dir[2],z);
         count++;
       }
     }
     maskUniform(u.uBody,1.6*up[2],1.6*dir[2],count,surfaceGL.samples);
     const coverage=count&&surfaceGL.samples>1;
     if(coverage)gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
     gl.uniform3f(u.uFollow,0,0,0);
     gl.uniform1f(u.uHeight,0);
     gl.uniform1f(u.uStreet,0);
     function batch(bind,mesh,spans){
       if(!spans.length)return;
       bind(mesh);
       gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(col,3,gl.FLOAT,false,24,12);
       for(const [first,count] of spans){vertices+=count;batches++;gl.drawArrays(gl.TRIANGLES,first,count)}
     }
     const stacked=!overhead&&levels.length>0;
     if(stacked){
       // Shifting the camera leaves every deck in the same depth range.
       // Keep the original local vertices, wall cuts and tile caches.
       for(const l of levels){
         gl.uniform3fv(u.uTarget,l.eye);
         gl.uniform3f(u.uTint,.44,.53,.65);
         l.grid??=l.gridMesh(new Set());
         if(l.grid.data.length)batch(surfaceGL.grid,l.grid,[[0,l.grid.data.length/6]]);
         for(const t of l.visible)batch(surfaceGL.tiles,t,t.ranges);
       }
       gl.uniform3fv(u.uTarget,target);
       if(links?.data.length){
         const spans=expanded?(expandedLinks??=crossings(floor,levels,separation)):links;
         gl.uniform3f(u.uTint,.88,.86,.8);
         batch(surfaceGL.grid,spans,[[0,spans.data.length/6]]);
       }
     }
     if(!count&&Array.isArray(followPoint)&&followPoint.length===3&&followPoint.every(Number.isFinite)){
       gl.uniform3fv(u.uFollow,followPoint);
       gl.uniform1f(u.uHeight,1.6*up[2]);
     }
     if(chart)grid??=chart.gridMesh(new Set());
     if(grid?.data.length){
       gl.uniform3f(u.uTint,1,1,1);
       batch(surfaceGL.grid,grid,[[0,grid.data.length/6]]);
     }
     if(onScreen.length){
       gl.uniform3f(u.uTint,.54,.60,.68);
       for(const tile of onScreen)batch(surfaceGL.tiles,tile,tile.ranges);
     }
     // The single-level fallback keeps its original backdrop treatment.
     // An angled stack shares one depth buffer all the way to the actors.
     if(!stacked&&(grid?.data.length||onScreen.length))gl.clear(gl.DEPTH_BUFFER_BIT);
     gl.uniform3f(u.uTint,1,1,1);
     for(const row of sections){
       const cut=!overhead&&row.input.streetShell&&streetOccludes(row.input.streetShell,followPoint,dir,dx,dy);
       const peer=!overhead&&row.input.occluder&&
         visibleFeet.find(p=>p!==followPoint&&streetOccludes(row.input.occluder,p,dir,dx,dy));
       if(peer){
         gl.uniform3fv(u.uFollow,peer);
         gl.uniform1f(u.uHeight,1.6*up[2]);
       }
       if(cut)gl.uniform1f(u.uStreet,1);
       batch(surfaceGL.chunks,row.mesh,row.ranges);
       if(cut)gl.uniform1f(u.uStreet,0);
       if(peer){
         gl.uniform3fv(u.uFollow,followPoint??[0,0,0]);
         gl.uniform1f(u.uHeight,followPoint?1.6*up[2]:0);
       }
     }
     if(o.terrain)gl.uniform1f(u.uHeight,0);
     batch(surfaceGL.live,live,ranges);
     if(coverage)gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
     let drawn=false;
     if(poses.length&&!disabled&&typeof RoomHero!=='undefined'){
       try{
         const hero=surfaceGL.hero??=RoomHero.create(gl);
         hero.draw({target,right,up,dir,scale:units},poses);
         drawn=true;
       }catch{disabled=true;surfaceGL.hero?.dispose();surfaceGL.hero=null}
     }
     // The existing terrain and actors have populated this depth buffer.
     // A missing optional pass must never disable the camera or actor.
     if(frames.length&&!magicOff&&typeof MagicMapRender!=='undefined'){
       try{
         magicPass??=MagicMapRender.create(gl);
         shown.push(...magicPass.draw({target,right,up,dir,scale:units},frames));
       }catch{
         magicOff=true;
         try{magicPass?.dispose()}catch{}magicPass=null;
         // Discard any partial pass before using the compact fallback.
         shown.length=0;
         return draw(pen,poses,[],shown,followPoint);
       }
     }
     alive();
     // The WebGL surface is opaque. Leave the old blit intact until the
     // replacement is complete, including when the context is lost.
     pen.drawImage(c,0,0,w,h);
     if(trace){
       const elapsed=performance.now()-started;
       trace.draw(elapsed,vertices,batches,zoomLevel);
       if(firstDraw||elapsed>=50||globalThis.AppTrace?.current){
         const debug=globalThis.WalkDebug;
         const drawSpan=debug.begin?.(61,globalThis.AppTrace?.current,19,-1,-1,started);
         debug.end?.(drawSpan,1,19);
         firstDraw=false;
       }
     }
     return drawn;
   }
   function rotate(dx,dy){
     alive();if(!deltaOK(dx,dy))fail();
     if(overhead)return;
     yaw=(yaw+dx/w*2*Math.PI)%(2*Math.PI);tilt=clamp(tilt+dy/h*Math.PI/2,minTilt,maxTilt);basis();
   }
   function pan(dx,dy){
     alive();if(!deltaOK(dx,dy))fail();
     target=floorAt(w/2-dx,h/2-dy);boundTarget(false);basis();
   }
   function zoom(factor,x=w/2,y=h/2,tracking=false){
     alive();if(!deltaOK(factor,x,y)||factor<=0)fail();
     const before=tracking?null:floorAt(x,y);
     const minimum=!overhead&&levels.length?Math.min(wide,fit([lower,upper],minTilt)):wide;
     zoomLevel=clamp(zoomLevel*factor,Math.min(.55,minimum/baseScale*.85),floor?Math.max(6,w/baseScale):6);basis();
     if(tracking)return; // The focus is already in the center, even above a bare floor.
     const after=floorAt(x,y);target=target.map((v,i)=>v+before[i]-after[i]);boundTarget(false);basis();
   }
   function recenter(p,focus=false){
     alive();
     if(expanded){orient();expanded=false;zoomLevel=1}
     if(p===undefined){target=center.slice();orient();zoomLevel=1;}
     else{tuple(p,3,finite);target=p.slice();boundTarget();if(focus)zoomLevel=Math.max(1,w/7/baseScale)}
     basis();
   }
   // A tracked eye is allowed above the highest vertex of a floor-only
   // slice. Clamping to the current room would pull it down at a doorway.
   function track(p,lens){
     alive();tuple(p,3,finite);
     if(expanded){orient();expanded=false;zoomLevel=1;basis()}
     if(lens&&!!lens.topDown===overhead){
       if(!overhead){yaw=lens.yaw;tilt=lens.tilt}
       zoomLevel=lens.scale/baseScale;basis();
     }
     if(p.some((x,i)=>x!==target[i])){target=p.slice();dirty=true}
   }
   function dispose(){
     if(dead)return;
     if(!o.terrain||terrainOwners.delete(renderer))stream?.dispose();
     sections=[];
     dead=true;tiles=[];onScreen=[];grid=null;levels=[];links=expandedLinks=null;
     magicPass?.dispose();magicPass=null;
   }
   const samples=o.terrain?.area?.land?.tiles;
   const renderer={tapBounds,draw,project,rotate,pan,zoom,recenter,track,overview,camera,world,resize,surfaceAt,covered,remember,dispose,
     elevation:samples?(x,y)=>WorldGeometry.elevation(samples,x-dx,y-dy):undefined,
     stats:()=>stream?.stats()||{visible:1,total:1,remembered:onScreen.length},
     topDown:()=>overhead,multiLevel:()=>levels.length>0,setTopDown};
   // Transfer ownership only after the replacement has fully validated.
   if(reuse)terrainOwners.delete(previous);
   if(o.terrain&&stream)terrainOwners.set(renderer,{surfaceGL,dx,dy,stream,chunks:o.chunks,terrain:o.terrain});
   return renderer;
 }
 // Some drivers defer compilation to the first draw. Exercise the actual
 // blit on a detached surface with one synthetic triangle and the generic
 // actor. Never use a campaign, a camera from play or any unseen data.
 function warm(width){
   if(shared&&!shared.gl.isContextLost())return;
   let trial;
   try{
     const w=width===320?320:390,h=276;
     trial=create({v:1,xyz:[[0,0,0],[1,0,0],[0,1,0]],rgb:[[40,50,60]],
       tri:[[0,1,2,0,-1]],lights:[],cuts:[],points:[[0,0,0]]},w,h);
     trial.draw(canvas(w,h).getContext('2d'),[{position:[0,0,0],yaw:0,phase:0,stride:0}]);
   }catch{/* Normal creation or the static fallback still owns the view. */}
   finally{trial?.dispose()}
 }
 return Object.freeze({create,warm,deck});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoomOrbit;
