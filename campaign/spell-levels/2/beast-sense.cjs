'use strict';
// PHB 217. Switching the observer does not move the caster or transfer
// languages. The host still owns the beast's current sensory permissions.
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {permits}=require('../3/nondetection.cjs');
const Senses=require('../../spell-rulings/senses.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='beast-sense',seconds=3600;
function inspect(s,q,o,scene,frame){
  const [k]=q.targets,u=subject(s,k);
  check(q.targets.length===1&&k===o.target&&o.touch===true&&o.place===u.place&&u.type==='beast'&&
    u.willing===true&&!u.dead&&k!==q.actor);
  return {target:k,positions:frame.positions};
}
function apply(s,c,d){
  if(!permits(s,{reviewed:true,permitted:true,revision:s.revision,stamp:s.sceneStamp,
    subject:d.target,kind:'creature',method:'divination-target'}))return;
  s.effects.push({spell:id,instance:c.instance,rank:c.rank,caster:c.actor,target:d.target,
    listening:false,concentration:true,start:s.clock,until:s.clock+seconds});
}
function channel(s,e){
  sync(s,e);
  const link=s.effects.find(x=>x.spell===id&&x.caster===e.actor&&x.instance===e.instance&&
    x.concentration&&!x.suppressed&&Conditions.inTime(s,x));
  check(link&&link.target===e.origin&&e.reviewed===true&&!s.interrupt&&!s.pending&&!s.focusSave&&
    !s.turn.prompt&&subject(s,e.origin).type==='beast'&&!s.units[e.origin].dead);
  return link;
}
function change(s,e){
  channel(s,e);
  check(e.turn===s.turnSerial&&Conditions.traits(s,e.actor).canAct);
  const turn=Timing.use(s.turn,e.actor,'action',0);
  const out=Senses.change(s,e,{revision:e.revision,actor:e.actor,spent:'action'});
  out.turn=turn;
  return out;
}
function observe(s,e){
  const r=channel(s,e),u=subject(s,r.target);
  check(e.place===u.place&&s.places?.[e.place]?.authorized===true&&Array.isArray(e.facts));
  const observations=e.facts.filter(f=>f.actor===e.actor&&f.revision===e.revision&&f.stamp===e.stamp&&
    f.place===u.place&&f.pathReviewed===true&&f.omitFromMemory!==true);
  return Senses.observe(s,e.actor,e.instance,{...e,observations});
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'action'],range:['point','touch',null],
  target:{kind:'creature',range:5,sight:false},duration:['timed','hour',1],seconds,
  focus:true,components:'S',inspect,apply}),change,observe});
