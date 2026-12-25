// Offline occupancy planner for a named transfer. Takes an explicit leader,
// mode and per-actor directional access. Does not read or combine histories.
'use strict';
const a=require('node:assert/strict');
const {same}=require('./room-survey.cjs');
const actors=['hero','ally'];
const key=p=>p.join(',');
const peer=who=>actors[1-actors.indexOf(who)];
function party(access){
 const {scene}=access;
 function check(pos){
   if(pos.place===scene.input.outside)a.equal(pos.at,null);
   else a(scene.get(pos.at)?.place===pos.place&&!scene.get(pos.at).solid,'Invalid occupied seat');
 }
 function valid(state){
   a(actors.includes(state.actor)&&Number.isSafeInteger(state.revision)&&state.revision>=0&&state.revision<Number.MAX_SAFE_INTEGER);
   for(const who of actors)check(state.party[who]);
   const {hero:h,ally:b}=state.party;
   a(!h.at||!b.at||!same(h.at,b.at),'Overlapping seats');
 }
 function nearby(at){
   return scene.neighbors(at).sort((p,q)=>p[2]-q[2]||p[1]-q[1]);
 }
 function neighbor(p,q){return nearby(p).some(r=>same(r,q))}
 // Queue contains actual stationary and moving centers. No diagonal,
 // simultaneous swap, crossing via a reserved square or silent split.
 function align(state,mode,at){
   if(!at)return [];
   const first=state.actor,other=peer(first),pair=mode!=='wait';
   const positions=[first,other].map(w=>state.party[w].at);
   const queue=[{positions,parent:null}],id=p=>p.map(v=>v?key(v):'-').join('|');
   const seen=new Set([id(positions)]);
   for(const item of queue){
     const [u,v]=item.positions;
     if(same(u,at)&&(!pair||neighbor(u,v))){
       const steps=[];
       for(let p=item;p.parent;p=p.parent)steps.push(p.step);
       return steps.reverse();
     }
     for(const index of pair?[0,1]:[0]){
       const occupied=item.positions[1-index];
       for(const q of nearby(item.positions[index])){
         if(occupied&&same(q,occupied))continue;
         const next=item.positions.slice();next[index]=q;
         if(seen.has(id(next)))continue;
         a(seen.size<65536,'Review bound reached');
         seen.add(id(next));
         queue.push({positions:next,parent:item,step:{actor:[first,other][index],to:q}});
       }
     }
   }
   throw Error('No approach with selected party order');
 }
 function prepare(state,action,allow){
   valid(state);
   const {route,mode,seat}=action;
   a(['together','wait','assemble'].includes(mode),'Choose who travels');
   const first=state.actor,other=peer(first),pair=mode==='together';
   const here=state.party[first],then=state.party[other];
   if(mode!=='wait')a(then.place===here.place&&(!here.at||neighbor(here.at,then.at)),'Regroup before travel');
   const side=access.available(here.place,allow(first,here.place)).find(s=>s.route===route);
   a(side,'Leader lacks directional permission');
   if(mode!=='wait'){
     const match=access.available(then.place,allow(other,then.place)).find(s=>s.route===route);
     a.deepEqual(match,side,'Companion lacks directional permission');
   }
   const steps=align(state,mode,side.at);
   const staged=structuredClone(state);
   for(const {actor,to} of steps){
     a(neighbor(staged.party[actor].at,to));
     staged.party[actor].at=to;valid(staged);
   }
   const lead={actor:first,revision:state.revision,...staged.party[first]};
   const choices=allow(first,here.place);
   const request=access.approach(lead,route,choices);
   a(request.path.length<=1);
   const arrival=access.settle(lead,request,choices);
   const next=structuredClone(staged);
   next.party[first]={at:arrival.at,place:arrival.place};
   if(pair&&side.landing){
     const free=nearby(side.landing);
     a(free.length,'Only one verified center. Group cannot arrive');
     const at=seat===undefined?free[0]:seat;
     a(neighbor(side.landing,at),'No such adjacent arrival');
     next.party[other]={at,place:side.to};
   }else{
     a(seat===undefined,'No seat choice in this mode');
     if(pair)next.party[other]={at:null,place:side.to};
   }
   next.revision++;valid(next);
   return structuredClone({state,action,steps,staged,segment:request.segment,
     walkFeet:side.at?steps.length*scene.input.feet:null,next});
 }
 function settle(state,plan,allow){
   const recomputed=prepare(state,plan.action,allow);
   a.deepEqual(plan,recomputed,'Expired or altered occupancy plan');
   return recomputed.next;
 }
 return {prepare,settle};
}
module.exports={party};
