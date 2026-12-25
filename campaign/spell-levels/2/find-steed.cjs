'use strict';
// PHB p. 240. All mount permissions come from the roster and movement
// owners. The same host bond ledger also excludes an existing greater steed.
const {ceremony,check,valid,authorize,arrival,register,step,turn,action,clean,distance,
  n,equal,orders,subject}=require('../../dm-spell-called.cjs');
const id='find-steed';
const widths={warhorse:2,pony:1,camel:2,elk:2,mastiff:1};
function inspect(s,q,o,scene){
  authorize(s,q,o,scene);
  const {id:member,ref,unit}=arrival(s,q,o);
  check(o.bondsReviewed===true&&Object.hasOwn(s.steedBonds,q.actor)&&
    Object.hasOwn(widths,ref.species)&&ref.width===widths[ref.species]&&ref.type==='beast'&&
    ['celestial','fey','fiend'].includes(o.spirit)&&n(ref.int)&&ref.int>0&&ref.int<=30&&
    Array.isArray(ref.languages)&&ref.languages.every(valid));
  const understands=new Set(ref.languages);
  if(ref.int<=5){
    check(valid(o.language)&&subject(s,q.actor).languages.includes(o.language));
    understands.add(o.language);
  }else check(o.language===undefined);
  const bond={spell:id,member,digest:o.roster[0].digest,type:o.spirit,language:o.language??null};
  const old=s.steedBonds[q.actor];
  if(old!==null)check(old?.absent===true&&equal(old.bond,bond)&&
    s.calls?.some(g=>g.instance===old.instance&&g.spell===id&&g.caster===q.actor&&!g.members.length));
  check(!s.calls?.some(g=>g.caster===q.actor&&[id,'find-greater-steed'].includes(g.spell)&&g.members.length));
  Object.assign(unit,{type:o.spirit,owner:q.actor,loyal:true,scores:{int:Math.max(ref.int,6)},
    understands:[...understands]});
  return {rows:[{id:member,unit}],bond};
}
function apply(s,c,{rows,bond}){
  const old=s.steedBonds[c.actor];
  if(old)clean(s,s.calls.find(g=>g.instance===old.instance));
  register(s,c,rows,null);
  s.steedBonds[c.actor]={instance:c.instance,bond,absent:false};
}
function command(s,e){
  const {out,g}=step(s,e,id);orders(s,e,g);
  const k=g.members[0];
  check(e.telepathic===true&&distance(s.units[e.actor].position,s.units[k].position)<=5280);
  out.units[k].order=e.order;
  return out;
}
// Bind a single additional recipient for a host-verified self-only spell.
// The effect owner must support the second target and share the original cost.
function partner(s,e){
  const {g}=step(s,e,id),k=g.members[0],u=subject(s,k);
  check(u.rider===e.actor&&u.place===s.units[e.actor].place&&e.shareable===true&&
    e.singleSelf===true&&e.accepted===true&&equal(e.targets,[e.actor]));
  return k;
}
function finishGroup(s,e){
  const {out,g}=step(s,e,id,false),b=out.steedBonds[e.actor];
  check(b?.instance===e.instance&&['zero','dismiss','release'].includes(e.cause));
  if(e.cause==='zero')check(!b.absent&&subject(s,b.bond.member).hp===0);
  else{turn(s,e);action(out)}
  if(!b.absent){
    const k=b.bond.member,u=subject(s,k);
    check(e.gearClear===true&&e.dismounted===true&&!u.items?.length&&!u.rider&&
      !s.effects.some(t=>t.target===k||t.caster===k));
    g.members=[];delete out.units[k];b.absent=true;
  }else check(e.cause==='release');
  if(e.cause==='release'){clean(out,g);out.steedBonds[e.actor]=null}
  return out;
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[10,'minute'],range:['point','feet',30],
  target:{kind:'point',range:30,sight:false},components:'VS',inspect,apply}),command,finishGroup,partner});
