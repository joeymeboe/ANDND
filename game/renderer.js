// World coordinates are in metres, Z up. The camera projection and inverse use
// the same basis so a tap hits the ground correctly at every tilt and zoom.
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b)), TAU=Math.PI*2;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
class Lens {
  constructor(){ this.x=0;this.y=0;this.angle=-.17;this.pitch=.63;this.zoom=1;this.board=false }
  fit(w,h){
    this.w=w; this.h=h;
    const tall=w<h,short=Math.min(w,h);
    if(this.board){
      const right=tall?0:Math.min(235,w*.30),bottom=tall?Math.min(210,h*.29):0;
      this.ox=(w-right)/2+(tall?0:23);this.oy=(h-bottom)/2+(tall?30:1);
      this.scale=this.zoom*Math.min((w-right-(tall?10:64))/6.9,(h-bottom-(tall?85:12))/6.6);
      this.focal=52;
    }else{
      this.scale=short/7.9*this.zoom;
      this.ox=w*.5;this.oy=h*(tall?.593:.631);
      this.focal=24;
    }
    this.c=Math.cos(this.angle); this.s=Math.sin(this.angle);
    this.a=Math.sin(this.pitch); this.b=Math.cos(this.pitch);
  }
  xy(pos,z=0){
    let dx=pos.x-this.x,dy=pos.y-this.y,f=-this.s*dx+this.c*dy;
    let size=this.scale/(1+(f*this.b-z*this.a)/this.focal);
    return {x:this.ox+(dx*this.c+dy*this.s)*size,y:this.oy-(f*this.a+z*this.b)*size};
  }
  ground(x,y){
    let v=(this.oy-y)/this.scale, f=v/Math.max(.04,this.a-v*this.b/this.focal),u=(x-this.ox)/this.scale*(1+f*this.b/this.focal);
    return {x:this.x+this.c*u-this.s*f,y:this.y+this.s*u+this.c*f};
  }
}
const vert=`
attribute vec3 pos;
attribute vec4 tint;
uniform vec4 axis,screen,focus,model,animation,fitActor;
uniform float type,stepOffset;
varying vec4 vColor;
void main(){
  vec3 p=pos;
  if(type==-2.){
    vec2 v=p.xz-model.xy;
    p.xz=vec2(dot(model.zw,vec2(v.x,-v.y)),dot(model.wz,v))+model.xy;
  }
  // type 2,3,4 correspond to adventurer, baker and wolf
  if(type>=2.){
    float stride=animation.x, t=animation.y, phase=animation.z;
    float sw=sin(phase)*stride;
    if(type==2.){
      float side=sign(p.x);
      float leg=1.-smoothstep(.34,.75,p.z);
      float arm=smoothstep(.20,.30,abs(p.x))*smoothstep(.55,.76,p.z)*(1.-smoothstep(.79,1.22,p.z));
      p.y+=side*leg*(stepOffset-stride*.075);
      p.z+=max(0.,-side*cos(phase))*leg*.139*stride;
      p.y-=side*arm*sw*.155;
      p.x+=.033*sw*smoothstep(.38,1.15,p.z);
      p.z+=.034*stride*(1.-abs(sin(phase)))*smoothstep(.3,.96,p.z);
      p.y+=.056*stride*smoothstep(.24,.42,p.y)*(1.-smoothstep(.43,.77,p.z));
    }
    if(type==4.){
      float leg=1.-smoothstep(.12,.55,p.z);
      float side=sign(p.x*p.y);
      p.y+=sw*leg*side*.17;
      p.z+=max(0.,-side*cos(phase))*stride*.09*leg;
      p.x+=.12*sin(4.*t)*smoothstep(.55,1.03,p.y);
    }
    p.z+=.012*sin(t*2.2+type)*smoothstep(.22,1.26,p.z);
    p.y-=fitActor.w*p.z*.31;
    p.z*=1.-.53*fitActor.w;
    p*=fitActor.x;
    p.z+=fitActor.y;
    p.xy=vec2(dot(model.zw,vec2(p.x,-p.y)),dot(model.wz,p.xy))+model.xy;
    p.z+=.018;
  }
  vec2 d=p.xy-focus.xy;
  float u=dot(d,axis.xy),f=dot(d,vec2(-axis.y,axis.x));
  float v=f*axis.z+p.z*axis.w, z=f*axis.w-p.z*axis.z;
  float w=1.+z*focus.z;
  gl_Position=vec4(screen.xy*vec2(u,v)+screen.zw*w,z*.010+.4*w,w);
  vColor=tint;
  if(type==0. || type==1.){
    float fog=smoothstep(5.,19.,z);
    vColor.rgb=mix(vColor.rgb,vec3(.118,.179,.27),fog*.91);
    vColor.rgb*=1.-smoothstep(9.,15.,length(d))*.28;
    if(focus.w>.5)vColor.rgb*=vec3(.69,.74,.8);
  }
  if(type>=2.){
    // The arcane companion wears indigo in place of the adventurer's teal.
    if(fitActor.z>.5&&tint.b>tint.r&&tint.g>tint.r)
      vColor.rgb=vec3(tint.g*.98,tint.b*.82,tint.g*1.53);
    vColor.rgb*=animation.w;
  }
}`;
const frag=`
precision highp float;
varying vec4 vColor;
void main(){ gl_FragColor=vColor; }`;
// Footprints are the same facade center, yaw, width, depth, wall and ridge
// height used by art/street.py. World-aligned bounding boxes would incorrectly
// mark the corner of the angled bakery as part of the middle of the street.
const laneHouses={
  'house-bakery':[4.81,2.32,-1.01,4.63,5.21,5.31,3.42],
  'house-1':[-4.26,1.97,1.32,4.96,4.56,5.55,3.45],
  'house-2':[-4.94,7.05,1.04,4.73,4.54,5.86,3.93],
  'house-3':[4.76,7.814,-1.38,5.31,4.17,5.01,3.21],
  'house-4':[7.72,-2.82,-1.56,5.61,5.417,4.96,3.58],
  'house-5':[-7.74,-4.23,1.532,5.758,5.182,5.42,3.53],
  'house-6':[4.34,-10.77,-1.31,5,5.2,5.08,3.91],
  'house-7':[-4.43,-11.11,1.25,5,5.21,5.12,3.62]
};
function streetCutaways(sets,meta,bytes,hidden=new Set()){
  const masonry={}, volumes={}, lampOwners=meta.lightGroups.slice();
  const vertices=[];
  // An opaque depth-writing cap and a narrow stone course replace a hidden
  // shell. The street contains no room geometry. Keep future interiors in a
  // separate scene so a cutaway cannot reveal their contents.
  function foundation(name,x,y,yaw,w,d){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const ring=(e,z)=>[[-w/2-e,-e],[w/2+e,-e],[w/2+e,d+e],[-w/2-e,d+e]].map(
      ([u,v])=>[x+c*u-s*v,y+s*u+c*v,z]);
    function quad(a,b,c,d,rgb){
      for(const p of [a,b,c,c,d,a])vertices.push(...p,...rgb,1);
    }
    const first=vertices.length/7;
    let a=ring(.10,-.04);
    for(const [e,z,tint] of [[.10,.26,[.06,.056,.070]],[.071,.295,[.30,.257,.234]],
        [-.064,.295,[.153,.137,.14]],[-.088,.301,[.051,.047,.057]],[-.089,.31,[.005,.005,.008]]]){
      const b=ring(e,z);
      for(let i=0;i<4;i++)quad(a[i],a[(i+1)%4],b[(i+1)%4],b[i],tint);
      a=b;
    }
    quad(...a,[0,0,0]);
    masonry[name]={first,count:vertices.length/7-first};
  }
  // Each volume has a local XY basis and one or more boxes in that basis.
  for(const [name,[x,y,yaw,w,d,h,peak]] of Object.entries(laneHouses)){
    const r=w/2;
    const boxes=[[-r-.11,-.28,0,r+.11,d+.13,h],[-r-.5,-.46,h-.27,r+.5,d+.43,h+peak*.52],
      [-r*.66,-.46,h+peak*.52,r*.66,d+.43,h+peak+.54]];
    if(name==='house-bakery'){
      boxes.push([-.29,-1.35,2.04,2.13,0,2.8],[-1.92,-1.395,2.08,-1.72,-.43,3.04]);
    }
    volumes[name]={x,y,c:Math.cos(yaw),s:Math.sin(yaw),boxes};
    foundation(name,x,y,yaw,w,d);
  }
  for(const m of sets){
    if(m.name.startsWith('trees-')||m.name.startsWith('gate-')){
      const b=m.bounds.slice(),boxes=[b];
      if(m.name.startsWith('trees-')&&m.name.endsWith('-north')){
        // This group spans the forest beyond the gate, with two outlying
        // branches beyond the houses. Their bounds overlap the walkable lane.
        boxes.push(m.name.includes('-east-')
          ? [7,b[1],b[2],b[3],8,b[5]] : [b[0],b[1],b[2],-6,8,b[5]]);
        b[1]=7.7;
      }
      volumes[m.name]={x:0,y:0,c:1,s:0,boxes};
    }
  }
  // The exporter batches props by material. Isolate the four tall street lamps
  // once on upload. Hiding an occluding post also hides its glass and billboard.
  const props=sets.find(m=>m.name==='props');
  if(props){
    const poles=[[-3.43,-1.73],[3.47,-3.82],[-3.54,4.29],[3.58,6.011]];
    const lamps=meta.lights.flatMap(([x,y],i)=>{
      if(meta.lightGroups[i]!=='props')return [];
      const name='lamp-'+i;
      const [pole,baseY]=poles.reduce((a,b)=>Math.hypot(x-a[0],y-a[1])<Math.hypot(x-b[0],y-b[1])?a:b);
      const bounds=[Math.min(pole,x)-.29,Math.min(y,baseY)-.3,0,Math.max(pole,x)+.29,Math.max(y,baseY)+.3,3.69];
      volumes[name]={x:0,y:0,c:1,s:0,boxes:[bounds]};
      lampOwners[i]=name;
      return [{name,bounds,x,y,pole,baseY,indices:[]}];
    });
    const floats=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
    const other={name:'props',bounds:props.bounds,indices:[]};
    const stalls=[-1,1].map((side,j)=>{
      const name=j?'goods-east':'goods-west';
      const bounds=[side>0?3.25:-4.86,-5.84,0,side>0?4.86:-3.25,j?1.12:.035,1.64];
      volumes[name]={x:0,y:0,c:1,s:0,boxes:[bounds]};
      return {name,bounds,indices:[]};
    });
    const rooms=Object.keys(laneHouses).map(k=>volumes[k]);
    for(let i=props.first;i<props.first+props.count;i+=3){
      const k=i*4;
      const u=(floats[k]+floats[k+4]+floats[k+8])/3;
      const v=(floats[k+1]+floats[k+5]+floats[k+9])/3;
      const z=(floats[k+2]+floats[k+6]+floats[k+10])/3;
      const lamp=lamps.find(l=>Math.abs(l.y-v)<.48&&(
        (z>1.74&&Math.abs(u-(l.x+l.pole)*.5)<.87) ||
        (Math.abs(u-l.pole)<.22 && Math.abs(v-l.baseY)<.22 &&
          [2,6,10].every(q=>[0,.25,.30,.32,.38,.47,.55,.68,.76,3.36].some(h=>Math.abs(floats[k+q]-h)<.0001)))));
      if(lamp){lamp.indices.push(i);continue}
      // The original barrel at the west doorstep straddles the wall itself.
      // Drop it as one object instead of exposing a cut barrel inside a room.
      if((u+3.841)**2+(v-3.663)**2<.40**2)continue;
      // The seeded grass scatter extends through a few foundations. Remove
      // those blades at upload so nothing can grow out of a black cap.
      if(rooms.some(({x,y,c,s,boxes})=>{
        const a=(u-x)*c+(v-y)*s,b=(v-y)*c-(u-x)*s;
        return Math.abs(a)<boxes[0][3] && b>-.1 && b<boxes[0][4];
      }))continue;
      const stall=stalls[u<0?0:1];
      (v<stall.bounds[4]&&v>stall.bounds[1]?stall:other).indices.push(i);
    }
    const copy=new Uint8Array(bytes.subarray(props.first*16,(props.first+props.count)*16));
    sets.splice(sets.indexOf(props),1);
    let k=props.first;
    for(const {name,bounds,indices} of [other,...lamps,...stalls]){
      sets.push({name,bounds,first:k,count:indices.length*3});
      for(const i of indices){
        const j=(i-props.first)*16;
        bytes.set(copy.subarray(j,j+48),k*16);
        k+=3;
      }
    }
  }
  // Test finite sight lines against oriented boxes, including vertical extent.
  // A margin around the feet keeps the visible path clear during travel. A
  // slightly wider release threshold prevents flicker at a building corner.
  function update(cam,state){
    const eyeX=cam.x+cam.s*cam.b*cam.focal,eyeY=cam.y-cam.c*cam.b*cam.focal;
    const eyeZ=cam.a*cam.focal;
    for(const name in volumes){
      const {x,y,c,s,boxes}=volumes[name];
      const X=c*(eyeX-x)+s*(eyeY-y),Y=c*(eyeY-y)-s*(eyeX-x);
      const slack=hidden.has(name) ? .12 : 0;
      function blocks(o,r,top=1.85){
        const u=c*(o.x-x)+s*(o.y-y),v=c*(o.y-y)-s*(o.x-x);
        const du=X-u,dv=Y-v;
        const ix=1/(Math.abs(du)<1e-8?1e-8:du),iy=1/(Math.abs(dv)<1e-8?1e-8:dv);
        for(const box of boxes){
          // Use head clearance for the overhead sign and awning.
          const m=box[2]>2&&box[2]<2.1&&top>0 ? .21+slack*.5 : r+slack;
          // When looking directly at the facade from the lane, the margin
          // must not hide a building entirely behind the target.
          if(!cam.board && ((u<box[0]-.37&&du<0)||(u>box[3]+.37&&du>0)||
             (v<box[1]-.37&&dv<0)||(v>box[4]+.37&&dv>0)))continue;
          const u0=(box[0]-m-u)*ix,u1=(box[3]+m-u)*ix;
          const v0=(box[1]-m-v)*iy,v1=(box[4]+m-v)*iy;
          const near=Math.max(.0001,Math.min(u0,u1),Math.min(v0,v1),(box[2]-top)/(eyeZ-top));
          if(near<=Math.min(1,Math.max(u0,u1),Math.max(v0,v1),box[5]/eyeZ))return true;
        }
        return false;
      }
      const small=name.startsWith('lamp-')||name.startsWith('goods-');
      let remove=blocks(state.hero,small ? .41 : .79);
      if(cam.board){
        remove ||=state.battle.cells.some(cell=>blocks(cell,.56,0));
      }else{
        remove ||=blocks(state.mara,small ? .43 : .60);
        if(state.ally)remove ||=blocks(state.ally,small?.42:.68,state.ally.cls==='wizard'?2.12:1.85);
      }
      if(remove)hidden.add(name);else hidden.delete(name);
    }
  }
  return {update,hidden,lampOwners,masonry,geometry:new Float32Array(vertices)};
}
function createWorld(canvas,meta,b64){
  const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true,preserveDrawingBuffer:false,powerPreference:'high-performance'});
  if(!gl)throw new Error('WebGL is unavailable. Enable hardware acceleration or update Android System WebView.');
  function shader(type,source){
    const o=gl.createShader(type);gl.shaderSource(o,source);gl.compileShader(o);
    if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o;
  }
  const pr=gl.createProgram();
  gl.attachShader(pr,shader(gl.VERTEX_SHADER,vert));gl.attachShader(pr,shader(gl.FRAGMENT_SHADER,frag));
  gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
  const u={};for(const f of ['axis','screen','focus','model','animation','type','fitActor','stepOffset'])u[f]=gl.getUniformLocation(pr,f);
  const pos=gl.getAttribLocation(pr,'pos'),color=gl.getAttribLocation(pr,'tint');
  gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(color);
  function attr(buffer,float=false){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.vertexAttribPointer(pos,3,gl.FLOAT,false,float?28:16,0);
    gl.vertexAttribPointer(color,4,float?gl.FLOAT:gl.UNSIGNED_BYTE,!float,float?28:16,12);
  }
  const geo=gl.createBuffer(),layers=gl.createBuffer();
  attr(geo);

  gl.clearColor(.056,.096,.149,1);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  const models={},sets=[];
  for(const m of meta.meshes){
    if(['hero','baker','wolf'].includes(m.name))models[m.name]=m;
    else sets.push(m);
  }
  // Board scenes supply their own floors. The actor triangles are at the
  // end of the shared asset. Keep vertex offsets relative to that slice
  // until this context actually draws Bell Lane or the legacy gate.
  const firstActor=Math.min(...Object.values(models).map(m=>m.first));
  const hidden=new Set(),caps=gl.createBuffer();
  let cut,base;
  function decodeGeometry(source){
    // Newer WebViews can decode straight into the upload bytes. Keep the
    // original path on older devices without a typed-array base64 decoder.
    if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(source);
    const str=atob(source),bytes=new Uint8Array(str.length);
    for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i);
    return bytes;
  }
  function prepareGeometry(backdrop){
    if(cut||(!backdrop&&base!==undefined))return;
    // Each vertex is 16 bytes. Only slice on a complete base64 triple.
    base=!backdrop&&firstActor%3===0?firstActor:0;
    // Keep a getter in live contexts so the full encoded asset can be
    // collected between uses. Standalone scenes may supply a string.
    const encoded=typeof b64==='function'?b64():b64;
    const bytes=decodeGeometry(encoded.slice(base*16/3*4));
    if(!base){
      cut=streetCutaways(sets,meta,bytes,hidden);
      attr(caps,true);gl.bufferData(gl.ARRAY_BUFFER,cut.geometry,gl.STATIC_DRAW);
    }
    attr(geo);gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);
  }
  let data=new Float32Array(100000),cursor=0;
  function point(x,y,z,c){
    if(cursor+7>data.length){let b=new Float32Array(data.length*2);b.set(data);data=b}
    data[cursor++]=x;data[cursor++]=y;data[cursor++]=z;
    data[cursor++]=c[0];data[cursor++]=c[1];data[cursor++]=c[2];data[cursor++]=c[3];
  }
  function flush(){
    if(!cursor)return;
    attr(layers,true);gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,cursor),gl.DYNAMIC_DRAW);
    gl.uniform1f(u.type,-1);gl.enable(gl.BLEND);gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES,0,cursor/7);gl.depthMask(true);gl.disable(gl.BLEND);cursor=0;attr(geo);
  }
  const dark=[.018,.035,.071,.85],mint=[.54,1,.883,1],cream=[1,.86,.57,1];
  function line(a,b,w,c,z=.095){
    let f=w*.5/Math.max(.001,dist(a,b)),x=(b.y-a.y)*f,y=(a.x-b.x)*f;
    point(a.x-x,a.y-y,z,c);point(a.x+x,a.y+y,z,c);point(b.x+x,b.y+y,z,c);
    point(a.x-x,a.y-y,z,c);point(b.x+x,b.y+y,z,c);point(b.x-x,b.y-y,z,c);
  }
  function disc(o,r,c,r2=r,z=.094,blur=false,n=22){
    let edge=blur?[...c.slice(0,3),0]:c;
    for(let i=0;i<n;i++){
      point(o.x,o.y,z,c);
      for(let j=i;j<i+2;j++)point(o.x+Math.cos(j*TAU/n)*r,o.y+Math.sin(j*TAU/n)*r2,z,edge);
    }
  }
  function ring(o,r,w,c,n=30){
    let a={x:o.x+r,y:o.y};
    for(let i=1;i<=n;i++){
      let b={x:o.x+Math.cos(i*TAU/n)*r,y:o.y+Math.sin(i*TAU/n)*r};
      line(a,b,w,c,.095+(o.tread||0));a=b;
    }
  }
  function tile(o,r,c,stroke){
    let pts=[];for(let j=0;j<6;j++)pts.push({x:o.x+Math.cos(TAU*(j+.5)/6)*r,y:o.y+Math.sin(TAU*(j+.5)/6)*r});
    pts.forEach((a,j)=>{let b=pts[(j+1)%6];point(o.x,o.y,.082,c);point(a.x,a.y,.082,c);point(b.x,b.y,.082,c);line(a,b,.026,stroke)});
  }
  function guide(cam,state,time){
    const {hero,mara,wolf,battle,steps}=state;
    if(battle){
      const {cells,route,pins,goal,current}=battle;
      const aim=battle.duel?.aim;
      for(const cell of cells){
        let on=route.includes(cell)||cell===current;
        let c=cell.block?[.67,.17,.1,.48]:on?[.04,.46,.46,.72]:cell===goal?[.95,.64,.2,.53]:[.04,.11,.17,.24];
        const blast=aim?.s.id==='fireball'&&aim.cell&&WolfRules.inBlast(aim.cell,cell);
        const free=aim?.s.id==='misty-step'&&WolfRules.target(battle,aim.s,cell);
        if(blast)c=[1,.29,.04,.58];
        else if(free)c=[.06,.66,.59,.46];
        tile(cell,.634,c,blast?cream:free?mint:cell.block?[1,.59,.45,.9]:on?mint:cell===goal?cream:[.82,.93,.92,.65]);
        if(cell.block && cell!==battle.wolf){
          const x=cell.x,y=cell.y;
          for(const k of [-1,1])line({x:x-.095,y:y+k*.095},{x:x+.095,y:y-k*.095},.044,[1,.67,.5,.9]);
        }
      }
      if(goal){
        ring(goal,.34+.024*Math.sin(time*3),.064,cream,6);
        ring(goal,.148,.068,cream,4);
      }
      let last=hero;
      for(const cell of route){
        line(last,cell,.13,dark);line(last,cell,.067,mint);
        disc(cell,.108,dark);disc(cell,.066,pins.includes(cell)?cream:mint);
        if(pins.includes(cell))ring(cell,.21,.048,cream,4);
        last=cell;
      }
      if(route.length)ring(last,.235,.047,mint);
      ring(hero,.47,.045,mint);ring(wolf,.444,.04,[1,.45,.3,.99]);
      const d=battle.duel,p=d?.phase;
      if(aim?.cell){
        const mark=aim.cell;
        line(hero,mark,.045,cream);
        ring(mark,.535,.065,cream,6);
        if(aim.s.id==='misty-step')ring(mark,.32,.055,mint);
      }
      if(d?.light)disc(hero,1.75,[1,.8,.31,.44],1.75,.11,true);
      if(d?.focus)ring(hero,.56,.052,d.focus==='fly'?mint:[.83,.6,1,1],8);
      if(d?.guard){
        ring(hero,.56,.053,[.48,.77,1,.94],6);
        disc(hero,.79,[.2,.62,1,.73],.79,.11,true);
      }
      if(p?.kind==='spark'){
        const end=p.target||wolf;
        const tint=p.spell==='ray-of-frost'?[.45,.83,1]:p.spell==='magic-missile'?[.82,.5,1]:[1,.53,.16];
        for(let j=4;j>=0;j--){
          const t=Math.max(0,p.progress-j*.055);
          const a={x:hero.x+(end.x-hero.x)*t,y:hero.y+(end.y-hero.y)*t};
          disc(a,.34,[...tint,.85-j*.13],.34,.88,true);
          disc(a,.113-j*.019,cream,.115-j*.02,.88);
        }
      }
      if(p?.kind==='pulse'){
        ring(hero,.4+p.progress*1.25,.095,[.4,1,.85,1-p.progress*.7]);
        disc(hero,1.7,[.29,1,.84,1-p.progress],1.7,.13,true);
      }
      if(d?.pop&&d.pop.text!=='Guard'&&d.pop.age<.43){
        const t=d.pop.age/.43;
        ring(d.pop.who==='hero'?hero:wolf,.39+t*.33,.082,[1,.57,.27,1-t]);
      }
    }else if(steps.length){
      let last=hero;
      for(let cell of steps){
        let d=dist(cell,last);
        for(let j=.28;j<d;j+=.24)disc({x:last.x+(cell.x-last.x)*j/d,y:last.y+(cell.y-last.y)*j/d},.045,mint);
        last=cell;
      }
      ring(last,.282,.035,mint);disc(last,.48,[.1,1,.84,.62],.48,.083,true);
    }
    const actors=battle?[hero,wolf]:[hero,mara];
    if(!battle&&state.ally)actors.push(state.ally);
    for(const o of actors){
      disc(o,.735,[.012,.02,.045,.75],.58,.056,true);disc(o,.44,[.02,.01,.035,.7],.33,.062,true);
    }
    if(!battle&&state.ally){
      ring(hero,.46,.028,cream);
      ring(state.ally,.445,.032,state.ally.waiting?[.81,.78,.71,.88]:[.63,.91,1,1]);
    }
    if(battle)gl.disable(gl.DEPTH_TEST);
    flush();
    if(battle)gl.enable(gl.DEPTH_TEST);
  }
  // A folded brim and a crooked crown use the adventurer's local coordinate
  // system, so the wizard remains distinct while turning, walking and falling.
  const hat=gl.createBuffer();
  const bands=[
    [1.621,.39,0,[.19,.15,.32]],[1.646,.385,0,[1,.74,.29]],
    [1.666,.37,0,[.45,.37,.86]],[1.71,.263,0,[.26,.2,.57]],
    [1.751,.247,0,[1,.74,.29]],[1.79,.23,0,[.39,.31,.79]],
    [1.97,.126,-.03,[.46,.42,.91]],[2.07,.065,-.12,[.68,.57,.96]],
    [2.105,0,-.24,[.83,.71,1]]
  ];
  for(let i=0;i<16;i++)for(let j=0;j<bands.length-1;j++){
    const light=.8+.22*Math.cos(i*TAU/16);
    for(const [a,b] of [[0,0],[1,0],[1,1],[1,1],[0,1],[0,0]]){
      const [z,r,x]=bands[j+b],theta=(i+a)*TAU/16;
      const c=bands[j][3];
      point(x+r*Math.sin(theta),.02-r*Math.cos(theta),
        z+.03*r*Math.cos(3*theta),[c[0]*light,c[1]*light,c[2]*light,1]);
    }
  }
  const hatCount=cursor/7;
  attr(hat,true);gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,cursor),gl.STATIC_DRAW);cursor=0;attr(geo);
  // A raised, linen-wrapped guard, a red waist sash and a tied topknot.
  // Build this actor once per WebGL context, only when the class is used.
  // The feet and joints use the adventurer's local axes and stride shader.
  let boxer;
  function pugilistMesh(){
    const first=cursor,skin=0xb96c47,hair=0x251f30,navy=0x24344e,cloth=0x394e7a;
    const red=0xce412e,gold=0xffbd51,wrap=0xffefc9,linen=0xbba282;
    // Sweep elliptical cross sections from ankle to head. Offset the
    // centers for a staggered stance and for the bends of the forearms.
    function shape(color,rows,n=10){
      let prev;
      for(const [z,x,y,w,d=w] of rows){
        const next=Array.from({length:n},(_,i)=>[x+w*Math.sin(i*TAU/n),y-d*Math.cos(i*TAU/n),z]);
        if(prev)for(let i=0;i<n;i++){
          const j=(i+1)%n,a=prev[i],b=prev[j],c=next[j],e=next[i];
          const dx=b[0]-a[0]||c[0]-e[0],dy=b[1]-a[1]||c[1]-e[1],dz=e[2]-a[2];
          const nx=dy*dz,ny=-dx*dz,nz=dx*(e[1]-a[1])-dy*(e[0]-a[0]);
          const light=.76+(.16*nx-.2*ny+.31*nz)/(Math.hypot(nx,ny,nz)||1);
          const ink=[(color>>16)*light/255,((color>>8)&255)*light/255,(color&255)*light/255,1];
          for(const v of [a,b,c,c,e,a])point(...v,ink);
        }
        prev=next;
      }
    }
    function round(color,x,y,z,w,d,h,n=8){
      shape(color,[-1,-.72,0,.72,1].map(k=>{
        const radius=Math.sqrt(1-k*k);
        return [z+h*k,x,y,radius*w,radius*d];
      }),n);
    }
    for(const side of [-1,1]){
      const foot=side*.194,step=side*.13;
      shape(0x281f2b,[[0,foot,step-.055,.113,.185],[.065,foot,step-.055,.115,.185],[.115,foot,step-.04,.10,.153]]);
      shape(0x763b30,[[.062,foot,step-.062,.116,.18],[.135,foot,step-.066,.114,.174],
        [.21,foot,step,.095],[.36,foot,step,.101]]);
      shape(gold,[[.238,foot,step,.1],[.273,foot,step,.103]]);
      shape(navy,[[.29,foot,step,.105],[.41,foot,step,.144],[.55,side*.18,step-.05,.143],
        [.74,side*.136,step*.6,.164],[.89,side*.11,0,.12]]);
      shape(red,[[.301,foot,step,.115],[.344,foot,step,.127]]);
      // Sleeveless shoulders feed into elbows held close to the ribs.
      const arm=.36*side,glove=.287*side,lead=side<0?.11:0;
      shape(skin,[[.909,arm,-.162,0],[.978,arm,-.158,.103],
        [1.12,arm,-.036,.133],[1.26,side*.291,-.049,.142],[1.33,side*.255,-.042,0]]);
      round(skin,side*.303,-.054,1.222,.154,.155,.14);
      shape(skin,[[.961,arm,-.164,.093],[1.08,arm,-.254-lead*.36,.113],[1.27,glove,-.32-lead,.093]]);
      for(let i=0;i<5;i++){
        const frac=i/5,x=arm+(glove-arm)*frac,y=-.27-lead*.4-(.062+lead*.6)*frac,z=1.096+i*.037;
        shape(i===3?red:i%2?linen:wrap,[[z,x,y,.114],[z+.04,x-.012*side,y-.017,.11]]);
      }
      const y=-.345-lead,z=1.36+lead*.5;
      round(wrap,glove,y,z,.136,.137,.153,10);
      round(linen,glove-side*.108,y-.044,z-.026,.055,.078,.084);
      for(let i=0;i<3;i++)round(0xfde1ae,glove+side*(i-1)*.061,y-.078,z+.061,.061,.067,.078);
    }
    shape(cloth,[[.76,0,0,.267,.196],[.926,0,0,.216,.164],[1.165,0,-.026,.319,.221],
      [1.267,0,-.042,.288,.196],[1.341,0,-.048,.117,.125]],14);
    shape(red,[[.748,0,0,.286,.206],[.864,0,0,.267,.201],[.924,0,0,.238,.182]],14);
    shape(gold,[[.864,0,0,.27,.203],[.89,0,0,.26,.199]],14);
    round(gold,0,-.20,.836,.088,.033,.067);
    for(const side of [-1,1]){
      shape(gold,[[.939,0,-.176,.018],[1.154,.175*side,-.216,.024],
        [1.253,.2*side,-.189,.025],[1.327,.116*side,-.107,.019]],6);
      shape(red,[[.53,side*.065,.344,.066,.036],[.749,side*.018,.203,.062,.049],[.877,0,.173,.05]],6);
    }
    shape(skin,[[1.286,0,-.04,.123],[1.476,0,-.08,.139]]);
    shape(skin,[[1.345,0,-.143,.083,.087],[1.405,0,-.106,.159,.17],
      [1.538,0,-.077,.213,.211],[1.695,0,-.074,.195,.192],[1.745,0,-.063,0]],14);
    round(0xcc7d50,0,-.281,1.488,.038,.04,.043);
    round(0x562c2d,0,-.263,1.429,.055,.012,.014);
    for(const side of [-1,1]){
      round(skin,.202*side,-.057,1.513,.048,.052,.07);
      round(gold,.219*side,-.081,1.463,.025,.025,.031);
      round(hair,.082*side,-.273,1.527,.024,.017,.035);
      round(hair,.086*side,-.273,1.578,.058,.017,.016);
    }
    shape(hair,[[1.552,0,.008,.211,.176],[1.645,0,-.05,.225,.228],
      [1.756,0,-.04,.189,.183],[1.809,0,.019,.073]],14);
    shape(red,[[1.61,0,-.058,.225,.235],[1.673,0,-.054,.231,.232]],14);
    shape(gold,[[1.77,0,.023,.115],[1.836,0,.038,.096]]);
    round(hair,0,.047,1.896,.145,.144,.128,12);
    const buffer=gl.createBuffer(),count=(cursor-first)/7;
    attr(buffer,true);gl.bufferData(gl.ARRAY_BUFFER,data.subarray(first,cursor),gl.STATIC_DRAW);
    cursor=first;
    return {buffer,count};
  }
  function actor(o,n,kind,t){
    let a=models[n];
    gl.uniform1f(u.type,kind);
    gl.uniform1f(u.stepOffset,o.stepOffset??Math.sin(o.phase||0)*(o.stride||0)*.27);
    gl.uniform4f(u.model,o.x,o.y,Math.cos(o.yaw||0),Math.sin(o.yaw||0));
    gl.uniform4f(u.animation,o.stride||0,t,o.phase||0,o.light??1);
    gl.uniform4f(u.fitActor,o.scale??1,o.z??0,+(o.cls==='wizard'),o.crouch||0);
    if(o.cls==='pugilist'){
      boxer??=pugilistMesh();
      attr(boxer.buffer,true);gl.drawArrays(gl.TRIANGLES,0,boxer.count);attr(geo);
    }else gl.drawArrays(gl.TRIANGLES,a.first-base,a.count);
    if(o.cls==='wizard'){
      attr(hat,true);
      gl.uniform4f(u.fitActor,o.scale??1,o.z??0,0,o.crouch||0);
      gl.drawArrays(gl.TRIANGLES,0,hatCount);attr(geo);
    }
  }
  function begin(cam){
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4f(u.axis,cam.c,cam.s,cam.a,cam.b);
    gl.uniform4f(u.focus,cam.x,cam.y,1/cam.focal,+cam.board);
    gl.uniform4f(u.screen,2*cam.scale/cam.w,2*cam.scale/cam.h,2*cam.ox/cam.w-1,1-2*cam.oy/cam.h);
  }
  function street(cam,state,t){
    cut.update(cam,state);
    gl.uniform1f(u.type,0);
    for(let m of sets){
      if(hidden.has(m.name))continue;
      const [xl,yl,zl,xh,yh,zh]=m.bounds;
      let dx=(xl+xh)*.5-cam.x,dy=(yl+yh)*.5-cam.y;
      let r=(Math.abs(cam.c)*(xh-xl)+Math.abs(cam.s)*(yh-yl))*.5;
      if(Math.abs(cam.c*dx+cam.s*dy)-r>cam.w/cam.scale*1.2)continue;
      gl.drawArrays(gl.TRIANGLES,m.first,m.count);
    }
    if(hidden.size){
      attr(caps,true);gl.uniform1f(u.type,-1);
      for(const name of hidden){
        const cap=cut.masonry[name];
        if(cap)gl.drawArrays(gl.TRIANGLES,cap.first,cap.count);
      }
      attr(geo);
    }
    // Thin additive light bloom, drawn as camera-facing gradients at each wick.
    if(!cam.board){
      for(const [i,[x,y,z]] of meta.lights.entries()){
        const f=-(x-cam.x)*cam.s+(y-cam.y)*cam.c;
        const side=(x-cam.x)*cam.c+(y-cam.y)*cam.s;
        if(f<-6||Math.abs(side)>cam.w/cam.scale*.7+1 || hidden.has(cut.lampOwners[i]))continue;
        let glow=[1,.53,.135,.36+.03*Math.sin(i+t*4.9)],zero=[1,.37,.04,0];
        const a=x+.28*cam.s*cam.b,b=y-.28*cam.c*cam.b,h=z+.28*cam.a;
        for(let j=0;j<16;j++){
          point(a,b,h,glow);
          for(let k=j;k<=j+1;k++){
            let side=.89*Math.cos(TAU*k/16),up=.89*Math.sin(TAU*k/16);
            point(a+side*cam.c-up*cam.a*cam.s,b+side*cam.s+up*cam.a*cam.c,h+up*cam.b,zero);
          }
        }
      }
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE);flush();gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    }
  }
  function draw(cam,state,t){
    prepareGeometry(true);
    begin(cam);
    street(cam,state,t);
    guide(cam,state,t);
    actor(state.hero,'hero',2,t);
    if(!cam.board){
      actor(state.mara,'baker',3,t);
      if(state.ally)actor(state.ally,'hero',2,t);
    }else actor(state.wolf,'wolf',4,t);
  }
  // Outdoor encounters and interiors share the same rig, projection and
  // shading. Keep one static geometry buffer across camera moves and turns.
  const stageBuffer=gl.createBuffer(),armorBuffer=gl.createBuffer();
  let armorData;
  let loaded;
  function drawStage(cam,t,{geometry,armor,actors=[],backdrop=false,guide:marks,cells=[],rotor}){
    prepareGeometry(backdrop);
    gl.clearColor(.031,.078,.125,1);
    begin(cam);
    if(backdrop)street(cam,{hero:{x:0,y:0},battle:{cells}},t);
    if(geometry?.length){
      attr(stageBuffer,true);
      // SquareSurface exposes immutable views of one room. A cutaway
      // can draw a shorter range from the same starting byte. Keep the
      // largest uploaded range until a different stage replaces it.
      const resident=loaded===geometry||(loaded instanceof Float32Array&&geometry instanceof Float32Array&&
        loaded.buffer===geometry.buffer&&loaded.byteOffset===geometry.byteOffset&&
        loaded.byteLength>=geometry.byteLength);
      if(!resident){
        gl.bufferData(gl.ARRAY_BUFFER,geometry,gl.STATIC_DRAW);
        loaded=geometry;
      }
      gl.uniform1f(u.type,-1);
      gl.drawArrays(gl.TRIANGLES,0,rotor?.first??geometry.length/7);
      if(rotor){
        // The turning paddles are the final range of the cached mesh.
        const a=t*rotor.speed;
        gl.uniform4f(u.model,rotor.x,rotor.z,Math.cos(a),Math.sin(a));
        gl.uniform1f(u.type,-2);
        gl.drawArrays(gl.TRIANGLES,rotor.first,geometry.length/7-rotor.first);
      }
      attr(geo);
    }
    if(armor?.length){
      attr(armorBuffer,true);
      if(armorData!==armor){
        if(armorData?.byteLength===armor.byteLength)gl.bufferSubData(gl.ARRAY_BUFFER,0,armor);
        else gl.bufferData(gl.ARRAY_BUFFER,armor,gl.DYNAMIC_DRAW);
        armorData=armor;
      }
      gl.uniform1f(u.type,-1);
      gl.drawArrays(gl.TRIANGLES,0,armor.length/7);
      attr(geo);
    }
    if(marks){
      marks({point,line,disc,ring,tile});
      flush();
    }
    for(const o of actors){
      if(o.cls==='wolf')actor(o,'wolf',4,t);
      else if(o.cls==='baker')actor(o,'baker',3,t);
      else actor(o,'hero',2,t);
    }
  }
  return {canvas,draw,drawStage,lights:meta.lights,hidden};
}
