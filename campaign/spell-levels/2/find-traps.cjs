'use strict';
// PHB 241. The map supplies a complete private hazard census. Report only
// reviewed categories of intentional harm, never counts, triggers or cells.
const {ceremony,check,subject}=require('../../dm-spell-ceremony.cjs');
const {localSenses,remember}=require('../../spell-rulings/knowledge.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const id='find-traps';
function inspect(s,q,o,scene){
  const u=subject(s,q.actor),seen=new Set();
  check(o.complete===true&&o.observer===q.actor&&Array.isArray(o.hazards)&&
    key(scene.entities.find(x=>x.id===q.actor).position)===key(u.position));
  if(localSenses(s,q.actor).blinded)return [];
  for(const r of o.hazards){
    check(typeof r.intentional==='boolean'&&typeof r.harmful==='boolean'&&typeof r.permitted==='boolean'&&
      r.place===o.place&&scene.cells.some(p=>key(p)===key(r.position)));
    if(!r.intentional||!r.harmful||!r.permitted||distance(u.position,r.position)>120)continue;
    const ray=scene.ray(u.position,r.position);
    check(typeof ray?.clear==='boolean'&&typeof ray.visible==='boolean');
    if(!ray.clear||!ray.visible)continue;
    check(r.generalOnly===true&&typeof r.nature==='string'&&/^[a-z][a-z -]{0,59}$/.test(r.nature));
    seen.add(r.nature);
  }
  return [...seen].sort();
}
function apply(s,c,results){
  if(!results.length)remember(s,c.actor,'You sense no traps in sight.');
  for(const nature of results)remember(s,c.actor,'You sense a trap that threatens '+nature+'.');
}
module.exports=Object.freeze(ceremony({id,level:2,casting:[1,'action'],range:['point','feet',120],
  target:{kind:'self',range:0},components:'VS',inspect,apply}));
