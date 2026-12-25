// Join an authenticated, host-owned reader head and its last accepted occupancy
// to an explicit movement choice. This is a review adapter for named transitions.
// Neither a survey nor another traveler can supply a missing reader permission.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V}=require('./game-runtime.cjs');
const {party}=require('./room-party31.cjs');
const {same}=require('./room-survey.cjs');
const stamp=x=>A.hash(A.canonical(x));
function movement(access){
 const a=A.read(JSON.stringify(access.area)),nav=party(access);
 function verify({play,position}){
   V.inspect({area:a,play,board:null,draft:''},true);
   assert.equal(play.writer,'app');
   assert(!play.pending&&!play.ending&&!play.trip&&!play.lostAlly);
   assert.equal(position.actor,play.actor);
   for(const k of ['hero','ally'])assert.equal(position.party[k].place,play.at[k]);
 }
 function preview(current,action){
   verify(current);
   const {play,position}=current;
   const header={head:stamp(current),registration:access.revision};
   const actor=play.actor,other=actor==='hero'?'ally':'hero';
   if(action.mode==='aside'){
     assert.deepEqual(Object.keys(action).sort(),['mode','to']);
     assert(!play.grouped);
     const seat=position.party[actor],dest=action.to;
     assert(seat.at&&access.scene.neighbors(seat.at).some(p=>same(p,dest)));
     const tile=access.scene.get(dest);
     assert(!tile.solid&&tile.place===seat.place);
     const occupied=position.party[other].at;
     assert(!occupied||!same(occupied,dest));
     const next=structuredClone(position);
     next.party[actor].at=structuredClone(dest);next.revision++;
     return {...header,action,next,request:null,receipt:null};
   }
   assert.deepEqual(Object.keys(action).sort(),Object.hasOwn(action,'seat')?['mode','route','seat']:['mode','route']);
   assert.equal(play.grouped,action.mode==='together');
   const allow=(who,place)=>new Set(play.at[who]!==place?[]:
     P.options(a,play,who).filter(o=>o.verb==='go').map(o=>o.id));
   const proposal=nav.prepare(position,action,allow);
   const next=nav.settle(position,proposal,allow);
   const request=P.request(a,play,{verb:'go',id:action.route});
   return {...header,action,next,request,receipt:proposal};
 }
 return {preview};
}
module.exports={movement};
