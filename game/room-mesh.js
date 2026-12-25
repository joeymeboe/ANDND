// Disposable display data. Only a current, reader-approved orbit supplies
// geometry. A remembered cell, asset index or portal is never an input.
const RoomMesh=(()=>{
 'use strict';
 const cache=new Map(),maxBytes=8*1024*1024,maxEntries=12,maxCapture=4*1024*1024;
 let bytes=0,hits=0,builds=0,captures=0,evictions=0;
 const check=ok=>{if(!ok)throw TypeError('Invalid room mesh')};
 const finite=x=>Number.isFinite(x)&&Math.abs(x)<=512;
 const grid=x=>finite(x)&&Number.isInteger(x);
 const index=(x,n)=>Number.isInteger(x)&&x>=0&&x<n;
 const list=(a,min,max)=>Array.isArray(a)&&a.length>=min&&a.length<=max;
 const dense=a=>{
   for(let i=0;i<a.length;i++)if(!Object.hasOwn(a,i))return false;
   return true;
 };
 const row=(a,n)=>Array.isArray(a)&&a.length===n&&dense(a);
 const at=(x,y)=>x*2048+y;
 function offset(f){
   const p=f==null?[0,0]:f.offset;
   check(list(p,2,2)&&grid(p[0])&&grid(p[1]));
   return p;
 }

 // Compact comparison record. Numeric lengths make array boundaries
 // unambiguous. A hash hit alone never authorizes a different mesh.
 function identity(o,f){
   check(o?.v===1&&list(o.xyz,3,12000)&&list(o.rgb,1,256)&&list(o.tri,1,20000)&&
     list(o.cuts,0,1024)&&list(o.lights,0,32));
   const [dx,dy]=offset(f),{xyz,rgb,tri,cuts,lights}=o;
   check(dense(xyz)&&dense(rgb)&&dense(tri)&&dense(cuts)&&dense(lights));
   const values=new Float64Array(8+xyz.length*3+rgb.length*3+tri.length*5+cuts.length*2+lights.length*5);
   values.set([o.v,dx,dy,xyz.length,rgb.length,tri.length,cuts.length,lights.length]);
   let i=8;
   for(const p of xyz){
     check(row(p,3)&&finite(p[0])&&finite(p[1])&&finite(p[2]));
     values[i++]=p[0];values[i++]=p[1];values[i++]=p[2];
   }
   for(const p of rgb){
     check(row(p,3)&&index(p[0],256)&&index(p[1],256)&&index(p[2],256));
     values[i++]=p[0];values[i++]=p[1];values[i++]=p[2];
   }
   for(const p of tri){
     check(row(p,5)&&index(p[0],xyz.length)&&index(p[1],xyz.length)&&index(p[2],xyz.length)&&
       index(p[3],rgb.length)&&(p[4]===-1||index(p[4],cuts.length)));
     values[i++]=p[0];values[i++]=p[1];values[i++]=p[2];values[i++]=p[3];values[i++]=p[4];
   }
   for(const p of cuts){
     check(row(p,2)&&finite(p[0])&&finite(p[1])&&Math.hypot(p[0],p[1])>=1e-8);
     values[i++]=p[0];values[i++]=p[1];
   }
   for(const p of lights){
     check(row(p,5)&&finite(p[0])&&finite(p[1])&&finite(p[2])&&Number.isFinite(p[3])&&
       p[3]>0&&p[3]<=1024&&(p[4]===0||p[4]===1));
     values[i++]=p[0];values[i++]=p[1];values[i++]=p[2];values[i++]=p[3];values[i++]=p[4];
   }
   const words=new Uint32Array(values.buffer);
   return {words,key:'m1-'+checksum(words)};
 }
 function checksum(words){
   let a=0x811c9dc5,b=0x9747b28c;
   for(let i=0;i<words.length;i++){
     a=Math.imul(a^words[i],16777619);
     b=Math.imul(b^words[i],0x9e3779b1);
     b=(b<<13)|(b>>>19);
   }
   return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
 }
 function same(a,b){
   if(a.length!==b.length)return false;
   for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
   return true;
 }
 function key(o,f){return identity(o,f).key}

 // A snapshot and its display often share an input. Check every value
 // against the last matching packed record, including the floor offset.
 // Never trust a mutable reply by object identity or by room name.
 function match(o,f,entries=cache.values()){
   if(o?.v!==1)return;
   const [x,y]=offset(f),sets=[o.xyz,o.rgb,o.tri,o.cuts,o.lights];
   if(!sets.every(Array.isArray))return;
   let candidate;
   for(const entry of entries){
     const a=entry.values;
     if(Object.is(x,a[1])&&Object.is(y,a[2])&&sets.every((s,i)=>s.length===a[i+3]))candidate=entry;
   }
   if(!candidate)return;
   const widths=[3,3,5,2,5],a=candidate.values;
   let k=8;
   for(let i=0;i<sets.length;i++){
     const set=sets[i],n=widths[i];
     for(let j=0;j<set.length;j++){
       const p=set[j];
       if(!Object.hasOwn(set,j)||!row(p,n))return;
       for(let t=0;t<n;t++)if(!Object.is(a[k++],p[t]))return;
     }
   }
   return candidate;
 }

 // Same lighting as RoomOrbit. Bake it once before splitting, so a clipped
 // edge interpolates the original colors and poses do not affect the light.
 const unit=(x,y,z)=>{
   const r=Math.sqrt(x*x+y*y+z*z);
   return r>1e-10?[x/r,y/r,z/r]:[0,0,1];
 };
 const sun=unit(-.36,-.48,.8);
 function build(o,f,key){
   const [dx,dy]=offset(f);
   const xyz=o.xyz.map(p=>Object.freeze([p[0]+dx,p[1]+dy,p[2]]));
   const normals=o.cuts.map(([x,y])=>Object.freeze(unit(x,y,0)));
   const lights=o.lights.map(([x,y,z,r,warm])=>[x+dx,y+dy,z,r,warm]);
   const groups=[],data=new Float32Array(o.tri.length*18);
   let j=0,last;
   for(let i=0;i<o.tri.length;i++){
     const tri=o.tri[i],a=xyz[tri[0]],b=xyz[tri[1]],d=xyz[tri[2]],base=o.rgb[tri[3]];
     const normal=normals[tri[4]]??null,plane=normal?a[0]*normal[0]+a[1]*normal[1]:0;
     if(!last||last.normal!==normal||last.plane!==plane){
       last={first:j/6,count:0,normal,plane};groups.push(last);
     }
     last.count+=3;
     const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],s=d[0]-a[0],t=d[1]-a[1],h=d[2]-a[2];
     const n=unit(v*h-w*t,w*s-u*h,u*t-v*s),nx=n[0],ny=n[1],nz=n[2];
     const ambient=.45+.40*Math.abs(nx*sun[0]+ny*sun[1]+nz*sun[2]);
     for(let k=0;k<3;k++){
       const p=xyz[tri[k]];
       let r=ambient,g=ambient,blue=ambient*1.04;
       for(let m=0;m<lights.length;m++){
         const l=lights[m],x=l[0]-p[0],y=l[1]-p[1],z=l[2]-p[2],squared=x*x+y*y+z*z;
         if(squared>=l[3]*l[3])continue;
         const distance=Math.sqrt(squared);
         const dot=distance>1e-10?(nx*x+ny*y+nz*z)/distance:nz;
         const light=(1-distance/l[3])**2*(.25+.75*Math.abs(dot))*.9;
         r+=(l[4]?1:.52)*light;g+=(l[4] ? .66 : .72)*light;blue+=(l[4] ? .31 : 1)*light;
       }
       data[j++]=p[0];data[j++]=p[1];data[j++]=p[2];
       data[j++]=Math.min(1,base[0]/255*r);
       data[j++]=Math.min(1,base[1]/255*g);
       data[j++]=Math.min(1,base[2]/255*blue);
     }
   }
   for(const group of groups)Object.freeze(group);
   return Object.freeze({key,xyz:Object.freeze(xyz),data,groups:Object.freeze(groups)});
 }
 function remove(id){
   const entry=cache.get(id);
   if(entry){cache.delete(id);bytes-=entry.bytes;}
 }
 function retain(entry){
   const id=entry.mesh.key;
   remove(id);
   if(entry.bytes>maxBytes)return;
   // Clipped copies can be regenerated by the observation worker. Avoid
   // evicting a ready live room on the return path to keep a second copy.
   if(cache.size>=maxEntries){remove(cache.keys().next().value);evictions++}
   if(bytes+entry.bytes>maxBytes){
     for(const older of cache.values()){
       if(!older.tiles)continue;
       bytes-=older.bytes-older.baseBytes;
       older.bytes=older.baseBytes;
       older.tiles=older.pins=null;
       if(bytes+entry.bytes<=maxBytes)break;
     }
     if(bytes+entry.bytes>maxBytes&&entry.tiles){
       entry.bytes=entry.baseBytes;
       entry.tiles=entry.pins=null;
     }
   }
   while(bytes+entry.bytes>maxBytes){
     remove(cache.keys().next().value);evictions++;
   }
   cache.set(id,entry);bytes+=entry.bytes;
 }
 function fingerprint(data){
   return data.byteLength?checksum(new Uint32Array(data.buffer,data.byteOffset,data.length)):null;
 }
 function resolve(o,f){
   const matched=match(o,f);
   const {words,key}=matched?{words:matched.words,key:matched.mesh.key}:identity(o,f);
   const prior=cache.get(key);
   if(prior&&(matched||same(prior.words,words))&&prior.check===fingerprint(prior.mesh.data)){
     hits++;cache.delete(key);cache.set(key,prior);return prior;
   }
   const mesh=build(o,f,key);
   builds++;
   const entry={mesh,words,values:new Float64Array(words.buffer),check:fingerprint(mesh.data),
     bytes:words.byteLength+mesh.data.byteLength+mesh.xyz.length*96+mesh.groups.length*128};
   retain(entry);
   return entry;
 }
 function prepare(o,f){return resolve(o,f).mesh}
 // Streamed meshes have their own short camera-local lifetime. Use identical
 // validation and lighting without displacing persistent room snapshots.
 function transient(o,f){return build(o,f,key(o,f))}
 // The signed helper can bake a prospective mesh. Only a matching,
 // committed reader reply can deliver it. Check the complete input,
 // restore immutability after cloning and retain existing clipped tiles.
 function bake(o,f){
   const {words,mesh,bytes,check}=resolve(o,f);
   return {words,mesh,bytes,check};
 }
 const arrivals=new WeakSet();
 function prime({orbit:o,floor:f},entry){
   if(!entry||!o||!f||match(o,f))return;
   const {words,mesh}=entry;
   entry.values=new Float64Array(words.buffer);
   if(!match(o,f,[entry])||entry.check!==fingerprint(mesh.data))return;
   for(const p of mesh.xyz)Object.freeze(p);
   for(const g of mesh.groups){
     if(g.normal)Object.freeze(g.normal);
     Object.freeze(g);
   }
   Object.freeze(mesh.xyz);Object.freeze(mesh.groups);Object.freeze(mesh);
   retain(entry);
   arrivals.add(o);
 }

 // Clip on XY only. Interpolate Z and all three baked color channels.
 function clip(poly,axis,edge,sign){
   const out=[];
   let a=poly[poly.length-1];
   for(const b of poly){
     const u=sign*(a[axis]-edge),v=sign*(b[axis]-edge);
     if(u*v<0){
       const t=u/(u-v),p=new Array(6);
       for(let i=0;i<6;i++)p[i]=i===axis?edge:a[i]+t*(b[i]-a[i]);
       out.push(p);
     }
     if(v>=0)out.push(b);
     a=b;
   }
   return out;
 }
 function split({data,groups}){
   const tiles=new Map();
   let visits=0,total=0;
   function pass(witness){
     for(const group of groups){
       if(witness&&group.normal)continue;
       const end=(group.first+group.count)*6;
       for(let j=group.first*6;j<end;j+=18){
         const x0=data[j],y0=data[j+1],x1=data[j+6],y1=data[j+7],x2=data[j+12],y2=data[j+13];
         // The furnished reader emits positive-winding floor planks and
         // earth at Z=0. Wall bottoms wind backwards and can overhang.
         if(witness&&(data[j+2]||data[j+8]||data[j+14]||
            (x1-x0)*(y2-y0)<=(x2-x0)*(y1-y0)))continue;
         const l=Math.min(x0,x1,x2),r=Math.max(x0,x1,x2);
         const t=Math.min(y0,y1,y2),b=Math.max(y0,y1,y2);
         const left=Math.floor(l),top=Math.floor(t),right=Math.max(left+1,Math.ceil(r)),bottom=Math.max(top+1,Math.ceil(b));
         check((visits+=(right-left)*(bottom-top))<=160000);
         let tri;
         for(let column=left;column<right;column++)for(let row=top;row<bottom;row++){
           let x=column,y=row;
           // A vertical face exactly on a grid plane belongs to one side.
           if(l===r&&l===x&&!tiles.has(at(x,y)))x--;
           if(t===b&&t===y&&!tiles.has(at(x,y)))y--;
           const id=at(x,y);
           let tile=tiles.get(id);
           if(!witness&&!tile)continue;
           const whole=l>=x&&r<=x+1&&t>=y&&b<=y+1;
           let poly;
           if(!whole){
             tri??=[data.subarray(j,j+6),data.subarray(j+6,j+12),data.subarray(j+12,j+18)];
             poly=tri;
             if(l<x)poly=clip(poly,0,x,1);
             if(r>x+1)poly=clip(poly,0,x+1,-1);
             if(t<y)poly=clip(poly,1,y,1);
             if(b>y+1)poly=clip(poly,1,y+1,-1);
             if(poly.length<3)continue;
           }
           if(witness){
             if(!tile){
               check(tiles.size<1024&&grid(x)&&grid(y));
               tiles.set(id,{x,y,data:new Float32Array(144),length:0,cuts:[]});
             }
             continue;
           }
           // Append into typed chunks. Avoid a second, boxed copy of
           // every vertex while clipping the den after the first paint.
           const start=tile.length,n=whole?18:18*(poly.length-2);
           total+=n*4;
           check(total<=maxCapture);
           tile.length+=n;
           if(tile.length>tile.data.length){
             const grown=new Float32Array(Math.max(tile.length,2*tile.data.length));
             grown.set(tile.data);tile.data=grown;
           }
           if(whole){
             for(let k=0;k<18;k++)tile.data[start+k]=data[j+k];
           }else{
             for(let i=2,pos=start;i<poly.length;i++,pos+=18){
               tile.data.set(poly[0],pos);tile.data.set(poly[i-1],pos+6);tile.data.set(poly[i],pos+12);
             }
           }
           if(group.normal){
             const a=tile.cuts,k=a.length-5,[nx,ny]=group.normal;
             if(k>=0&&a[k]+a[k+1]===start/6&&a[k+2]===nx&&a[k+3]===ny&&a[k+4]===group.plane){
               a[k+1]+=n/6;
             }else{a.push(start/6,n/6,nx,ny,group.plane);total+=20}
           }
           check(total<=maxCapture);
         }
       }
     }
   }
   pass(true);pass(false);
   return Array.from(tiles.values(),({x,y,data,cuts,length})=>Object.freeze({x,y,data:data.slice(0,length),
     ...(cuts.length?{cuts:new Float32Array(cuts)}:{})}));
 }
 if(typeof WorkerGlobalScope!=='undefined'&&globalThis instanceof WorkerGlobalScope&&
    globalThis.name==='andnd-room-clips-1'){
   globalThis.onmessage=({data:mesh})=>{
     try{
       const rows=split(mesh);
       postMessage(rows,rows.flatMap(t=>t.cuts?[t.data.buffer,t.cuts.buffer]:[t.data.buffer]));
     }catch{postMessage([])}
   };
 }
 let clipper=null;
 // The memory journal serializes captures. A fallback can always recover
 // from the original immutable buffer, which stays available for display.
 function background(mesh){
   return new Promise((resolve,reject)=>{
     const worker=clipper??=new Worker('/house-worker.js',{name:'andnd-room-clips-1'});
     const timer=setTimeout(fail,2000);
     function fail(){
       clearTimeout(timer);worker.terminate();
       if(clipper===worker)clipper=null;
       reject(Error('Clip worker unavailable'));
     }
     worker.onerror=worker.onmessageerror=fail;
     worker.onmessage=({data})=>{
       clearTimeout(timer);
       worker.onmessage=worker.onmessageerror=worker.onerror=null;
       resolve(data);
     };
     try{worker.postMessage({data:mesh.data,groups:mesh.groups})}catch{fail()}
   });
 }
 function captureEntry(entry,asyncClip=false){
   try{
     if(entry.tiles&&entry.tiles.every((t,i)=>fingerprint(t.data)===entry.pins[2*i]&&
       (!t.cuts||fingerprint(t.cuts)===entry.pins[2*i+1])))return entry.tiles;
     if(asyncClip&&globalThis.Worker&&globalThis.location?.origin==='https://appassets.androidplatform.net')
       return background(entry.mesh).then(rows=>storeTiles(entry,rows.map(Object.freeze))).catch(()=>captureEntry(entry));
     return storeTiles(entry,split(entry.mesh));
   }catch{return []}
 }
 function storeTiles(entry,tiles){
     Object.freeze(tiles);
     captures++;
     let size=entry.baseBytes??entry.bytes;
     for(const t of tiles)size+=t.data.byteLength+(t.cuts?.byteLength??0)+256;
     // A late observation can commit its own witnessed bytes. Never
     // resurrect a cleared, superseded or evicted renderer entry for it.
     if(size<=maxBytes&&cache.get(entry.mesh.key)===entry){
       remove(entry.mesh.key);
       entry.tiles=tiles;
       entry.pins=tiles.flatMap(t=>[fingerprint(t.data),t.cuts&&fingerprint(t.cuts)]);
       entry.baseBytes??=entry.bytes;
       entry.bytes=size;
       retain(entry);
     }
     return tiles;
 }
 // Pin the accepted static buffer now. Its potentially expensive clipping
 // can then run after first paint without referring back to a live view.
 function snapshot(o,f,asyncClip=false){
   if(f)try{
     const entry=resolve(o,f);
     const split=()=>entry.check===fingerprint(entry.mesh.data)?captureEntry(entry,asyncClip):[];
     // Opaque lifetime of this exact checked input. It grants no pixels
     // and remains distinct after mutation, eviction, or cache clear.
     split.identity=entry.identity??=Object.freeze({});
     return split;
   }catch{}
   return ()=>[];
 }
 function capture(o,f){
   if(f)try{return captureEntry(resolve(o,f))}catch{}
   return [];
 }
 function clear(){cache.clear();bytes=0}
 function stats(){return {maxBytes,maxEntries,maxCapture,bytes,entries:cache.size,hits,builds,captures,evictions}}
 return Object.freeze({key,prepare,transient,capture,snapshot,clear,stats,bake,prime,fresh:o=>arrivals.has(o)});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoomMesh;
