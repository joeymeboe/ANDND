'use strict';
// Desktop only. Input is one actor's current, already witnessed room. The
// renderer has no catalog, pathfinder, next room, save or command capability.
const {crc32,deflateSync}=require('node:zlib');
const {shapes}=require('./room-art31.cjs');
const {raster}=require('./room-preview31.cjs');
const {file}=require('./reply-limits.cjs');
const height=276,key=p=>p.q+','+p.r;
function check(ok){if(!ok)throw Error('Room surface unavailable')}
function fields(o,keys){
 check(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k)));
}
function coordinate(p,extra=[]){
 fields(p,['q','r',...extra]);
 check([p.q,p.r].every(v=>Number.isInteger(v)&&Math.abs(v)<=8192));
}
function admit(input){
 fields(input,['width','actor','cells','portals']);
 const {width,actor,cells,portals}=input;
 check(width===320||width===390);coordinate(actor);
 check(Array.isArray(cells)&&cells.length&&cells.length<=4096);
 check(Array.isArray(portals)&&portals.length<=64);
 const tiles=new Map(),index=new Map(),ids=new Set(),targets=new Map(),points=[],shared=new Set();
 for(const c of cells){
   coordinate(c,['wall']);
   check((c.wall===undefined||typeof c.wall==='boolean')&&!tiles.has(key(c)));
   tiles.set(key(c),c);
 }
 function at(p){
   const id=key(p),cell=tiles.get(id);check(cell&&!cell.wall);
   if(!index.has(id)){index.set(id,points.length);points.push(cell)}
   return index.get(id);
 }
 at(actor);
 let count=0;
 const text=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[\0-\x1f\x7f]/.test(s);
 const exits=[];
 for(const p of portals){
   coordinate(p,['id','label','steps','kind']);
   check(text(p.id,128)&&text(p.label,256)&&['door','up','down'].includes(p.kind));
   check(!ids.has(p.id));
   ids.add(p.id);
   if(targets.has(key(p))){
     shared.add(at(p));
     if(targets.get(key(p))!==p.kind)targets.set(key(p),'shared');
   }else targets.set(key(p),p.kind);
   check(Array.isArray(p.steps)&&(count+=p.steps.length)<=4096);
   let prev=actor;
   const steps=[],seen=new Set([key(actor)]);
   for(const step of p.steps){
     coordinate(step);
     check(!seen.has(key(step))&&Math.abs(step.q-prev.q)+Math.abs(step.r-prev.r)===1);
     seen.add(key(step));prev=step;
     steps.push({actor:0,point:at(step)});
   }
   check(key(prev)===key(p));
   exits.push({choice:p.id,label:p.label,available:true,steps,at:at(p)});
 }
 for(const [i,p] of exits.entries())p.point=points.length+i;
 return {width,actor,cells,targets,points,exits,shared};
}

// Original cutaway tiles. The brass edges, wood grain, masonry courses and
// raised exit emblems are scenic finishes, never extra cells or path steps.
function terrain({cells,targets,actor},scale){
 const mesh={faces:[]},{box,form,poly}=shapes(mesh);
 for(const {q,r,wall} of cells){
   const x=q-actor.q,y=r-actor.r;
   const block=(u,v,z,w,d,h,m)=>box(x+u,y+v,z,w,d,h,m,'tile');
   const ring=(half,z)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[x+i*half,y+j*half,z]);
   const slab=(a,b,z,h,m)=>form(ring(a,z),ring(b,z+h),m,'tile');
   slab(.47,.49,-.31,.19,'lead');
   slab(.49,.49,-.12,.09,'stone');
   slab(.49,.46,-.03,.03,'inlay');
   if(wall){
     block(0,0,0,.935,.935,.48,'slate');
     for(const [i,z] of [.01,.25].entries()){
       const shade=i?'stone':'slab';
       const split=i?.575:.38;
       block((split-1)/2,0,z,split-.025,.97,.215,shade);
       block(split/2,0,z,.975-split,.97,.215,shade);
     }
     slab(.49,.425,.48,.09,'plaster');
     block(0,0,.57,.715,.715,.008,'stone');
     continue;
   }
   const kind=targets.get(q+','+r);
   if(kind){
     block(0,0,.001,.89,.89,.018,'velvet');
     if(kind==='door'){
       // A door glyph on the known tile. No inferred off-board threshold.
       block(0,0,.02,.62,.72,.018,'inlay');
       block(0,.04,.04,.47,.64,.012,'walnut');
       for(const dx of [-.13,.13])block(dx,.04,.053,.19,.55,.01,'plank');
       block(.105,.06,.064,.079,.079,.02,'glass');
     }else if(kind!=='shared'){
       const dir=kind==='up'?1:-1;
       for(let i=0;i<4;i++){
         const v=(1.5-i)*.17*dir,z=.04+i*.046;
         block(0,v,.02,.62,.167,z,'slate');
         block(0,v,z+.02,.615,.135,.008,'plaster');
       }
       poly([[x-.15,y-.34*dir,.23],[x,y-.44*dir,.23],[x+.15,y-.34*dir,.23]],'threshold','stair');
     }
   }else{
     block(0,0,0,.925,.925,.008,'oak');
     const grain=Math.abs(x+2*y)%3,boards=scale>=19?3:1,d=.9/boards;
     for(let i=0;i<boards;i++){
       const v=(i+.5)*d-.45,mat=['plank','floor','wood'][(i+grain)%3];
       block(0,v,.009,.89,d-.018,.009,mat);
       if(scale>=38)block(((grain+i)%3-1)*.18,v-.06,.019,.36,.016,.002,'walnut');
     }
   }
 }
 return mesh;
}

// Fit the union of the two rotated footprints about the observed actor.
// The actor stays on the same pixel and both views share one scale.
function cameras({width,actor,cells}){
 const pitch=.91,s=Math.sin(pitch),c=Math.cos(pitch);
 const transforms=[.43,-.32].map(angle=>{
   const cs=Math.cos(angle),sn=Math.sin(angle);
   return ([x,y,z])=>{
     const v=x*sn+y*cs;
     return [x*cs-y*sn,v*s-z*c,v*c+z*s];
   };
 });
 let l=0,r=0,t=0,b=0;
 for(const turn of transforms)for(const p of cells){
   const [x,y]=turn([p.q-actor.q,p.r-actor.r,0]);
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y-(p.wall?.58:.25)*c);b=Math.max(b,y+.31*c);
 }
 const scale=Math.min(78,(width-40)/(r-l+1.36),(height-40)/(b-t+1.36*s));
 check(scale>=5);
 const base=[(width-(r+l)*scale)/2,(height-(t+b)*scale)/2];
 return {scale,views:transforms.map(turn=>v=>{
   const [x,y,z]=turn(v);
   return [base[0]+x*scale,base[1]+y*scale,z];
 })};
}

// Reserve the tile center for a manual approach. A short leader attaches
// each numbered crossing target to its own tile in either camera angle.
function markers({width,exits},points){
 const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const landings=exits.map(e=>points[e.at]),badges=[];
 for(const [i,p] of landings.entries()){
   check(landings.slice(0,i).every(other=>p===other||gap(p,other)>=15));
   let best,least=Infinity;
   for(const d of [52,64,80,98])for(let j=0;j<16;j++){
     const a=j*Math.PI/8,v=[Math.round(p[0]+d*Math.sin(a)),Math.round(p[1]-d*Math.cos(a))];
     if(v[0]<25||v[0]>width-25||v[1]<25||v[1]>height-25)continue;
     if(landings.some(x=>gap(x,v)<50)||badges.some(x=>gap(x,v)<50))continue;
     const clearance=Math.min(52,...points.map(x=>gap(x,v)));
     if(clearance<20)continue;
     const cost=d-.3*clearance+.12*(v[1]-p[1]);
     if(cost<least){least=cost;best=v}
   }
   check(best);badges.push(best);
 }
 return badges;
}

function png(width,pixels){
 const chunk=(tag,data)=>{
   const result=Buffer.alloc(12+data.length);
   result.writeUInt32BE(data.length);result.write(tag,4,4,'ascii');data.copy(result,8);
   result.writeUInt32BE(crc32(result.subarray(4,-4)),8+data.length);
   return result;
 };
 const header=Buffer.alloc(13);
 header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=2;
 return 'data:image/png;base64,'+Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
   chunk('IHDR',header),chunk('IDAT',deflateSync(pixels,{level:6})),chunk('IEND',Buffer.alloc(0))]).toString('base64');
}

function render(model,mesh,project){
 const {width,actor,points:tiles,exits}=model;
 const points=tiles.map(c=>project([c.q-actor.q,c.r-actor.r,.04]).slice(0,2).map(n=>Math.round(n*100)/100));
 points.push(...markers(model,points));
 const double=v=>{const [x,y,z]=project(v);return [x*2,y*2,z]};
 const {pixels,depth}=raster(mesh,{width:width*2,height:height*2,project:double});
 const data=Buffer.alloc((width*3+1)*height);
 // Two samples along each axis soften the projected stone and timber edges.
 for(let y=0,k=0;y<height;y++){
   k++;
   for(let x=0;x<width;x++){
     const i=2*x+4*width*y,j=i+2*width;
     if(depth[i]===-Infinity&&depth[j]===-Infinity&&depth[i+1]===-Infinity&&depth[j+1]===-Infinity){
       const shadow=y>8&&depth[i-32*width]!==-Infinity;
       const value=shadow?0:Math.max(2,13-Math.floor(10*((x/width-.5)**2+(y/height-.4)**2)*2));
       data[k++]=6+value;data[k++]=15+value*2;data[k++]=22+value*2;
     }else for(let channel=0;channel<3;channel++){
       const u=4*i+channel,v=4*j+channel;
       data[k++]=(pixels[u]+pixels[u+4]+pixels[v]+pixels[v+4]+2)>>2;
     }
   }
 }
 for(const e of exits){
   const [x,y]=points[e.at],[u,v]=points[e.point],d=Math.hypot(u-x,v-y);
   for(let j=8;j<d;j+=.5){
     const a=Math.round(x+(u-x)*j/d),b=Math.round(y+(v-y)*j/d);
     const offset=b*(width*3+1)+1+a*3;
     data.writeUIntBE(0x102532,offset-3,3);data.writeUIntBE(0x102532,offset+3,3);
     data.writeUIntBE(0xb1f7de,offset,3);
   }
 }
 return {image:png(width,data),points};
}
function frame(input,orbit=false,limits=file){
 try{
   const model=admit(input),{width,exits}=model;
   const camera=cameras(model),mesh=terrain(model,camera.scale);
   const views=camera.views.map(project=>render(model,mesh,project));
   const result={width,height,actors:[0],views,portals:exits};
   if(orbit===true)require('./room-orbit.cjs').tiles(result,model,mesh,limits);
   // The reader's choice is unambiguous only at the numbered marker or
   // matching label when several exits share one approach.
   for(const e of exits)if(model.shared.has(e.at))e.at=null;
   check(Buffer.byteLength(JSON.stringify(result))<=limits.frame);
   return result;
 }catch{return null}
}
module.exports={frame};
