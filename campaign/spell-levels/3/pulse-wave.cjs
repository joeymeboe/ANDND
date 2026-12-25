'use strict';
// EGW p. 188. The same mode governs the whole cone. The surveyed paths
// are trusted host data, never chosen by a victim or submitted by a client.
const {check}=require('../../spell-rulings/host.cjs');
const {instant}=require('../../spell-rulings/instant.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const {directed,victims,hit,lane,laneReady,force}=require('../../spell-rulings/bursts.cjs');
const id='pulse-wave',level=3;
function inspect(s,q,scene,a){
  const origin=s.units[q.actor].position,cells=directed(s,q,scene,a,'cone',30);
  laneReady(s,a);
  check(['push','pull'].includes(a.mode)&&a.includeOrigin===false);
  const ids=victims(s,scene,a,origin,cells,'con'),moves=[];
  const included=new Set(cells.map(key));
  for(const [k,u] of Object.entries(s.units)){
    const object=u.kind==='object';
    if(object){
      if(u.place!==a.place||u.carriedBy||u.wornBy||u.destroyed||!included.has(key(u.position)))continue;
      check(typeof u.secured==='boolean');
      if(u.secured)continue;
      check(Array.isArray(u.occupiedCells)||((u.width??1)===1));
      if(!((u.occupiedCells??[u.position]).every(p=>included.has(key(p)))))continue;
      check((u.occupiedCells??[u.position]).length===1);
    }else if(!ids.some(x=>x.id===k))continue;
    const sign=a.mode==='push'?1:-1;
    const path=lane(s,a,k,p=>distance(p,origin),q.rank,sign);
    moves.push({id:k,path,object});
  }
  return {cells,ids,moves};
}
function apply(s,c,plan,dc,draw,scene){
  const events=hit(s,c,plan.ids,'con','force',c.rank+3,6,dc,draw,scene);
  return {events,moved:force(s,plan,events)};
}
const handler=lookup=>instant({id,level,components:'VS',shape:'cone',range:30,save:true,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler});
