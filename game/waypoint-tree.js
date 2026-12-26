// Shared by the room canvas and the offline movement worker. Keep wire
// extensions separate from the geometry source bound into saved map IDs.
const WaypointTree=(()=>{
 'use strict';
 // An obscured room has no board coordinates. The reader still issues
 // remembered crossings and (on some turns) single known steps. The menu
 // and worker must agree on the exact live offer, never infer a path.
 function remembered(v,a){
   return v?.dark===true&&!v.pending&&!v.encounter&&!v.aiming&&!v.paused&&!v.outcome&&
     !!a?.id&&(a.verb==='go'||a.verb==='step')&&!a.threshold&&!a.passageKey&&!a.exterior&&
     !a.rollers&&!a.carry&&Array.isArray(v.actions)&&v.actions.includes(a)&&
     !v.actions.some(other=>other!==a&&other.id===a.id);
 }
 const travel=typeof RoomTravel!=='undefined'?RoomTravel:require('./room-travel.js');
 const search=(typeof RouteTree!=='undefined'?RouteTree:require('../campaign/game-runtime.cjs').RouteTree).search;
 const index=(i,points)=>Number.isInteger(i)&&i>=0&&i<points.length&&
   Array.isArray(points[i])&&points[i].length===3&&points[i].every(Number.isFinite);
 function read(v){
   const route=travel.read(v);
   if(!route)return null;
   const {points,targets,here}=route,w=v.frame.walk;
   if(w.tree!==undefined){
     if(!Array.isArray(w.tree)||w.tree.length>points.length)return null;
     // Each edge extends a previously verified destination, in cost order.
     // An unbound parent, duplicate, loop or disconnected jump fails closed.
     const parents=new Map();
     for(const edge of w.tree){
       if(!Array.isArray(edge)||edge.length!==2)return null;
       const [end,parent]=edge;
       if(!index(end,points)||!index(parent,points))return null;
       const p=points[parent],q=points[end],base=targets.get(p.join()),key=q.join();
       if(!base||(base.end??base.path.at(-1))!==parent||targets.has(key)||key===here.join()||
          Math.abs(p[0]-q[0])+Math.abs(p[1]-q[1])!==1)return null;
       parents.set(end,parent);
       targets.set(key,{end,parent,choice:base.choice,get path(){
         const suffix=[];
         let i=end;
         while(parents.has(i)){suffix.push(i);i=parents.get(i)}
         return targets.get(points[i].join()).path.concat(suffix.reverse());
       }});
     }
   }
   if(w.joins!==undefined){
     if(!Array.isArray(w.joins)||w.joins.length>2*points.length)return null;
     for(const edge of w.joins){
       if(!Array.isArray(edge)||edge.length!==2||!edge.every(i=>index(i,points)&&
         targets.has(points[i].join())&&!w.edges?.includes(i)))return null;
       const [a,b]=edge.map(i=>points[i]);
       if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])!==1)return null;
     }
   }
   route.joins=w.joins??[];
   route.terminal=new Set(w.edges??[]);
   route.manual=w.manual===true;
   route.prices=new Map();
   if(w.prices!==undefined){
     if(!Array.isArray(w.prices)||w.prices.length>points.length)return null;
     for(const row of w.prices){
       if(!Array.isArray(row)||row.length!==2||!index(row[0],points)||
          !Number.isFinite(row[1])||row[1]<=0||route.prices.has(row[0]))return null;
       route.prices.set(...row);
     }
   }
   return onFloor(v,route);
 }
 // walk is a single room's authorized step graph. Its rendered anchors
 // include the survey's local surface heights. In the worker and in
 // floor.nav the same addresses have z=0. A flight is always a separate
 // floor passage, never an implicit step between two decks.
 function onFloor(v,route){
   const {walk,orbit,floor}=v.frame,{points}=route;
   if(orbit.terrain||v.stepReceipt?.terrainHeights===true||(!floor?.world&&!v.stepReceipt))return route;
   const high=i=>points[i][2]!==0;
   if(!route.party.some(p=>high(p.point))&&!walk.routes.some(r=>r.path.some(high))&&
      !walk.tree?.some(([i])=>high(i)))return route;
   const ids=new Set(route.party.map(p=>p.point));
   for(const r of walk.routes)for(const i of r.path)ids.add(i);
   for(const [i] of walk.tree??[])ids.add(i);
   const [dx,dy]=floor?.offset??[0,0],lifts=new Map(),flat=points.slice(),used=new Map();
   const decks=new Set(floor?.levels?.map(l=>l.offset[2]));
   for(const i of ids){
     const [x,y,z]=points[i],key=[x,y,0].join();
     // Match the reviewed 0..18 half-foot lift range. Refuse ambiguous
     // columns, declared decks and out-of-contract heights.
     if(z<0||z>1.8||decks.has(z)||used.has(key)&&used.get(key)!==z)return null;
     used.set(key,z);
     if(z){
       lifts.set([x+dx,y+dy,0].join(),z);
       flat[i]=[x,y,0];
     }
   }
   const targets=new Map();
   for(const offer of route.targets.values()){
     const key=flat[offer.end??offer.path.at(-1)].join();
     if(targets.has(key))return null;
     targets.set(key,offer);
   }
   return {...route,points:flat,here:flat[route.party[0].point],targets,lifts};
 }
 // Only the local worker produces this index, after the same full read
 // used for network views. Transfer indices, never a path per target.
 const prepared=new WeakMap();
 function pack(v){
   const w=v?.frame?.walk;
   if(!w?.tree?.length||!v.frame.orbit?.terrain)return null;
   const route=read(v);
   if(!route)return null;
   const {points,targets}=route,n=points.length;
   if(n>4096||targets.size>n||!points.every(p=>valid(p)&&p.every(x=>Math.abs(x)<=512)))return null;
   const parent=new Int16Array(n).fill(-1),order=new Uint16Array(targets.size);
   let i=0;
   for(const r of targets.values()){
     const end=r.end??r.path.at(-1);
     if(i<w.routes.length?r!==w.routes[i]:r.parent===undefined)return null;
     order[i]=end;
     parent[end]=r.parent??(-2-i);
     i++;
   }
   const f=v.frame.floor;
   let nearest;
   if(f?.offset&&f.cells?.length&&f.cells.length<=4096){
     const [x,y]=route.here,[dx,dy]=f.offset;
     const distance=f.cells.map(([a,b])=>(a+.5-x-dx)**2+(b+.5-y-dy)**2);
     nearest=Uint16Array.from(distance,(_,i)=>i).sort((a,b)=>distance[a]-distance[b]);
   }
   return {order,parent,nearest,...spatial(route,order,v.frame)};
 }
 function attach(v,data){
   if(data)prepared.set(v,data);
 }
 function spatial(route,order,frame){
   const {points}=route,tiles=frame.orbit.terrain?.area?.land?.tiles;
   let low=Infinity,high=-Infinity;
   for(const id of order){
     const [x,y,z]=points[id];
     const heights=tiles?.[[Math.floor(x),Math.floor(y)]]?.corners;
     low=Math.min(low,z,...(heights||[]));high=Math.max(high,z,...(heights||[]));
   }
   const sorted=Uint16Array.from(order,(_,i)=>i).sort((a,b)=>points[order[a]][0]-points[order[b]][0]);
   return {sorted,low,high};
 }
 function indexed(v){
   const data=prepared.get(v);
   if(!data)return read(v);
   const {order,parent}=data,{walk:w,orbit:{points}}=v.frame;
   function offer(end){
     if(parent[end]<0)return w.routes[-2-parent[end]];
     let start=end;
     while(parent[start]>=0)start=parent[start];
     const root=w.routes[-2-parent[start]];
     return {end,parent:parent[end],choice:root.choice,get path(){
       const suffix=[];
       for(let i=end;parent[i]>=0;i=parent[i])suffix.push(i);
       return root.path.concat(suffix.reverse());
     }};
   }
   const targets={
     size:order.length,
     *values(){for(const end of order)yield offer(end)},
     get(key){
       const id=order.find(i=>points[i].join()===key);
       if(id!==undefined)return offer(id);
     }
   };
   return {key:w.key,party:w.party,here:points[w.party[0].point],points,targets,
     joins:w.joins??[],terminal:new Set(w.edges??[]),prices:new Map(w.prices??[]),manual:w.manual===true,
     nearby:nearby(data,order,points,offer)};
 }
 // Preserve the original iteration order for equal-distance snapping.
 function nearby({sorted,low,high},order,points,offer){
   return bounds=>{
     const [x0,y0,x1,y1]=bounds(low,high);
     let a=0,b=sorted.length;
     while(a<b){
       const i=(a+b)>>1;
       if(points[order[sorted[i]]][0]<x0)a=i+1;else b=i;
     }
     const hits=[];
     for(;a<sorted.length;a++){
       const i=sorted[a],[x,y]=points[order[i]];
       if(x>x1)break;
       if(y>=y0&&y<=y1)hits.push(i);
     }
     return hits.sort((a,b)=>a-b).map(i=>offer(order[i],i));
   };
 }
 function localIndex(route,frame){
   if(!route||route.nearby||!frame.orbit.terrain||route.targets.size<128)return;
   const rows=Array.from(route.targets.values()),order=rows.map(r=>r.end??r.path.at(-1));
   route.nearby=nearby(spatial(route,order,frame),order,route.points,(end,i)=>rows[i]);
 }
 // A movement uses one observer's floor-space cell addresses for its entire
 // lifetime. Never key a turn by the later room's anchor indices.
 function cell(point,floor){
   const [x,y,z]=point,[dx,dy]=floor?.offset??[0,0];
   return [x-.5+dx,y-.5+dy,z];
 }
 const valid=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
 const cache=new WeakMap();
 function network(walk,floor){
   const known=cache.get(walk);
   if(known&&known.floor===floor)return known;
   const {party,points,targets,joins,prices,terminal}=walk;
   const local=new Map(),graph=new Map(),goals=new Set(),transit=new Set(),doors=new Set();
   const point=i=>{
     if(!local.has(i))local.set(i,cell(points[i],floor));
     return local.get(i);
   };
   function edge(from,to,cost,cross=false,follower){
     const key=String(from);
     if(!graph.has(key))graph.set(key,new Map());
     graph.get(key).set(String(to),{at:to,cost,cross,follower});
   }
   function pair(a,b){
     if(!terminal?.has(a))edge(point(a),point(b),prices?.get(b)??5);
     if(!terminal?.has(b))edge(point(b),point(a),prices?.get(a)??5);
   }
   const origin=party[0].point;
   goals.add(String(point(origin)));
   for(const r of targets.values()){
     const end=r.end??r.path.at(-1);
     goals.add(String(point(end)));
     pair(end,r.parent??r.path.at(-2)??origin);
   }
   for(const [a,b] of joins)pair(a,b);
   const nav=floor?.nav;
   if(nav){
     const {cells,edges}=nav;
     if(!Array.isArray(cells)||!cells.every(valid)||new Set(cells.map(String)).size!==cells.length||
        !Array.isArray(edges)||!Array.isArray(nav.transit??[]))return null;
     for(const p of nav.transit??[]){
       if(!valid(p))return null;
       transit.add(String(p));
     }
     // These edges have already passed the reader's witness, gate,
     // incident, occupancy and direction checks. Do not infer a reverse.
     for(const row of edges){
       if(!Array.isArray(row)||![3,4].includes(row.length))return null;
       const [i,j,cost,seat]=row,a=cells[i],b=cells[j],cross=row.length===4;
       if(!Number.isInteger(i)||!Number.isInteger(j)||!a||!b||i===j||
          !Number.isFinite(cost)||cost<=0||cross&&(!Number.isInteger(seat)||seat< -1||seat>=cells.length))return null;
       if(!cross&&(a[2]!==b[2]||Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])!==1))return null;
       if(cross)doors.add(String(b));
       edge(a,b,cost,cross,seat>=0?cells[seat]:undefined);
     }
     for(const row of floor.waypoints??[]){
       const end=row.path?.at(-1);
       if(valid(end))goals.add(String(end));
     }
     for(const row of floor.passages??[]){
       const end=row.path?.at(-1);
       if(valid(end)&&doors.has(String(end)))goals.add(String(end));
     }
   }
   const result={floor,graph,goals,transit,local};
   cache.set(walk,result);
   return result;
 }
 function plan(walk,floor,path,at,target,skip=0){
   if(!walk||walk.manual||!Array.isArray(path)||!Number.isSafeInteger(at)||
      !Number.isInteger(skip)||skip<0||skip>=at||at<1||at>path.length||!valid(target))return null;
   const net=network(walk,floor);
   if(!net)return null;
   const {graph,goals,transit}=net,key=String(target);
   if(!goals.has(key)||transit.has(key))return null;
   while(at<=path.length&&transit.has(String(path[at-1])))at++;
   if(at>path.length||!valid(path[at-1]))return null;
   const junction=path[at-1];
   const tail=search(junction,p=>graph.get(String(p))?.values()??[],{goal:p=>String(p)===key}).route(target);
   if(!tail)return null;
   const result={path:path.slice(skip,at),at:at-skip,crossings:[]};
   for(const step of tail){
     result.path.push(step.at);
     if(step.cross)result.crossings.push(result.path.length);
   }
   const previous=at>1?path[at-2]:cell(walk.here,floor);
   const final=tail.at(-1)??graph.get(String(previous))?.get(key);
   if(final?.follower)result.follower=final.follower;
   return result;
 }
 // Compatibility for older local-only movement callers. Use the same
 // authorized cost search and convert only at the boundary.
 function redirect(walk,path,at,target){
   if(!walk||!Array.isArray(path)||!path.every(i=>index(i,walk.points))||!index(target,walk.points))return null;
   const route=plan(walk,null,path.map(i=>cell(walk.points[i])),at,cell(walk.points[target]));
   if(!route)return null;
   const ids=new Map([...network(walk,null).local].map(([i,p])=>[String(p),i]));
   if(ids.get(String(cell(walk.points[target])))!==target)return null;
   return route.path.map(p=>ids.get(String(p)));
 }
 return Object.freeze({remembered,read,cell,plan,redirect,pack,attach,indexed,localIndex,nearest:v=>prepared.get(v)?.nearest});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=WaypointTree;
