// Shared local mesh. Only the host supplies witnessed poses and animation time.
const RoomHero=(()=>{
 'use strict';
 const vertex=`
 attribute vec3 pos;
 attribute vec4 tint;
 uniform vec3 target,right,up,dir,scale,origin;
 uniform vec4 gait;
 uniform float base;
 uniform vec3 cloth;
 varying mediump vec3 color;
 void main(){
   vec3 p=pos;
   if(base<0.5 || base>1.5){
     float stride=gait.x,phase=gait.y,sw=sin(phase)*stride;
     float side=sign(p.x);
     float leg=1.-smoothstep(.34,.75,p.z);
     float arm=smoothstep(.20,.30,abs(p.x))*smoothstep(.55,.76,p.z)*(1.-smoothstep(.79,1.22,p.z));
     p.y+=side*leg*(gait.w-stride*.075);
     p.z+=max(0.,-side*cos(phase))*leg*.139*stride;
     p.y-=side*arm*sw*.155;
     p.x+=.033*sw*smoothstep(.38,1.15,p.z);
     p.z+=.034*stride*(1.-abs(sin(phase)))*smoothstep(.3,.96,p.z);
     p.y+=.056*stride*smoothstep(.24,.42,p.y)*(1.-smoothstep(.43,.77,p.z));
     // Board3D figure scale in SquareSurface units. Remove the demo stage lift.
     p.z-=.00000811368227;
     p*=.83/1.18;
     color=tint.rgb*1.11;
     // Remap the demo's teal fabric only, retaining its baked seam shadows.
     if(base<.5 && cloth.r>0.){
       float mask=smoothstep(.015,.105,min(tint.g,tint.b)-tint.r);
       color=mix(color,cloth*(.14+1.41*max(tint.g,tint.b)),mask);
     }
   }else color=tint.rgb;
   float c=cos(gait.z),s=sin(gait.z);
   p.xy=vec2(c*p.x-s*p.y,s*p.x+c*p.y);
   p+=origin-target;
   gl_Position=vec4(dot(p,right)*scale.x,dot(p,up)*scale.y,-dot(p,dir)*scale.z,1.);
 }`;
 const fragment=`precision mediump float;
 varying mediump vec3 color;
 void main(){gl_FragColor=vec4(color,1.);}`;
 const count=28896;
 function geometry(){
   const raw=atob(RoomHeroBytes);
   if(raw.length!==count*16)throw Error('Invalid hero stream');
   // Thin dark rim, bright inset and directional pointer. One upload per context.
   const data=new Uint8Array(raw.length+(48*12+3)*16),view=new DataView(data.buffer);
   for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
   let at=raw.length;
   function point(x,y,z,rgb){
     view.setFloat32(at,x,true);view.setFloat32(at+4,y,true);view.setFloat32(at+8,z,true);
     view.setUint32(at+12,rgb,false);at+=16;
   }
   for(const [inner,outer,z,rgb] of [[.337,.423,.009,0x173134ff],[.356,.404,.012,0xffda81ff]]){
     for(let i=0;i<48;i++)for(const [j,r] of [[i,inner],[i,outer],[i+1,outer],[i,inner],[i+1,outer],[i+1,inner]]){
       const a=j*Math.PI/24;point(Math.cos(a)*r,Math.sin(a)*r,z,rgb);
     }
   }
   for(const [x,y] of [[-.094,-.382],[0,-.493],[.094,-.382]])point(x,y,.014,0xfff4caff);
   return data;
 }
 function create(gl){
   const mesh=geometry(),ringCount=mesh.length/16-count,shaders=[];
   const kit=typeof HeroStyles==='undefined'?null:HeroStyles.build();
   const data=kit?new Uint8Array(mesh.length+kit.bytes.length):mesh;
   if(kit){data.set(mesh);data.set(kit.bytes,mesh.length)}
   const original=[0,0,0];
   let program=null,buffer=null;
   function dispose(){
     if(buffer)gl.deleteBuffer(buffer);
     if(program)gl.deleteProgram(program);
     program=buffer=null;
   }
   const saved=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
   try{
     program=gl.createProgram();buffer=gl.createBuffer();
     if(!program||!buffer)throw Error('Hero allocation failed');
     for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
       const shader=gl.createShader(type);
       if(!shader)throw Error('Hero shader unavailable');
       shaders.push(shader);gl.shaderSource(shader,src);gl.compileShader(shader);
       if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
       gl.attachShader(program,shader);
     }
     gl.bindAttribLocation(program,0,'pos');gl.bindAttribLocation(program,1,'tint');
     gl.linkProgram(program);
     if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
     gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
     const cameraKeys=['target','right','up','dir','scale'],u={};
     for(const key of [...cameraKeys,'origin','gait','base','cloth'])u[key]=gl.getUniformLocation(program,key);
     function draw(camera,poses){
       if(!program||gl.isContextLost())throw Error('Hero unavailable');
       if(!Array.isArray(poses)||poses.length>2)throw Error('Invalid party');
       if(!poses.length)return;
       const prior=gl.getParameter(gl.CURRENT_PROGRAM),binding=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
       try{
         gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
         gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
         gl.vertexAttribPointer(0,3,gl.FLOAT,false,16,0);
         gl.vertexAttribPointer(1,4,gl.UNSIGNED_BYTE,true,16,12);
         for(const key of cameraKeys)gl.uniform3fv(u[key],camera[key]);
         for(const {position,yaw,phase,stride,selected,model,stepLength=1} of poses){
           if(position?.length!==3||![...position,yaw,phase,stride,stepLength].every(Number.isFinite)||
               stride<0||stride>1||stepLength<0||stepLength>2)throw Error('Invalid hero pose');
           gl.uniform3fv(u.origin,position);
           const offset=Math.asin(Math.sin(phase))*stride*stepLength*1.18/(2*Math.PI*.83);
           gl.uniform4f(u.gait,stride,phase,yaw,offset);
           const style=typeof model==='string'?kit?.styles[model]:null;
           gl.uniform3fv(u.cloth,style?.cloth||original);
           gl.uniform1f(u.base,0);
           // Bias subpixel edge-on facets away from the eye by half a sample.
           // Their extrapolated depth can otherwise puncture a nearer wall under MSAA.
           gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(.5,0);
           try{
             gl.drawArrays(gl.TRIANGLES,0,count);
             if(style){
               gl.uniform1f(u.base,2);
               gl.drawArrays(gl.TRIANGLES,count+ringCount+style.start,style.count);
             }
           }
           finally{gl.disable(gl.POLYGON_OFFSET_FILL);}
           if(selected){
             gl.uniform1f(u.base,1);
             gl.drawArrays(gl.TRIANGLES,count,ringCount);
           }
         }
       }finally{gl.bindBuffer(gl.ARRAY_BUFFER,binding);gl.useProgram(prior);}
     }
     return {draw,dispose};
   }catch(e){dispose();throw e;}
   finally{for(const shader of shaders)gl.deleteShader(shader);gl.bindBuffer(gl.ARRAY_BUFFER,saved);}
 }
 return {create};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoomHero;
