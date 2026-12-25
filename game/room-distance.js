// Squared-off world sections remain independent of visibility and command state.
// Reserve nearby geometry for the lens, selected route and visible actors.
const RoomDistance=(()=>{
 'use strict';
 let bands=[10,25,50],revision=1;
 function set(values){
   if(!Array.isArray(values)||values.length!==3||!values.every((v,i)=>Number.isFinite(v)&&v>(values[i-1]??0)))return false;
   if(values.some((v,i)=>v!==bands[i])){bands=values.slice();revision++}
   return true;
 }
 function level(d,prior){
   // Keep an existing detail tier across small camera jitter.
   if(prior!=null&&d>=((bands[prior-1]||0)-.55)&&d<=bands[prior]+.55)return prior;
   return d<=bands[0]?0:d<=bands[1]?1:d<=bands[2]?2:3;
 }
 function stream(chunks,offset,prepare,release){
   const items=chunks.map(c=>({c,center:c.min.map((v,i)=>(v+c.max[i])/2+offset[i]),radius:c.min.map((v,i)=>(c.max[i]-v)/2)}));
   const cache=new Map();
   // Sampled outdoor ground is aligned to a regular grid. Keep a separate
   // index so a route can warm its ground without drawing it or building
   // all the nearby facades, even under a stationary free camera.
   const ground=new Map();
   let size=0,requested=new Set(),reserved=0;
   for(const q of items)if(q.c.kind==='countryside'){
     size=q.c.max[0]-q.c.min[0];
     ground.set(q.c.min.slice(0,2).join(),q);
   }
   function reserve(points){
     if(!size)return false;
     const next=new Set();
     for(const [x,y] of points){
       const q=ground.get([Math.floor((x-offset[0])/size)*size,Math.floor((y-offset[1])/size)*size].join());
       if(q)next.add(q);
     }
     if(next.size===requested.size&&[...next].every(q=>requested.has(q)))return false;
     requested=next;return true;
   }
   let heading=[0,0,0],last=null,evicted=0,builds=0,visible=0,warm=0,culled=0,tiers=[0,0,0],warmHits=0;
   const drop=k=>{release(cache.get(k).mesh);cache.delete(k);evicted++};
   function update(eye,right,up,w,h,scale){
     const rows=[],keep=new Set(),priorBuilds=builds;
     const delta=eye.map((v,i)=>last?v-last[i]:0),length=Math.hypot(...delta);
     // Keep a small trailing window through a stop or immediate reversal.
     // Orthographic pans and turns can change the lens without a step.
     if(length>1e-5)heading=delta.map(v=>v*4/length);
     const ahead=heading;
     last=eye.slice();reserved=0;warm=0;culled=0;tiers=[0,0,0];
     for(const q of items){
       const {c,center,radius}=q;
       const d=center.map((v,i)=>v-eye[i]);
       const overlaps=(axis,size,shift=0,margin=1/scale)=>{
         let diff=0,ext=0;
         for(let i=0;i<3;i++){
           diff+=axis[i]*(d[i]-shift*ahead[i]);
           ext+=Math.abs(axis[i])*radius[i];
         }
         return Math.abs(diff)<=size/(scale*2)+ext+margin;
       };
       const distance=Math.hypot(...d.map((v,i)=>Math.max(0,Math.abs(v)-radius[i])));
       let row=cache.get(q);
       const tier=level(distance,row?.tier);
       const inView=tier<3&&overlaps(right,w)&&overlaps(up,h);
       let routeOnly=false;
       if(!inView){
         culled++;

         const warmAt=shift=>overlaps(right,w,shift,2)&&overlaps(up,h,shift,2);
         if(distance>bands[2]+4||!warmAt(1)&&!warmAt(-1)){
           if(!requested.has(q))continue;
           reserved++;routeOnly=true;
         }
       }
       const wanted=routeOnly?0:Math.min(2,tier);
       if(row?.tier!==wanted){
         const input=c.build(wanted),mesh=prepare(input);
         if(row)drop(q);
         cache.set(q,row={input,mesh,tier:wanted});builds++;
       }
       keep.add(q);
       if(inView){
         if(row.warm)warmHits++;
         rows.push(row);tiers[wanted]++;
       }else warm++;
       row.warm=!inView;
     }
     for(const k of cache.keys())if(!keep.has(k))drop(k);
     globalThis.WalkDebug?.trace?.chunks(keep.size-(builds-priorBuilds),builds-priorBuilds);
     visible=rows.length;
     return rows;
   }
   function dispose(){for(const k of cache.keys())drop(k);last=null;requested.clear();reserved=visible=warm=0;tiers=[0,0,0]}
   const stats=()=>({visible,total:items.length,resident:cache.size,reserved,warm,warmHits,builds,evicted,culled,tiers:tiers.slice()});
   return {reserve,update,dispose,stats};
 }
 return Object.freeze({set,get:()=>bands.slice(),level,stream,revision:()=>revision});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoomDistance;
