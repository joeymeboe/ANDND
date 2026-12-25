const RoomTravel=(()=>{
 'use strict';
 // Compare occupied floor squares. Model height, camera zoom and a
 // marker's screen-space displacement must never affect pickup range.
 function markerInRange(a,b){
   return !!a&&!!b&&Math.hypot(Math.floor(a[0])-Math.floor(b[0]),
     Math.floor(a[1])-Math.floor(b[1]))<=3;
 }
 const index=(i,points)=>Number.isInteger(i)&&i>=0&&i<points.length&&
   points[i]?.length===3&&points[i].every(Number.isFinite);
 // The centerline is measured before camera separation. Build the same
 // lower-to-upper flight for either direction, then reverse its samples.
 function traverse(from,to,kind){
   const fail=()=>{throw new TypeError('Invalid travel edge')};
   const sub=(a,b)=>a.map((v,i)=>v-b[i]);
   if(![from,to].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))fail();
   const reverse=to[2]<from[2],lo=reverse?to:from,hi=reverse?from:to;
   const [x,y,z]=lo,[dx,dy,dz]=sub(hi,lo),run=Math.hypot(dx,dy);
   if(!Number.isFinite(run)||dz>512)fail();
   const points=[lo];
   let shape='level';
   if(!dz){
     if(!run||run>3||dx&&dy&&!(Math.abs(dx)===1&&Math.abs(dy)===1))fail();
   }else if(kind==='hatch'){
     if(run)fail();
     shape='hatch';
   }else if(kind!=='stairs')fail();
   else if(run<.25||dz>5){
     shape='spiral';
     const count=Math.ceil(dz/.24),turns=Math.max(1,Math.round(count/14));
     for(let i=1;i<count;i++){
       const t=i/count,a=t*turns*2*Math.PI;
       points.push([x+t*dx+.25*Math.cos(a),y+t*dy+.25*Math.sin(a),z+t*dz]);
     }
   }else if(dz*1.55>run*1.4){
     shape='switchback';
     const u=dx/run,v=dy/run,d=1.6,a=x-v*d,b=y+u*d,w=Math.min(.44,run*.4);
     points.push([a+v*w,b-u*w,z+dz/3],[a,b,z+dz/3],[a+w*u,b+w*v,z+dz/3],
       [a+dx-w*u,b+dy-w*v,z+2*dz/3],[a+dx,b+dy,z+2*dz/3],[a+dx+v*w,b+dy-u*w,z+2*dz/3]);
   }else shape='straight';
   points.push(hi);
   let distance=0;
   for(let i=1;i<points.length;i++)distance+=Math.hypot(...sub(points[i],points[i-1]));
   return {shape,distance,points:reverse?points.reverse():points};
 }
 // Distances index the drawing vertices. Landings index the only places
 // where travel can be committed, including the origin at distance zero.
 function timeline(origin,path,joins=[]){
   const points=[origin],distances=[0],landings=[0];
   let total=0;
   for(const end of path){
     const start=points.at(-1);
     let kind;
     if(start[2]!==end[2]){
       const [lo,hi]=start[2]<end[2]?[start,end]:[end,start];
       const matches=joins.filter(j=>lo.every((n,i)=>n===j.from[i])&&hi.every((n,i)=>n===j.to[i]));
       if(matches.length!==1)throw new TypeError('Unmeasured flight');
       kind=matches[0].kind;
     }
     for(const vertex of traverse(start,end,kind).points.slice(1)){
       const prev=points.at(-1);
       total+=Math.hypot(...vertex.map((n,i)=>n-prev[i]));
       points.push(vertex);distances.push(total);
     }
     landings.push(total);
   }
   return {points,distances,landings,total};
 }
 function reached(values,d){
   let lo=0,hi=values.length;
   while(lo+1<hi){
     const mid=Math.floor((lo+hi)/2);
     if(values[mid]<=d)lo=mid;
     else hi=mid;
   }
   return lo;
 }
 function along({points,distances,total},distance,selected,yaw,reduced){
   const d=Math.max(0,Math.min(distance,total));
   const i=Math.min(points.length-2,reached(distances,d));
   const t=(d-distances[i])/(distances[i+1]-distances[i]);
   const actor=pose(points[i],points[i+1],t,selected,yaw,true);
   actor.phase=d*2*Math.PI;
   actor.stepLength=1;
   actor.stride=!reduced&&d<total?1:0;
   if(d===total)actor.position=points.at(-1);
   return actor;
 }
 function read(v){
   const f=v?.frame,w=f?.walk,points=f?.orbit?.points;
   if(v.paused||v.encounter||v.outcome||v.pending||w?.v!==1||!/^[a-f0-9]{16}$/.test(w.key)||
      !Array.isArray(points)||points.length>4096||!Array.isArray(w.party)||!w.party.length||
      w.party.length>2||w.party.length!==f.actors.length||w.party[0].slot!==v.actor||
      !w.party.every(({point,slot},i)=>index(point,points)&&point===f.actors[i]&&
        ['hero','ally'].includes(slot)&&(!i||slot!==v.actor))||
      !Array.isArray(w.routes)||w.routes.length>512)return null;
   const here=points[f.actors[0]],targets=new Map();
   let cost=0;
   for(const route of w.routes){
     const {choice,path}=route;
     if(!Array.isArray(path)||!path.length||path.length>4096||(cost+=path.length)>4096||
        v.actions.filter(a=>a.verb==='step'&&a.id===choice).length!==1)return null;
     let p=here;
     for(const i of path){
       if(!index(i,points))return null;
       const q=points[i];
       if(Math.abs(q[0]-p[0])+Math.abs(q[1]-p[1])!==1)return null;
       p=q;
     }
     if(targets.has(p.join()))return null;
     targets.set(p.join(),route);
   }
   return {key:w.key,party:w.party,here,points,targets};
 }
 // Sample the complete path from one start time, including door edges.
 function period(rate){return 355/(rate===3?3:rate===2?2:1)}
 function sample(elapsed,ms,count){
   const d=Math.max(0,elapsed/ms);
   // Avoid an extra frame at an exact boundary with fractional periods.
   return Math.min(count,Math.round(d*1e12)/1e12);
 }
 function direction([x,y]){return Math.atan2(x,-y)}
 function pose(p,q,t,selected,yaw,continuing=false){
   const dist=q?Math.hypot(q[0]-p[0],q[1]-p[1]):0;
   return {position:q?p.map((v,i)=>v+(q[i]-v)*t):p,
     yaw:dist?direction([q[0]-p[0],q[1]-p[1]]):yaw,phase:t*2*Math.PI,
     stride:dist&&(t>0||continuing)&&t<1?1:0,stepLength:Math.min(2,dist),selected};
 }
 return Object.freeze({read,traverse,timeline,reached,along,period,sample,direction,pose,markerInRange});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoomTravel;
