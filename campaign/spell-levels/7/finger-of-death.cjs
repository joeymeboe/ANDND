'use strict';
// PHB 241. Falling to zero alone is insufficient. Only a death recorded
// by this damage transaction can reserve the next caster turn.
const {instant,creature,named,hit,save,dice,check,World,Conditions}=require('../../dm-spell-instant.cjs');
const {subject,valid}=require('../../spell-rulings/host.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const Called=require('../../dm-spell-called.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='finger-of-death',level=7,target={kind:'creature',sight:true,range:60};
function measure(s,q,scene){
  const a=named(s,q),k=q.targets[0],u=creature(s,k,'con');
  check(k===a.target&&a.place===scene.id&&a.place===u.place&&u.place===s.units[q.actor].place&&
    s.revision===scene.revision&&a.typeReviewed===true&&Conditions.knownType(u.type)&&
    !Conditions.traits(s,q.actor).blinded&&a.formResolved===true&&!s.transforms?.[k]&&
    Number.isSafeInteger(s.turnSerial)&&s.turnSerial>=0);
  const {positions}=World.bind(scene,q.actor,target,q.targets);
  check(key(positions[0])===key(s.units[q.actor].position)&&key(positions[1])===key(u.position));
  const humanoid=u.type==='humanoid';
  if(humanoid)check(valid(u.origin)&&a.origin===u.origin&&Number.isSafeInteger(a.nextCasterTurn)&&
    a.nextCasterTurn>s.turnSerial&&!u.fingerDeath&&!u.raisedAs);
  return {k,positions,place:u.place,type:u.type,hp:u.hp,maxHp:u.maxHp,turn:s.turnSerial,
    ...(humanoid?{origin:u.origin,due:a.nextCasterTurn}:{})};
}
function apply(s,c,m,dc,draw,scene){
  const u=s.units[m.k],part={type:'necrotic',...dice(draw,8,7,30)};
  const event={id:m.k,...save(s,m.k,'con',dc,draw,scene)};
  hit(s,event,part,draw,scene);
  if(m.type==='humanoid'&&u.dead===true&&u.hp===0&&!event.ward&&event.delta?.damage>0){
    u.fingerDeath={caster:c.actor,instance:c.instance,origin:m.origin,due:m.due,
      place:m.place,position:m.positions[1]};
    event.riseDue=m.due;
  }
  return [event];
}
function rise(s,e){
  reviewed(s,e);
  const u=subject(s,e.target),d=u.fingerDeath;
  check(d&&e.kind==='rise'&&e.spell===id&&e.instance===d.instance&&e.actor===d.caster&&
    e.actor===s.turn.active&&e.turn===s.turnSerial&&e.turn===d.due&&e.startVerified===true&&
    !s.focusSave&&e.origin===d.origin&&d.origin===u.origin&&u.dead===true&&u.hp===0&&
    u.type==='humanoid'&&!u.raisedAs&&!u.dust&&!u.destroyed&&!u.called&&!u.owner&&!s.raised?.[e.target]&&
    e.place===d.place&&d.place===u.place&&key(u.position)===key(d.position)&&
    e.bodyApproved===true&&e.placementVerified===true&&e.templatesApproved===true&&
    e.contactFree===true&&Array.isArray(e.roster)&&e.roster.length===1);
  const row=Called.body(s,e,0);
  check(row.ref.species==='zombie'&&row.ref.type==='undead'&&row.ref.page===316&&row.ref.width===1&&
    !(row.id in s.units)&&!(row.id in s.casters)&&!Object.values(s.units).some(v=>v!==u&&v.origin===d.origin));
  const n=structuredClone(s),original=n.units[e.target];
  delete original.fingerDeath;
  original.occupies=false;original.raisedAs=row.id;
  Object.assign(row.unit,{position:{...d.position},owner:e.actor,team:'ally',
    origin:{spell:id,instance:d.instance,body:e.target,identity:d.origin}});
  Called.measured(n,e,[row]);
  Called.register(n,{id,rank:level,actor:d.caster,instance:d.instance},[row],null);
  n.revision++;
  return Links.reconcile(s,n);
}
// A permanent verbal order is not Animate Dead's timed mental command.
// The encounter host adjudicates comprehension and what the zombie can do.
function command(s,e){
  check(e.kind==='command'&&s.calls?.length);
  const {out,g}=Called.step(s,e,id);
  Called.orders(s,e,g);
  const k=g.members[0],u=subject(s,k),d=u.origin;
  check(g.members.length===1&&g.until===null&&e.verbal===true&&e.heard===true&&e.understood===true&&
    Conditions.traits(s,e.actor).canSpeak&&!Conditions.traits(s,k).deafened&&u.owner===e.actor&&
    u.species==='zombie'&&d?.spell===id&&d.instance===g.instance&&s.units[d.body]?.raisedAs===k);
  out.units[k].order=e.order;
  return Links.reconcile(s,out);
}
module.exports=Object.freeze({...instant({id,level,target,components:'VS',type:'necrotic',
  subjects:m=>[m.k],measure,apply}),rise,command});
