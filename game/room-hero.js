// Shared local mesh. Only the host supplies witnessed poses and animation time.
const RoomHero=(()=>{
 'use strict';
 // Mini-1 bind pose in the author's units. One fixed palette for skin and
 // sockets, regardless of the number of loaded meshes or equipped items.
 const joints=Object.freeze({torso:0,head:1,
   rightThigh:2,rightShin:3,rightFoot:4,rightArm:5,rightForearm:6,rightHand:7,main:8,
   leftThigh:9,leftShin:10,leftFoot:11,leftArm:12,leftForearm:13,leftHand:14,off:15,
   stow:16,shieldBack:17});
 const size=Object.keys(joints).length*12;
 const {sin,cos,hypot,atan2,acos}=Math;
 // A joint carries a rigid basis and the translation that sends its bind
 // pivot to its parent's posed endpoint. These columns go straight to GL.
 function bind(a,j,rx,ry,x,y,z,X,Y,Z,flip=false){
   const i=j*12,c=cos(rx),s=sin(rx),u=cos(ry),v=sin(ry),f=flip?-1:1;
   a[i]=f*u;a[i+1]=0;a[i+2]=-v;
   a[i+3]=f*v*s;a[i+4]=f*c;a[i+5]=u*s;
   a[i+6]=f*v*c;a[i+7]=-f*s;a[i+8]=u*c;
   for(let k=0;k<3;k++)a[i+9+k]=(k===0?X:k===1?Y:Z)-x*a[i+k]-y*a[i+k+3]-z*a[i+k+6];
 }
 function transforms(out,stride,phase,offset,build,slots){
   const swing=sin(phase)*stride,cycle=cos(phase),dx=.012*swing;
   // The triangular support phase matches the map's stride clock. Limit
   // the reach of an extra-long transition rather than lengthening a leg.
   const step=Math.max(-.395,Math.min(.395,offset));
   const extent=Math.abs(step)+.077*(1-stride);
   const drop=stride ? .009*stride+Math.max(0,.723-Math.sqrt(.726*.726-extent*extent)) : 0;
   const dz=-drop;
   bind(out,joints.torso,0,0,0,0,0,dx,0,dz);
   bind(out,joints.head,0,0,0,0,0,dx,0,dz);
   for(const side of [1,-1]){
     const r=side===1,leg=r?joints.rightThigh:joints.leftThigh;
     const foot=leg+2,arm=leg+3,hand=arm+2,socket=hand+1;
     const holding=slots.has(r?'main':'off');
     // Solve the sagittal two-link chain at the hip, knee and ankle.
     // The heel stays level and lifts only on the returning half-step.
     const rest=.077*side,ankleY=rest*(1-stride)+side*step;
     const lift=.126*stride*Math.max(0,-side*cycle)**2;
     const down=.723-drop-lift,reach=hypot(down,ankleY);
     const thigh=hypot(.367,rest-.019),shin=hypot(.356,.019);
     const angle=atan2(ankleY,down);
     const bend=(a,b)=>acos(Math.max(-1,Math.min(1,(a*a+reach*reach-b*b)/(2*a*reach))));
     const upper=stride?angle-bend(thigh,shin)-atan2(rest-.019,.367):0;
     const lower=stride?angle+bend(shin,thigh)-atan2(.019,.356):0;
     const x=.134*side;
     bind(out,leg,upper,0,.116*side,0,.883,.116*side+dx,0,.883+dz);
     bind(out,leg+1,lower,0,x,rest,.16,x,ankleY,.16+lift);
     bind(out,foot,0,0,x,rest,.16,x,ankleY,.16+lift);
     // Shoulder -> elbow -> closed fist. Wider bodies move the joints
     // outward. The shaft and guard never inherit a body-width scale.
     const width=1+build,depth=1+.68*build,sw=side*swing;
     const shoulder=holding?-.23+.21*sw:.50*sw,elbow=holding?-.76+.17*sw:shoulder-.14*stride;
     const sx=side*.239*width,ex=side*.336*width,gx=side*.346*width;
     const ey=-.044*depth,gy=-.134*depth;
     const Y=ey*cos(shoulder)+.228*sin(shoulder),Z=1.165+dz+ey*sin(shoulder)-.228*cos(shoulder);
     const y=Y+(gy-ey)*cos(elbow)+.212*sin(elbow),z=Z+(gy-ey)*sin(elbow)-.212*cos(elbow);
     const pitch=holding ? .11+.12*sw : elbow,tilt=holding?side*.115:0;
     bind(out,arm,shoulder,0,sx,0,1.165,sx+dx,0,1.165+dz);
     bind(out,arm+1,elbow,0,ex,ey,.937,ex+dx,Y,Z);
     bind(out,hand,pitch,tilt,.346*side,-.134,.725,gx+dx,y,z);
     bind(out,socket,pitch,tilt,0,0,0,gx+dx,y,z);
   }
   // A readied weapon and its stowed representation use the same range.
   const back=slots.has('back'),depth=(back ? .613 : .357)*(1+.68*build);
   bind(out,joints.stow,back ? .048 : .37,.69,0,0,0,dx-.245*(1+build),depth,.90+dz);
   bind(out,joints.shieldBack,0,0,0,0,0,dx,depth,1.01+dz,true);
   return out;
 }
 const vertex=`
 attribute vec3 pos;
 attribute vec4 tint;
 uniform vec3 target,right,up,dir,scale,origin;
 uniform vec4 gait;
 uniform float base;
 uniform vec3 cloth,skin,hair,dye;
 uniform vec2 tailoring;
 uniform vec3 bones[${size/3}];
 uniform float mount;
 varying mediump vec3 color;
 varying mediump float hem;
 void main(){
   vec3 p=pos;
   hem=1.;
   if(base<0.5 || base>1.5){
     float tag=floor(tint.a*255.+.5);
     float part=base<.5 ? mod(tag,8.) : tag;
     float bone=base<.5 ? floor(tag/8.) : mount;
     if(bone==18.)bone=p.x>0.?7.:14.;
     if(bone==19.)bone=p.x>0.?4.:11.;
     bool arm=bone==5.||bone==6.||bone==12.||bone==13.;
     if(arm)p.xy*=vec2(1.,1.)+vec2(1.,.68)*tailoring.x;
     if(bone==0. && tailoring.x!=0.){
       float weight=smoothstep(.035,.74,pos.z)*(1.-smoothstep(1.21,1.43,pos.z));
       p.xy+=pos.xy*vec2(1.,.68)*weight*tailoring.x;
     }
     // Give edited heads chin clearance without moving the head, boots,
     // hat or hands. Pull shoulder straps underneath the folded collar.
     if(bone==0. && tailoring.y>0. && (part==2. || part==6.) && pos.z<1.5){
       float collar=smoothstep(1.20,1.41,pos.z);
       p.z-=.052*collar;
       if(part==6.)p.xy-=.094*collar*pos.xy;
     }
     int i=int(bone)*4;
     p=bones[i]*p.x+bones[i+1]*p.y+bones[i+2]*p.z+bones[i+3];
     // The upper trouser panels tuck into the tunic. Clip just those
     // panels at its lower edge, including when a knee swings forward.
     if(gait.x>0. && (bone==2.||bone==3.||bone==9.||bone==10.))
       hem=.654+bones[3].z-p.z;
     // Board3D figure scale in SquareSurface units. Remove the demo stage lift.
     p.z-=.00000811368227;
     p*=.83/1.18;
     color=tint.rgb*1.11;
     // Explicit dyes use tagged fabric. Preserve the class remap for
     // unedited material, including the original jewel on the pack.
     if(part==1. && skin.r>0.){
       color=skin*(.18+1.10*tint.r);
     }else if(part==2. && dye.r>0.){
       float level=max(tint.r,max(tint.g,tint.b));
       color=dye*(base<.5 ? .24+1.55*level : .54+.78*level);
     }else if(part==3.){
       color=hair*tint.rrr*1.16+vec3(.16,.13,.10)*smoothstep(.81,1.,tint.r);
     }else if(part==4.||part==5.){
       vec3 flesh=skin.r>0.?skin:vec3(.85,.565,.36);
       color=flesh*tint.rrr*1.14;
       if(part==5.)color*=vec3(1.06,.72,.68);
     }else if(base<.5 && cloth.r>0.){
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
 varying mediump float hem;
 void main(){if(hem<0.)discard;gl_FragColor=vec4(color,1.);}`;
 // Vertex boundaries in the hash-pinned stream from art/actors.py.
 // Face sphere, hair cap, ears/eyes/nose/mouth, then the copper locks.
 const body=19344,cap=20652,ears=21504,locks=25344,count=28896;
 function geometry(){
   const raw=atob(RoomHeroBytes);
   if(raw.length!==count*16)throw Error('Invalid hero stream');
   // Thin dark rim, bright inset and directional pointer. One upload per context.
   const data=new Uint8Array(raw.length+(48*12+3)*16),view=new DataView(data.buffer);
   for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
   function region(start,end,part){
     for(let i=start*16+15;i<end*16;i+=16)data[i]=part;
   }
   for(const [a,b] of [[body,cap],[ears,21996],[23112,23604],[24720,25212]])region(a,b,1);
   for(const [a,b] of [[3768,4140],[4500,4632],[5292,5424],[6084,9252],
     [9804,11376],[12948,13932]])region(a,b,2);
   // The narrow gold piping follows the cape but never takes fabric dye.
   region(9252,9804,6);region(13932,19116,6);
   // Reuse the opaque alpha byte: joint in the high five bits, material
   // in the low three. Tag whole authored pieces, never nearby triangles
   // from a different piece. The duplicate seam vertices use the same ring.
   for(let i=0;i<count;i++){
     const at=i*16,z=view.getFloat32(at+8,true);
     let bone=joints.torso;
     if(i>=body)bone=joints.head;
     else if(i<3768){
       const leg=i<1884?joints.leftThigh:joints.rightThigh,j=i%1884;
       if(j<132)bone=z>.70?leg:leg+1;
       else if(j<540)bone=z>.25?leg+1:leg+2;
       else bone=j>=1704?leg+1:leg+2;
     }else if(i>=4500&&i<6084){
       const arm=i<5292?joints.leftArm:joints.rightArm,j=(i-4500)%792;
       bone=j>=300?arm+2:j<132&&z>1.04?arm:arm+1;
     }
     const pigment=data[at+15];
     data[at+15]=(bone<<3)|(pigment===255?0:pigment);
   }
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
   const paletteData=new Float32Array(size);
   const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)');
   const data=kit?new Uint8Array(mesh.length+kit.bytes.length):mesh;
   if(kit){data.set(mesh);data.set(kit.bytes,mesh.length)}
   const original=[0,0,0],copper=[.865,.33,.105];
   const swatches=typeof HeroAppearance!=='undefined'&&HeroAppearance.colors||{
     skin:[null,'#f5cfb4','#dfa878','#b46c43','#804529','#512d24','#ada16a'],
     hairColor:[null,'#2c2126','#743d27','#c6592a','#e6b659','#c6cad8','#753c6a'],
     cloth:[null,'#b93542','#e29524','#388350','#167e84','#445bba','#8554a9','#ddd5be','#353344']
   };
   const palette=rows=>rows.map(c=>c&&[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255));
   const skins=palette(swatches.skin),dyes=palette(swatches.cloth),tints=palette(swatches.hairColor);
   const vao=gl.createVertexArray?{
     createVertexArrayOES:()=>gl.createVertexArray(),deleteVertexArrayOES:v=>gl.deleteVertexArray(v),
     bindVertexArrayOES:v=>gl.bindVertexArray(v),VERTEX_ARRAY_BINDING_OES:gl.VERTEX_ARRAY_BINDING
   }:gl.getExtension('OES_vertex_array_object');
   let program=null,buffer=null,array=null;
   function dispose(){
     if(array)vao.deleteVertexArrayOES(array);
     if(buffer)gl.deleteBuffer(buffer);
     if(program)gl.deleteProgram(program);
     array=program=buffer=null;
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
     for(const key of [...cameraKeys,'origin','gait','base','cloth','skin','hair','dye','tailoring','mount'])u[key]=gl.getUniformLocation(program,key);
     u.bones=gl.getUniformLocation(program,'bones[0]');
     if(vao)array=vao.createVertexArrayOES();
     function part(p,bone=0){
       if(!p?.count)return;
       gl.uniform1f(u.mount,bone);
       gl.drawArrays(gl.TRIANGLES,count+ringCount+p.start,p.count);
     }
     function socket(slot,source){
       if(slot==='stow'&&source==='off')return joints.shieldBack;
       if(slot==='stow'&&source==='main')return joints.stow;
       if(slot==='hands')return 18;
       if(slot==='feet')return 19;
       return slot==='main'||slot==='off'||slot==='head'?joints[slot]:joints.torso;
     }
     function originalParts(stop,slots){
       let first=0;
       function skip(a,b){
         if(first<a)gl.drawArrays(gl.TRIANGLES,first,a-first);
         first=b;
       }
       if(slots.has('waist'))skip(4140,4500);
       if(slots.has('back')||slots.has('stow'))skip(13932,body);
       if(stop>first)gl.drawArrays(gl.TRIANGLES,first,stop-first);
     }
     // WebGL 1 without VAOs shares the terrain's attribute pointers. Keep
     // the old buffer and format together, including a disabled attribute.
     function priorAttribute(i){
       const get=p=>gl.getVertexAttrib(i,p);
       const enabled=get(gl.VERTEX_ATTRIB_ARRAY_ENABLED);
       const source=get(gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);
       if(!source)return {enabled};
       return {enabled,source,args:[i,get(gl.VERTEX_ATTRIB_ARRAY_SIZE),get(gl.VERTEX_ATTRIB_ARRAY_TYPE),
         get(gl.VERTEX_ATTRIB_ARRAY_NORMALIZED),get(gl.VERTEX_ATTRIB_ARRAY_STRIDE),
         gl.getVertexAttribOffset(i,gl.VERTEX_ATTRIB_ARRAY_POINTER)]};
     }
     function draw(camera,poses){
       if(!program||gl.isContextLost())throw Error('Hero unavailable');
       if(!Array.isArray(poses)||poses.length>2)throw Error('Invalid party');
       if(!poses.length)return;
       const prior=gl.getParameter(gl.CURRENT_PROGRAM),binding=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
       const oldArray=array&&gl.getParameter(vao.VERTEX_ARRAY_BINDING_OES);
       const offsetOn=gl.isEnabled(gl.POLYGON_OFFSET_FILL);
       const factor=gl.getParameter(gl.POLYGON_OFFSET_FACTOR),units=gl.getParameter(gl.POLYGON_OFFSET_UNITS);
       const attributes=!array&&[0,1].map(priorAttribute);
       try{
         if(array)vao.bindVertexArrayOES(array);
         gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
         gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
         gl.vertexAttribPointer(0,3,gl.FLOAT,false,16,0);
         gl.vertexAttribPointer(1,4,gl.UNSIGNED_BYTE,true,16,12);
         for(const key of cameraKeys)gl.uniform3fv(u[key],camera[key]);
         for(const pose of poses){
           const {position,yaw,phase,selected,model,stepLength=1}=pose;
           const stride=reduced?.matches||camera.reduced||pose.reduced||pose.reducedMotion||!stepLength?0:pose.stride;
           if(position?.length!==3||![...position,yaw,phase,stride,stepLength].every(Number.isFinite)||
               !Number.isFinite(pose.stride)||pose.stride<0||pose.stride>1||stepLength<0||stepLength>2)throw Error('Invalid hero pose');
           gl.uniform3fv(u.origin,position);
           const offset=Math.asin(Math.sin(phase))*stride*stepLength*1.18/(2*Math.PI*.83);
           gl.uniform4f(u.gait,stride,phase,yaw,offset);
           const edit=kit&&model&&[1,2,3].includes(model.v)?model:null;
           const id=edit?edit.style:model;
           const style=typeof id==='string'&&id[0]!=='@'&&id[0]!=='#'?kit?.styles[id]:null;
           const slots=kit?HeroStyles.layers(kit,edit):new Map();
           const helmet=slots.has('head'),head=edit&&kit.faces[edit.face],cut=!helmet&&edit&&kit.hair[edit.hair];
           const hideHat=helmet||cut||id==='rogue'&&(head||edit?.skin);
           const hideCoat=slots.has(id==='monk'?'neck':'body');
           const dye=edit&&dyes[edit.cloth],tone=edit&&skins[edit.skin];
           gl.uniform3fv(u.cloth,style?.cloth||original);
           gl.uniform3fv(u.dye,dye||original);
           gl.uniform3fv(u.skin,tone||original);
           gl.uniform3fv(u.hair,cut&&tints[edit.hairColor]||copper);
           const width=edit?.build===1 ? -.18 : edit?.build===2 ? .23 : 0;
           gl.uniform2f(u.tailoring,width,head||cut||hideHat?1:0);
           gl.uniform3fv(u.bones,transforms(paletteData,stride,phase,offset,width,slots));
           gl.uniform1f(u.base,0);
           // Bias subpixel edge-on facets away from the eye by half a sample.
           // Their extrapolated depth can otherwise puncture a nearer wall under MSAA.
           gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(.5,0);
           try{
             originalParts(head?body:cut||helmet?cap:count,slots);
             if(head&&!cut&&!helmet){
               gl.drawArrays(gl.TRIANGLES,cap,ears-cap);
               gl.drawArrays(gl.TRIANGLES,locks,count-locks);
             }else if((cut||helmet)&&!head)gl.drawArrays(gl.TRIANGLES,ears,locks-ears);
             gl.uniform1f(u.base,2);
             if(style&&(hideHat||hideCoat)){
               if(!hideCoat)for(const r of style.bare)part(r);
               if(!hideHat)for(const r of style.hats)part(r,joints.head);
             }else part(style);
             for(const [slot,r] of slots)part(r.part,socket(slot,r.source));
             part(head,joints.head);
             part(cut,joints.head);
             if(!cut&&!helmet&&hideHat)part(kit.hood,joints.head);
           }
           finally{gl.disable(gl.POLYGON_OFFSET_FILL);}
           if(selected){
             gl.uniform1f(u.base,1);
             gl.drawArrays(gl.TRIANGLES,count,ringCount);
           }
         }
       }finally{
         if(array)vao.bindVertexArrayOES(oldArray);
         else attributes.forEach(({enabled,source,args},i)=>{
           if(source){gl.bindBuffer(gl.ARRAY_BUFFER,source);gl.vertexAttribPointer(...args)}
           if(!enabled)gl.disableVertexAttribArray(i);
         });
         gl.polygonOffset(factor,units);
         if(offsetOn)gl.enable(gl.POLYGON_OFFSET_FILL);
         else gl.disable(gl.POLYGON_OFFSET_FILL);
         gl.bindBuffer(gl.ARRAY_BUFFER,binding);gl.useProgram(prior);
       }
     }
     return {draw,dispose};
   }catch(e){dispose();throw e;}
   finally{for(const shader of shaders)gl.deleteShader(shader);gl.bindBuffer(gl.ARRAY_BUFFER,saved);}
 }
 return {create,joints};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoomHero;
