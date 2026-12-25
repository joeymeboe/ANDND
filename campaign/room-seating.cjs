// Offline review of the endpoints of an already surveyed passage. Only exact
// openings are accepted. Never synthesize a grid cell, travel time or permission.
'use strict';
const {same}=require('./room-survey.cjs');
const assert=require('node:assert/strict');
const actors=['hero','ally'];
const other=k=>actors[1-actors.indexOf(k)];
const frozen=x=>JSON.parse(JSON.stringify(x));

function aperture(scene,route,offset){
 const link=scene.input.connections.find(l=>l.route===route);
 assert(link?.kind==='landing','Expected a held landing');
 assert(Array.isArray(offset)&&offset.length===2&&offset.every(Number.isSafeInteger));
 assert(Array.isArray(link.mark)&&link.mark.length===2&&link.mark.every(Number.isFinite));
 const [z,x,y]=link.via,via=scene.get(link.via);
 assert(via.solid&&!via.place);
 const frame=scene.input.floors[z].frame;
 const position=link.mark.map((pixel,k)=>(pixel+offset[k]-frame.origin[k])/frame.pixelSize[k]);
 const traces=[];
 for(const stair of scene.input.connections.filter(l=>l.kind==='stairs')){
   for(const [end,samples] of [[stair.from,stair.lower],[stair.to,stair.upper]]){
     if(end[0]!==z)continue;
     for(const [i,[u,v]] of samples.entries()){
       if(Math.floor(u)===x&&Math.floor(v)===y)traces.push([stair.route,i]);
     }
   }
 }
 // A reference must lie on exactly one edge of the held cell. Coincidence
 // with a stair sample must never reopen the cell as an ordinary doorway.
 const candidates=[];
 for(const [index,end] of [link.from,link.to].entries()){
   const axis=Number(end[2]!==y),along=1-axis;
   const boundary=([x,y][axis]+end[axis+1]+1)/2;
   const error=Math.abs(position[axis]-boundary)*frame.pixelSize[axis];
   const margin=.5-Math.abs(position[along]-[x,y][along]-.5);
   if(error<=frame.tolerance&&margin*frame.pixelSize[along]>frame.tolerance)
     candidates.push({index,axis,boundary,error});
 }
 assert.equal(candidates.length,1,'Ambiguous or misplaced landing control');
 const {index,axis,boundary,error}=candidates[0];
 const grid=position.slice();
 grid[axis]=boundary;
 return frozen({route,kind:'landing',held:true,layer:z,via:link.via,traces,axis,error,
   edge:index?'to':'from',position,center:[...grid,.062]});
}

function staging(scene){
 function adjacent(at){
   return scene.neighbors(at).sort((a,b)=>a[2]-b[2]||a[1]-b[1]);
 }
 function seat(p){
   const c=scene.get(p);
   assert(c&&c.place&&!c.solid,'No verified seat');
   return c.place;
 }
 // Both actors have real positions. A solo crossing is an explicit split,
 // never an automatic response to a small room or a failed approach.
 function prepare(state,route,allow){
   const {revision,actor,grouped,positions}=state;
   assert(Number.isSafeInteger(revision)&&revision>=0&&revision<Number.MAX_SAFE_INTEGER);
   assert(actors.includes(actor)&&typeof grouped==='boolean');
   const second=other(actor),at=positions[actor],partner=positions[second];
   const source=seat(at),waitAt=seat(partner);
   assert(!same(at,partner),'Overlapping party');
   const side=scene.available(source,allow).find(l=>l.route===route);
   assert(side&&same(side.at,at),'Move to a permitted opening first');
   assert(!['exterior','landing'].includes(side.kind),'Landing is withheld');
   assert.equal(seat(side.landing),side.to);
   const inverse=scene.places.get(side.to).links.find(l=>l.route===route);
   assert(inverse&&inverse.to===source&&same(inverse.at,side.landing)&&same(inverse.landing,at));
   if(grouped)assert(waitAt===source&&adjacent(at).some(p=>same(p,partner)),'Group is not assembled');
   const arrival=grouped?adjacent(side.landing)[0]:partner;
   assert(arrival&&!same(side.landing,arrival),'No distinct seat at this landing');
   return frozen({before:state,route,actor,from:source,to:side.to,kind:side.kind,
     after:{revision:revision+1,actor,grouped,positions:{[actor]:side.landing,[second]:arrival}}});
 }
 function settle(state,proposal,allow){
   const expected=prepare(state,proposal.route,allow);
   assert.deepEqual(proposal,expected,'Stale or altered landing plan');
   return expected.after;
 }
 return {prepare,settle,adjacent};
}

module.exports={aperture,staging};
