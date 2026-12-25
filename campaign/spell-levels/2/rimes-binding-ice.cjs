'use strict';
// FTD 21. The remaining ice impedes speed. It is not the restrained
// condition and a new casting does not replace a different formation.
const {check,subject}=require('../../spell-rulings/host.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const {instant}=require('../../spell-rulings/instant.cjs');
const {directed,victims,hit}=require('../../spell-rulings/bursts.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const freedom=require('../4/freedom-of-movement.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='rimes-binding-ice',level=2;
function inspect(s,q,scene,a){
  check(Number.isSafeInteger(s.clock+60));
  const cells=directed(s,q,scene,a,'cone',30);
  return {cells,ids:victims(s,scene,a,s.units[q.actor].position,cells,'con')};
}
function apply(s,c,plan,dc,draw,scene){
  const events=hit(s,c,plan.ids,'con','cold',c.rank+1,8,dc,draw,scene);
  for(const e of events){
    if(e.test.passes||s.units[e.id].dead)continue;
    s.effects.push({spell:id,caster:c.actor,target:e.id,rank:c.rank,instance:c.instance,
      concentration:false,instantaneous:true,start:s.clock,until:s.clock+60});
  }
  return {events};
}
function ice(s,k){
  return s.effects.filter(r=>r.spell===id&&r.target===k&&Conditions.inTime(s,r)&&!r.suppressed);
}
function hindered(s,k){
  return ice(s,k).length>0&&!freedom.active(s,k);
}
function free(s,e,scene){
  reviewed(s,e);
  const a=subject(s,e.actor),u=subject(s,e.target);
  const row=ice(s,e.target).find(r=>r.instance===e.instance&&r.caster===e.caster);
  check(row&&e.kind==='free'&&e.turn===s.turnNo&&s.turn.active===e.actor&&s.turn.actions>0&&
    Conditions.traits(s,e.actor).canAct&&!s.focusSave&&scene.id===a.place&&u.place===a.place&&
    scene.revision===s.revision&&[e.actor,e.target].every(k=>scene.entities.some(t=>
      t.id===k&&t.kind==='creature'&&key(t.position)===key(s.units[k].position))));
  if(e.actor!==e.target)check(e.reachReviewed===true&&Number.isSafeInteger(a.reachFeet)&&
    distance(a.position,u.position)<=a.reachFeet&&scene.known(e.actor,e.target)&&
    scene.ray(a.position,u.position,e.target)?.clear===true);
  const out=structuredClone(s);
  out.effects.splice(s.effects.indexOf(row),1);
  out.turn.actions--;out.revision++;
  return Links.reconcile(s,out);
}
const handler=lookup=>instant({id,level,components:'SM',shape:'cone',range:30,material:{id:'vial-of-meltwater'},
  save:true,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler,hindered,free});
