'use strict';
// EGW p. 187. Freeze the primary and secondary lists before either takes
// damage. A secondary save succeeds for zero. The caster is not immune.
const {check}=require('../../spell-rulings/host.cjs');
const {instant}=require('../../spell-rulings/instant.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const {directed,victims,hit,lane,laneReady,force}=require('../../spell-rulings/bursts.cjs');
const id='gravity-fissure',level=6;
function inspect(s,q,scene,a){
  const origin=s.units[q.actor].position,cells=directed(s,q,scene,a,'line',100);
  laneReady(s,a);check(cells.length);
  const ids=victims(s,scene,a,origin,cells,'con'),moves=[];
  const included=new Set(cells.map(key));
  const dist=p=>Math.min(...cells.map(v=>distance(v,p)));
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==a.place||u.dead||u.kind==='object'||included.has(key(u.position))||dist(u.position)>10)continue;
    const near=cells.some(v=>distance(v,u.position)<=10&&scene.ray(v,u.position,k)?.clear===true);
    if(!near)continue;
    check(Number.isSafeInteger(u.saves?.con));
    ids.push({id:k,cover:0,secondary:true});
    const path=lane(s,a,k,dist,dist(u.position)/5,-1);
    moves.push({id:k,path,object:false});
  }
  return {ids,cells,moves};
}
function apply(s,c,plan,dc,draw,scene){
  const events=hit(s,c,plan.ids,'con','force',c.rank+2,8,dc,draw,scene);
  return {events,moved:force(s,plan,events)};
}
const handler=lookup=>instant({id,level,components:'VSM',shape:'line',range:100,
  material:{id:'iron-filings'},save:true,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler});
