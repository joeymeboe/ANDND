'use strict';
// PHB p. 211. The host approves the appearance referenced by a private
// token. It cannot rewrite creature type, ancestry, statistics or equipment.
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {stamp,sync}=require('../../spell-rulings/host.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {dice,World,series}=require('../../dm-spell-instant.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='alter-self',integer=Number.isSafeInteger;
function option(s,k,o){
  const {mode}=o,u=subject(s,k);
  if(mode==='aquatic-adaptation')return {mode};
  if(mode==='change-appearance'){
    check(stamp(o.appearance)&&stamp(u.size)&&stamp(u.bodyPlan)&&
      o.size===u.size&&o.bodyPlan===u.bodyPlan&&o.appearanceReviewed===true);
    return {mode,appearance:o.appearance};
  }
  check(mode==='natural-weapons'&&['bludgeoning','piercing','slashing'].includes(o.damageType));
  return {mode,damageType:o.damageType};
}
function inspect(s,q,o,scene,frame){
  check(!q.targets.length&&scene.id===o.place&&scene.revision===s.revision&&
    key(frame.positions[0])===key(subject(s,q.actor).position));
  return {form:option(s,q.actor,o),position:frame.positions[0]};
}
function apply(s,c,{form}){
  s.effects.push({spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,
    start:s.clock,until:s.clock+3600,concentration:true,form});
}
function active(s,k){
  return s.effects.find(r=>r.spell===id&&r.caster===k&&r.target===k&&!r.suppressed&&Conditions.inTime(s,r));
}
function traits(s,k,walking){
  const form=active(s,k)?.form;
  if(!form)return null;
  if(form.mode==='aquatic-adaptation'){
    check(integer(walking)&&walking>=0);
    return {underwaterBreathing:true,swim:walking};
  }
  if(form.mode==='change-appearance')return {appearance:form.appearance};
  const str=subject(s,k).mods?.str,prof=s.casters[k]?.proficiency;
  check(integer(str)&&integer(prof)&&prof>0);
  return {ability:'str',type:form.damageType,count:1,sides:6,magical:true,proficient:true,
    attack:str+prof+1,flat:str+1};
}
function begin(s,e,kind){
  sync(s,e);
  const r=active(s,e.actor);
  check(r&&r.instance===e.instance&&e.kind===kind&&e.reviewed===true&&e.turn===s.turnNo&&
    integer(e.turn)&&s.turn.active===e.actor&&!s.review&&!s.pending&&!s.interrupt&&!s.turn.prompt&&
    !s.pendingFortune&&!s.focusSave&&!s.pendingFall&&Conditions.traits(s,e.actor).canAct);
  const n=structuredClone(s);
  n.turn=Timing.use(s.turn,e.actor,'action',0);
  return n;
}
function change(s,e){
  const n=begin(s,e,'change');
  active(n,e.actor).form=option(n,e.actor,e);
  n.revision++;
  return n;
}
// One approved ordinary unarmed strike. A separate host owns extra attacks,
// reach exceptions and any alternative ability score supplied by features.
function strike(s,e,scene,draw){
  const n=begin(s,e,'strike'),actor=e.actor,form=active(n,actor).form,u=subject(s,actor);
  check(form.mode==='natural-weapons'&&e.ordinary===true&&e.target!==actor&&scene.id===u.place&&
    scene.revision===s.revision&&subject(s,e.target).place===u.place);
  const frame=World.bind(scene,actor,{kind:'creature',range:5,sight:false},[e.target]);
  check(key(u.position)===key(frame.positions[0])&&key(s.units[e.target].position)===key(frame.positions[1]));
  const profile=traits(n,actor),rolls=[],die=series(rolls,draw);
  const Attacks=require('../../spell-engine/attacks.cjs');
  const event=Attacks.attackOnly(n,{actor},{...profile,weaponAttack:true},frame.result,die);
  if(event.attack.passes){
    const crit=event.attack.crit;
    const part={type:profile.type,...dice(die,profile.sides,profile.count,profile.flat,crit)};
    Attacks.damage(n,event,part,{crit,magical:true,auraScene:scene},die);
  }
  n.lastAlterSelf={actor,instance:e.instance,event,rolls};
  n.revision++;
  return require('../../spell-engine/links.cjs').reconcile(s,n);
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'action'],components:'VS',
  range:['point','self',null],target:{kind:'self',range:0},focus:true,
  duration:['timed','hour',1],seconds:3600,inspect,apply}),active,traits,change,strike});
