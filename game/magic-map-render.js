// Local draw pass only. Input is a resolved frame from a trusted adapter,
// never a packet. The caller validates disclosure and resolves every anchor
// into the current RoomOrbit world before drawing. No geometry is retained.
const MagicMapRender=(()=>{
 'use strict';
 const pointKinds=['aura','heal','ward','glyph','burst','splash','teleport'];
 const paths=['ray','missile','beam','arc'];
 const surfaces=['field','vines','wall'];
 const validPoint=p=>Array.isArray(p)&&p.length===3&&[0,1,2].every(i=>Number.isFinite(p[i])&&Math.abs(p[i])<=512);
 const sub=(a,b)=>a.map((x,i)=>x-b[i]);
 const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
 const shift=(p,d,s)=>p.map((x,i)=>x+s*d[i]);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const quad=[[0,0],[1,0],[1,1],[0,1]];
 const W=256,H=160,half=1.25;
 function sprite(camera,f){
   const p=f.point;
   if(!validPoint(p))return;
   const vertices=quad.map(([u,v])=>shift(shift(p,camera.right,(2*u-1)*half),camera.up,(1-2*v)*half));
   return [{vertices,uv:quad,w:H,h:H,frame:{...f,from:{x:H/2,y:H/2},to:{x:H/2,y:H/2}}}];
 }
 function directed(camera,f){
   const {cue,from,targets}=f;
   if(!validPoint(from)||!Array.isArray(targets)||targets.length!==cue.count||
      !Array.from(targets).every(validPoint)||cue.phase==='end')return;
   // The existing directed recipe supplies primary/fork order and timing.
   // Carry the original xyz through the recipe alongside its 2D coordinates.
   const ref=p=>({x:p[0],y:p[1],xyz:p}),points=targets.map(ref);
   const legs=MagicDirected.paths({cue,from:ref(from),to:points[0],targets:points});
   if(legs.length!==cue.count)return;
   const plan=[],arc=cue.kind==='arc';
   for(const leg of legs){
     const a=leg.from.xyz,b=leg.to.xyz,delta=sub(b,a),length=Math.hypot(...delta);
     const lateral=cross(camera.dir,delta),size=Math.hypot(...lateral);
     if(size<1e-5||length>128)return;
     if(!arc){
       // The unmodified draw recipe separates repeated shots into lanes.
       const same=plan.find(p=>p.target.every((x,i)=>x===b[i]));
       if(same){same.frame.cue.count++;continue}
     }
     const top=half/size;
     const vertices=[shift(a,lateral,top),shift(b,lateral,top),shift(b,lateral,-top),shift(a,lateral,-top)];
     const w=length*64,frame={...f,from:{x:0,y:H/2},to:{x:w,y:H/2},cue:{...cue,count:1}};
     delete frame.cue.targets;delete frame.targets;
     if(arc&&!f.reduced&&cue.phase!=='hold'){
       // Remap the approved interval onto MagicDirected's single-leg clock.
       if(f.t<leg.start)continue;
       frame.t=f.t<=leg.stop ? .70*(f.t-leg.start)/(leg.stop-leg.start) :
         .70+.30*(f.t-leg.stop)/(1-leg.stop);
     }
     plan.push({vertices,uv:quad,w,h:H,frame,target:b});
   }
   return plan;
 }
 function surface(f){
   if(!Array.isArray(f.pieces)||!f.pieces.length||f.pieces.length>32)return;
   const plan=[],wall=f.cue.kind==='wall';
   for(const vertices of f.pieces){
     if(!Array.isArray(vertices)||vertices.length<3||vertices.length>32||!Array.from(vertices).every(validPoint))return;
     // A triangulated vertical wall may have two top vertices and one
     // bottom vertex, in either winding. Choose the same horizontal axis
     // on both triangles without assuming a baseline or adding a face.
     const a=vertices[0];
     let axis;
     if(wall){
       const sorted=vertices.slice().sort((l,r)=>l[0]-r[0]||l[1]-r[1]);
       const edge=sub(sorted.at(-1),sorted[0]),len=Math.hypot(edge[0],edge[1]);
       if(len<1e-6)return;
       axis=[edge[0]/len,edge[1]/len,0];
       const normal=cross(axis,[0,0,1]);
       if(vertices.some(v=>Math.abs(dot(normal,sub(v,a)))>1e-6))return;
     }else if(vertices.some(v=>v[2]!==a[2]))return;
     const xy=vertices.map(v=>wall?[dot(axis,sub(v,a)),a[2]-v[2]]:v.slice(0,2));
     const xs=xy.map(p=>p[0]),ys=xy.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
     const dx=Math.max(...xs)-x,dy=Math.max(...ys)-y;
     if(dx<1e-6||dy<1e-6)return;
     const uv=xy.map(p=>[(p[0]-x)/dx,(p[1]-y)/dy]);
     let sign=0;
     for(let i=0;i<uv.length;i++){
       const [l,t]=uv[i],[r,d]=uv[(i+1)%uv.length];
       if(l===r&&t===d)return;
       for(const [u,v] of uv){
         const area=(r-l)*(v-t)-(d-t)*(u-l);
         if(Math.abs(area)<1e-7)continue;
         if(sign&&sign!==Math.sign(area))return;
         sign=Math.sign(area);
       }
     }
     if(!sign||new Set(uv.map(p=>p.join(','))).size!==uv.length)return;
     const w=128,h=wall?48:96,segments=wall?[[0,1],[1,1]]:uv;
     plan.push({vertices,uv,w,h,frame:{...f,to:{x:w/2,y:h/2},cue:{...f.cue,segments}}});
   }
   return plan;
 }
 function prepare(camera,input){
   const {cue,t=.68,age=0,reduced=false,detail=1}=input;
   if(!cue||!MagicDraw.materials.includes(cue.material)||!Number.isInteger(cue.count)||cue.count<1||cue.count>12||
      !Number.isFinite(t)||t<0||t>=1||!Number.isFinite(age)||age<0||![0,1,2].includes(detail))return;
   const f={cue,t,age:reduced?0:age,seed:MagicPlayer.seed(cue.id),reduced,detail:reduced?0:detail,scale:1};
   if(paths.includes(cue.kind))return directed(camera,{...f,from:input.from,targets:input.targets});
   if(cue.count!==1||cue.phase==='miss'||cue.phase==='block'&&cue.kind!=='ward'||
      reduced&&cue.phase==='end')return;
   if(surfaces.includes(cue.kind))return surface({...f,pieces:input.pieces});
   if(pointKinds.includes(cue.kind))return sprite(camera,{...f,point:input.point});
 }
 const vs=`
 attribute vec3 position;
 attribute vec2 coord;
 uniform vec3 target,right,up,dir,scale;
 varying mediump vec2 uv;
 void main(){
   vec3 p=position-target;
   gl_Position=vec4(dot(p,right)*scale.x,dot(p,up)*scale.y,-dot(p,dir)*scale.z,1.);
   uv=coord;
 }`;
 const fs=`
 precision mediump float;
 uniform sampler2D art;
 varying mediump vec2 uv;
 void main(){gl_FragColor=texture2D(art,uv);}`;
 function create(gl){
   const ext=gl.getExtension('OES_vertex_array_object');
   if(!ext||gl.isContextLost())throw Error('Magic pass unavailable');
   const canvas=typeof document==='undefined'?new OffscreenCanvas(W,H):document.createElement('canvas');
   canvas.width=W;canvas.height=H;
   // Rasterize into one bounded CPU atlas. Switching between a Canvas
   // upload and a GL draw for every face can block pointer handling.
   const ctx=canvas.getContext('2d',{willReadFrequently:true}),shaders=[],uniform={},keys=['target','right','up','dir','scale'];
   const program=gl.createProgram(),buffer=gl.createBuffer(),texture=gl.createTexture(),vao=ext.createVertexArrayOES();
   let dead=false;
   function dispose(){
     if(dead)return;
     dead=true;
     gl.deleteTexture(texture);gl.deleteProgram(program);gl.deleteBuffer(buffer);
     ext.deleteVertexArrayOES(vao);canvas.width=canvas.height=0;
   }
   const param=k=>gl.getParameter(k);
   try{
     if(!ctx||!program||!buffer||!texture||!vao)throw Error('Missing magic pass resource');
     for(const [kind,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
       const shader=gl.createShader(kind);shaders.push(shader);
       gl.shaderSource(shader,source);gl.compileShader(shader);
       if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
       gl.attachShader(program,shader);
     }
     gl.bindAttribLocation(program,0,'position');gl.bindAttribLocation(program,1,'coord');
     gl.linkProgram(program);
     if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
     for(const key of keys)uniform[key]=gl.getUniformLocation(program,key);
   }catch(e){dispose();throw e}
   finally{for(const shader of shaders)gl.deleteShader(shader)}
   const cached=[];
   function upload(plans){
     // Keep stable tile indices before depth sorting. The cache holds
     // recipe signatures only. World vertices are rebuilt on every paint.
     const pad=2,stride=W+pad*2,row=H+pad*2,cols=Math.min(plans.length,4);
     const width=cols*stride,height=row*Math.ceil(plans.length/cols);
     if(canvas.width!==width||canvas.height!==height){
       canvas.width=width;canvas.height=height;cached.length=0;
     }
     let dirty=false;
     for(const [i,p] of plans.entries()){
       const {frame,w,h}=p;
       p.x=(i%cols)*stride+pad;p.y=Math.floor(i/cols)*row+pad;
       const sig=JSON.stringify([frame.cue,frame.t,frame.age,frame.reduced,frame.detail,w,h]);
       if(cached[i]===sig)continue;
       ctx.save();
       try{
         ctx.translate(p.x,p.y);
         ctx.clearRect(0,0,W,H);
         ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
         ctx.scale(W/w,H/h);
         MagicDraw.draw(ctx,{...frame,w,h});
       }finally{ctx.restore()}
       dirty=true;cached[i]=sig;
     }
     cached.length=plans.length;
     if(dirty)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
   }
   function draw(camera,frames){
     if(dead||gl.isContextLost()||!Array.isArray(frames)||!frames.length||frames.length>24||
        !gl.isEnabled(gl.DEPTH_TEST)||param(gl.DEPTH_FUNC)!==gl.LEQUAL)return [];
     const plans=[],ids=[],seen=new Set();
     for(const f of frames){
       if(!f?.cue||seen.has(f.cue.id))continue;
       seen.add(f.cue.id);
       const plan=prepare(camera,f);
       if(!plan?.length||plans.length+plan.length>32)continue;
       ids.push(f.cue.id);
       for(const p of plan){
         p.depth=p.vertices.reduce((n,v)=>n+dot(camera.dir,v),0)/p.vertices.length;
         plans.push(p);
       }
     }
     if(!plans.length)return [];

     // Draw after opaque terrain and actors with RoomOrbit's current
     // LEQUAL test, no depth writes, and source-over premultiplied color.
     const state={program:param(gl.CURRENT_PROGRAM),buffer:param(gl.ARRAY_BUFFER_BINDING),
       vao:param(ext.VERTEX_ARRAY_BINDING_OES),mask:param(gl.DEPTH_WRITEMASK),
       blend:gl.isEnabled(gl.BLEND),active:param(gl.ACTIVE_TEXTURE),
       factors:[gl.BLEND_SRC_RGB,gl.BLEND_DST_RGB,gl.BLEND_SRC_ALPHA,gl.BLEND_DST_ALPHA].map(param),
       equations:[gl.BLEND_EQUATION_RGB,gl.BLEND_EQUATION_ALPHA].map(param),
       flip:param(gl.UNPACK_FLIP_Y_WEBGL),alpha:param(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL)};
     gl.activeTexture(gl.TEXTURE0);const old=param(gl.TEXTURE_BINDING_2D);
     try{
       gl.useProgram(program);ext.bindVertexArrayOES(vao);
       gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
       gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
       gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);
       for(const key of keys)gl.uniform3fv(uniform[key],camera[key]);
       gl.bindTexture(gl.TEXTURE_2D,texture);
       gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
       gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
       gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
       gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
       gl.depthMask(false);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);
       gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
       upload(plans);
       plans.sort((a,b)=>a.depth-b.depth);
       for(const {vertices,uv,x,y} of plans){
         const data=new Float32Array(vertices.length*5);
         vertices.forEach((v,i)=>data.set([...v,(x+.5+uv[i][0]*(W-1))/canvas.width,
           (y+.5+uv[i][1]*(H-1))/canvas.height],5*i));
         gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);
         gl.drawArrays(gl.TRIANGLE_FAN,0,vertices.length);
       }
     }finally{
       gl.bindTexture(gl.TEXTURE_2D,old);gl.activeTexture(state.active);
       gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,state.flip);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,state.alpha);
       gl.depthMask(state.mask);gl.blendFuncSeparate(...state.factors);gl.blendEquationSeparate(...state.equations);
       if(!state.blend)gl.disable(gl.BLEND);
       ext.bindVertexArrayOES(state.vao);gl.bindBuffer(gl.ARRAY_BUFFER,state.buffer);gl.useProgram(state.program);
     }
     return gl.isContextLost()?[]:ids;
   }
   return Object.freeze({draw,dispose});
 }
 return Object.freeze({create});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MagicMapRender;
