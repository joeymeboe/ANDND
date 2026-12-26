// Static campaign facts. The worker owns positions and resolves every requested
// destination against current edges. Views cannot name a landing or set facts.
function World74(data){
 'use strict';
 const {links,events,house,areas}=data, maps=new Map();
 const same=(a,b)=>String(a)===String(b);
 const check=(v,why='Passage unavailable')=>{if(!v)throw Error(why)};
 const link=id=>links.find(l=>l.id===id);
 function map(id){
   if(maps.has(id))return maps.get(id);
   const h=house[id],a=h||areas[id];
   check(a);
   const points=new Map(a.cells.map(p=>[String(p),p]));
   check(points.size===a.cells.length);
   const walls=new Set(a.walls?.map(String));
   function clear(x,y,u,v){
     return !walls.has(String([x,y,u-x,v-y]))&&!walls.has(String([u,v,x-u,y-v]));
   }
   function steps(p){
     if(h)return h.near[p]??[];
     const [x,y]=p;
     return [[x+1,y],[x,y+1],[x-1,y],[x,y-1]].filter(([u,v])=>clear(x,y,u,v)&&points.has(String([u,v])));
   }
   function height(p){return a.land?.tiles?.[p]?.z??0}
   function ray(p,q){
     // Supercover. Occupancy and movement cost never imply a sight obstruction.
     let [x,y]=p;
     const dx=q[0]-x,dy=q[1]-y,ax=Math.abs(dx),ay=Math.abs(dy),sx=Math.sign(dx),sy=Math.sign(dy);
     const seen=(u,v)=>a.land?.tiles?.[[u,v]]?.sight!==false;
     let i=0,j=0;
     while(i<ax||j<ay){
       const t=(2*i+1)*ay-(2*j+1)*ax;
       if(t<=0&&(!clear(x,y,x+sx,y)||!seen(x+sx,y)))return false;
       if(t>=0&&(!clear(x,y,x,y+sy)||!seen(x,y+sy)))return false;
       if(t===0&&(!clear(x+sx,y,x+sx,y+sy)||!clear(x,y+sy,x+sx,y+sy)))return false;
       if(t<=0){x+=sx;i++}
       if(t>=0){y+=sy;j++}
       if(!seen(x,y))return false;
     }
     return true;
   }
   const out={points,steps,height,ray,area:a};
   maps.set(id,out);return out;
 }
 function trace(s,k,t){
   const m=map(s.place),a=s.positions[k],b=s.positions[t];
   if(!a||!b||!m.points.has(String(a))||!m.points.has(String(b)))return null;
   const line=m.ray(a,b);
   function box(p){
     const q=[5*p[0],5*p[1],Math.round(m.height(p)*5)||0];
     return {low:q,high:q};
   }
   return {visible:line,line,cover:line?'none':'full',source:box(a),destination:box(b)};
 }
 function search(s,actor,goal){
   const m=map(s.place);
   const busy=new Set(s.turn?Object.keys(s.positions).filter(k=>k!==actor).map(k=>String(s.positions[k])):[]);
   return RouteTree.search(s.positions[actor],pt=>m.steps(pt).filter(t=>!busy.has(String(t))).map(at=>({at,cost:5})),{goal});
 }
 function adjacent(s,at,target){
   const b=s.positions[target];
   return Math.max(Math.abs(at[0]-b[0]),Math.abs(at[1]-b[1]))===1&&map(s.place).ray(at,b);
 }
 // Stop at the nearest reachable attack square, never the occupied target.
 // A downed character still occupies a square but cannot be chosen here.
 function meleeRoute(s,actor,opponents){
   const targets=opponents.filter(k=>s.hp[k]>0);
   if(!targets.length)return null;
   let end,target;
   const tree=search(s,actor,at=>{
     target=targets.find(k=>adjacent(s,at,k));
     if(!target)return false;
     end=at;return true;
   });
   return end?{target,route:tree.route(end)}:null;
 }
 function path(s,dest){
   const m=map(s.place);
   check(Array.isArray(dest)&&dest.length===2&&dest.every(Number.isSafeInteger)&&m.points.has(String(dest)),'Unknown square');
   const tree=search(s,s.actor,q=>same(q,dest));
   const chain=tree.route(dest);
   check(chain&&(!s.turn||chain.length*5<=s.turn.feet),'No route within reach');
   return chain.map(e=>e.at);
 }
 function walk(s,dest){
   const route=path(s,dest);
   if(s.turn)s.turn.feet-=route.length*5;
   else if(route.length){
     s.positions[s.actor==='hero'?'ally':'hero']=route.at(-2)??s.positions[s.actor];
     s.clock+=route.length;
   }
   s.positions[s.actor]=dest;
   return route;
 }
 function enter(s,row){
   const m=map(row.to),here=row.arrival;
   check(m.points.has(String(here)));
   const seats=m.steps(here),mate=row.seats?.find(q=>seats.some(t=>same(q,t)))??(!row.seats&&seats[0]);
   check(mate&&m.points.has(String(mate)),'No second landing');
   s.positions={[s.actor]:here,[s.actor==='hero'?'ally':'hero']:mate};
   s.place=row.to;
   if(!s.visited.includes(s.place))s.visited.push(s.place);
 }
 function start(s){
   const first=link(data.entrance);
   check(first&&!first.when&&!first.requires.length);
   s.place=first.from;
   const back=links.find(l=>l.from===first.to && l.to===first.from && same(l.arrival,first.at));
   check(back?.seats);
   enter(s,back);
 }
 function visible(s){
   if(s.ended||s.turn||s.pending)return [];
   return [...links.filter(l=>l.from===s.place),...events.filter(e=>e.area===s.place&&!s.done.includes(e.id))].map(row=>{
     const locked=!row.requires.every(id=>s.done.includes(id))||!!row.when&&s.facts[row.when.fact]!==row.when.eq;
     return {id:row.id,at:row.at,name:row.name,locked,kind:row.to?'door':row.foe?'encounter':'npc'};
   });
 }
 function available(s,id){
   const offer=visible(s).find(v=>v.id===id);
   check(offer&&!offer.locked,'That way is locked');
   return link(id)??events.find(e=>e.id===id);
 }
 function approach(s,q){
   check(!s.pending&&!s.ended,'Finish the current decision');
   return path(s,q.op==='walk'?q.at:available(s,q.id).at);
 }
 function use(s,id){
   const row=available(s,id);
   const route=walk(s,row.at);
   s.clock+=row.cost;
   if(row.to)enter(s,row);
   else{
     for(const effect of Catalog74.consequences(data,s,row)){
       check(Object.hasOwn(s.facts,effect.fact));
       if(effect.witness)s.witnesses[effect.fact]=effect.witness;
       else s.facts[effect.fact]=effect.value;
     }
     s.done.push(row.id);
     if(row.foe)check(['hp','ac','attack','damage'].every(k=>data.foes[row.foe.name]?.[k]===row.foe[k]));
   }
   return {route,foe:row.foe?{...data.foes[row.foe.name],name:row.foe.name}:null,line:row.text??row.name};
 }
 return {map,trace,adjacent,meleeRoute,start,visible,approach,walk,use,name:k=>house[k]?.name??data.names[k]};
}
