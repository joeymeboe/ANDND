// Source-coordinate walkthroughs for private review. Never turn a place label
// into an occupied square or assume a route is available to a player.
'use strict';
const check=(v,message)=>{if(!v)throw Error(message)};
const dirs=[[1,0],[0,1],[-1,0],[0,-1]];
const id=p=>p.join(',');
const same=(p,q)=>p.length===q.length&&p.every((x,i)=>x===q[i]);
const edge=(a,b)=>[id(a),id(b)].sort().join('|');
function compile(roomData,document){
 const input=structuredClone(roomData),{floors,connections,outside}=input;
 const cells=new Map(),fences=new Set(),places=new Map(),gates=new Map();
 const routeIds=new Set();
 check(input.format==='andnd.survey.1'&&input.feet===5&&Array.isArray(floors)&&floors.length,'Uncalibrated survey');
 check(Array.isArray(connections)&&outside===document.entry,'Unknown entry');
 function get(p){return Array.isArray(p)&&p.length===3&&p.every(Number.isInteger)?cells.get(id(p)):undefined}
 function add(place,layer){
   check(typeof place==='string'&&place.length>0&&!places.has(place),'Repeated place');
   places.set(place,{layer,open:[],all:[],links:[]});
 }
 add(outside,null);
 for(const [layer,f] of floors.entries()){
   const [w,h]=f.frame.extent;
   check(Number.isInteger(w)&&Number.isInteger(h)&&w>=1&&h>=1&&w<=512&&h<=512&&
      f.frame.feet===input.feet&&f.frame.residual>=0&&f.frame.residual<=f.frame.tolerance&&
      f.frame.origin.length===2&&f.frame.origin.every(Number.isFinite)&&
      f.frame.pixelSize.length===2&&f.frame.pixelSize.every(x=>Number.isFinite(x)&&x>0),'Invalid frame');
   check(f.rows.length===h&&f.rows.every(s=>s.length===w),'Invalid survey extent');
   for(const [code,place] of Object.entries(f.key)){
     check(code.length===1&&code!=='#','Bad zone key');add(place,layer);
   }
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const symbol=f.rows[y][x],p=[layer,x,y];
     const place=f.key[symbol];
     check(symbol==='#'||Object.hasOwn(f.key,symbol),'Unclassified tile');
     if(place)places.get(place).all.push(p);
     cells.set(id(p),{p,place:place||null,solid:!place,center:[x,y].map((n,i)=>f.frame.origin[i]+(n+.5)*f.frame.pixelSize[i])});
   }
   for(const [x,y,kind] of f.solids){
     const c=get([layer,x,y]);
     check(c&&!c.solid&&typeof kind==='string'&&kind.length,'Invalid solid');
     c.solid=true;c.kind=kind;
   }
   for(const [a,b] of f.barriers){
     const p=[layer,...a],q=[layer,...b],k=edge(p,q);
     check(get(p)?.place&&get(p)?.place===get(q)?.place&&Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])===1&&!fences.has(k),'Invalid divider');
     fences.add(k);
   }
 }
 check(document.places.length===places.size&&document.places.every(p=>places.has(p.id))&&
   new Set(document.places.map(p=>p.id)).size===places.size,'Missing place');
 for(const c of cells.values())if(!c.solid)places.get(c.place).open.push(c.p);
 function neighbors(p){
   const c=get(p);if(!c||c.solid)return [];
   const [z,x,y]=p;
   return dirs.map(([a,b])=>[z,x+a,y+b]).filter(q=>get(q)?.place===c.place&&!get(q).solid&&!fences.has(edge(p,q)));
 }
 // Conservative traversal of confirmed cardinal edges. Do not cut through a
 // diagonal, count a portal as a travel cost or infer clearance in an inset.
 function paths(start){
   check(get(start)&&!get(start).solid,'Blocked origin');
   const queue=[start],parent=new Map([[id(start),null]]);
   for(const p of queue)for(const q of neighbors(p)){
     if(parent.has(id(q)))continue;
     parent.set(id(q),p);queue.push(q);
   }
   return parent;
 }
 function route(start,end){
   const parent=paths(start),answer=[];
   check(get(end)&&parent.has(id(end)),'Inaccessible destination');
   for(let p=end;p;p=parent.get(id(p)))answer.push([...p]);
   return answer.reverse();
 }
 for(const [place,row] of places){
   if(place===outside)continue;
   check(row.open.length&&paths(row.open[0]).size===row.open.length,'Disconnected or empty room');
 }
 function attach(place,to,at,landing,kind,ref,reverse){
   const row=places.get(place);
   check(row&&(place===outside?at===null:get(at)?.place===place&&!get(at).solid),'Wrong passage endpoint');
   const side={route:ref.id,place,to,at,landing,kind,reverse};
   row.links.push(side);
 }
 for(const link of connections){
   const {route:key,kind,from:a,to:b}=link,r=document.routes.find(x=>x.id===key);
   check(r&&r.from!==r.to&&r.back&&!routeIds.has(key),'Unpaired or duplicate opening');
   check(['door','opening','stairs','exterior','concealed','landing'].includes(kind),'Invalid crossing');
   routeIds.add(key);
   const {width=.6,shift=0}=link;
   check(Number.isFinite(width)&&Number.isFinite(shift)&&width>.1&&width+2*Math.abs(shift)<=1.00000001,'Aperture overlaps adjacent tile');
   attach(r.from,r.to,a,b,kind,r,false);attach(r.to,r.from,b,a,kind,r,true);
   if(kind==='exterior'){
     check(!a&&b&&r.from===outside,'Exterior requires a named approach');
     const [dx,dy]=link.out;
     check(Math.abs(dx)+Math.abs(dy)===1&&Number.isInteger(dx)&&Number.isInteger(dy)&&
       !get([b[0],b[1]+dx,b[2]+dy]),'Interior exterior threshold');
   }else if(kind==='landing'){
     const p=link.via;
     check(a&&b&&a[0]===b[0]&&p&&p[0]===a[0]&&get(p)?.solid&&!get(p).place&&
       [a,b].every(q=>Math.abs(p[1]-q[1])+Math.abs(p[2]-q[2])===1)&&
       Math.abs(b[1]-a[1])===1&&Math.abs(b[2]-a[2])===1,'Not a restricted landing');
   }else if(kind==='stairs'){
     check(a&&b&&a[0]!==b[0],'Stair levels coincide');
     for(const [source,trace] of [[a,link.lower],[b,link.upper]]){
       check(Array.isArray(trace)&&trace.length>=2,'Missing stair trace');
       for(const [i,point] of trace.entries()){
         check(Array.isArray(point)&&point.length===2&&point.every(Number.isFinite),'Invalid stair coordinate');
         const [u,v]=point.map(Math.floor);
         check(get([source[0],u,v])?.solid&&!get([source[0],u,v]).place,'Stair over free cell');
         if(!i)check(Math.abs(source[1]-u)+Math.abs(source[2]-v)===1,'Missing stair edge');
         else check(Math.hypot(...point.map((n,k)=>n-trace[i-1][k]))<=1,'Gap in stair trace');
       }
     }
   }else{
     check(a&&b&&a[0]===b[0]&&Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])===1,'Doors must cross one shared wall');
     check(!gates.has(edge(a,b)),'Conflicting doors');
     gates.set(edge(a,b),link);
   }
   if(kind==='concealed')check(r.needs?.length,'Undiscovered route has no guard');
 }
 check(routeIds.size===document.routes.length,'Missing passage');
 const available=(place,allow)=>places.get(place).links.filter(l=>allow.has(l.route));
 function approach(state,target,allow,{review=false}={}){
   const {place,at}=state;
   check(place===outside?at===null:get(at)?.place===place&&!get(at).solid,'Invalid origin');
   const side=available(place,allow).find(x=>x.route===target);
   check(side,'Not an available exit');
   check(review||side.kind!=='landing','Landing clearance not established');
   const path=at?route(at,side.at):[];
   return structuredClone({before:state,path,side,walkFeet:path.length?(path.length-1)*input.feet:null});
 }
 // Recompute at settlement. A stale prompt, altered path or revoked choice
 // cannot complete the crossing. The caller supplies the authoritative turn.
 function settle(state,request,allow,options){
   const next=approach(state,request.side.route,allow,options);
   check(JSON.stringify(request)===JSON.stringify(next),'Stale approach');
   const side=next.side;
   return {place:side.to,at:side.landing,revision:state.revision+1,actor:state.actor};
 }
 return {input,cells,places,get,neighbors,gates,fences,route,available,approach,settle};
}
module.exports={compile,edge,same};

