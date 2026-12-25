'use strict';
// IDRotF p. 318. The spell is instantaneous. Natural thawing belongs
// to the world, with no duration or concentration link to expire.
const {check,valid}=require('../../spell-rulings/host.cjs');
const {instant}=require('../../spell-rulings/instant.cjs');
const {directed,victims,hit}=require('../../spell-rulings/bursts.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const id='frost-fingers',level=1;
function inspect(s,q,scene,a){
  // Pending prose review, the indexed freeze trigger is scoped to
  // nonmagical liquid objects neither worn nor carried. Treat a held
  // object as carried. The host attests complete, one-cell coverage.
  check(a.liquidsReviewed===true);
  const origin=s.units[q.actor].position,cells=directed(s,q,scene,a,'cone',15);
  const ids=victims(s,scene,a,origin,cells,'con'),freeze=[];
  const area=new Set(cells.map(key));
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==a.place||u.kind!=='object'||u.destroyed||u.liquid!==true)continue;
    const owners=[u.wornBy,u.carriedBy,u.heldBy];
    check(owners.every(v=>v===null||valid(v)));
    if(owners.some(Boolean))continue;
    check((u.width??1)===1&&scene.cells.some(p=>key(p)===key(u.position)));
    if(!area.has(key(u.position)))continue;
    const ray=scene.ray(origin,u.position,k);
    check(typeof ray?.clear==='boolean'&&typeof u.magical==='boolean');
    if(ray.clear&&!u.magical)freeze.push(k);
  }
  const auras=Saves.hasAuras(s)?Saves.measure(s,{save:{ability:'con',half:true},damage:{type:'cold'}},
    {ids:ids.map(r=>r.id)},scene):null;
  return {cells,ids,freeze,auras};
}
function apply(s,c,plan,dc,draw,scene){
  const events=hit(s,c,plan.ids,'con','cold',c.rank+1,8,dc,draw,scene);
  for(const k of plan.freeze)Object.assign(s.units[k],{liquid:false,frozen:true,frozenBy:{spell:id,instance:c.instance}});
  return {events,frozen:plan.freeze};
}
const handler=lookup=>instant({id,level,components:'VS',shape:'cone',range:15,save:true,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler});
