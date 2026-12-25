'use strict';
// XGE p. 156. Require a complete host ledger for both steed spells.
const {ceremony,check,valid,authorize,arrival,register,step,turn,action,clean,distance,
  n,equal,orders}=require('../../dm-spell-called.cjs');
const id='find-greater-steed',level=4;
const forms=['griffon','pegasus','peryton','dire-wolf','rhinoceros','saber-toothed-tiger'];
function inspect(s,q,o,scene){
  authorize(s,q,o,scene);
  const {id:member,ref,unit}=arrival(s,q,o),type=o.spirit;
  check(o.bondsReviewed===true&&Object.hasOwn(s.steedBonds,q.actor)&&
    forms.includes(ref.species)&&ref.width===(ref.species==='peryton'?1:2)&&
    ['celestial','fey','fiend'].includes(type)&&n(ref.int)&&ref.int>0&&ref.int<=30&&
    Array.isArray(ref.languages)&&ref.languages.every(valid));
  if(ref.int<=5)check(valid(o.language)&&s.units[q.actor].languages.includes(o.language));
  else check(!Object.hasOwn(o,'language'));
  const bond={spell:id,member,digest:o.roster[0].digest,type,language:o.language??null};
  const old=s.steedBonds[q.actor];
  check(old===null||old.absent===true&&equal(old.bond,bond)&&
    s.calls?.some(g=>g.spell===id&&g.caster===q.actor&&g.instance===old.instance&&!g.members.length));
  check(!(s.calls??[]).some(g=>g.caster===q.actor&&['find-steed',id].includes(g.spell)&&g.members.length));
  Object.assign(unit,{type,owner:q.actor,loyal:true,scores:{int:Math.max(ref.int,6)},
    understands:[...new Set([...ref.languages,...o.language?[o.language]:[]])]});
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
function finishGroup(s,e){
  const {out,g}=step(s,e,id,false);
  const b=out.steedBonds[e.actor];
  check(b.instance===e.instance&&['zero','dismiss','release'].includes(e.cause));
  if(e.cause==='zero')check(!b.absent&&s.units[b.bond.member].hp===0);
  else{turn(s,e);action(out)}
  if(!b.absent){
    const k=b.bond.member,u=s.units[k];
    check(e.gearClear===true&&e.dismounted===true&&!u.items?.length&&!u.rider&&
      !s.effects.some(t=>t.target===k||t.caster===k));
    g.members=[];delete out.units[k];b.absent=true;
  }else check(e.cause==='release');
  if(e.cause==='release'){clean(out,g);out.steedBonds[e.actor]=null}
  return out;
}
module.exports=Object.freeze({...ceremony({id,level,casting:[10,'minute'],range:['point','feet',30],
  target:{kind:'point',range:30,sight:false},components:'VS',inspect,apply}),command,finishGroup});
