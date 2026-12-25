'use strict';
// XGE p. 170. Only the initial packet scales. The second packet is tied
// to the failed target, independent of position and the caster's focus.
const {completed}=require('../../spell-engine/completion.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const id='vitriolic-sphere',level=4;
const check=v=>{if(!v)throw Error('Invalid acid boundary.')};
function spec({rank}){
  check(Number.isSafeInteger(rank)&&rank>=4&&rank<=7);
  return {target:{kind:'point',range:150,sight:false,area:{shape:'sphere',size:20}},
    material:{id:'giant-slug-bile'},save:{ability:'dex',half:true},damage:{type:'acid',count:2*rank+2,sides:4}};
}
function schedule(before,after){
  const c=completed(before,after);
  if(c?.id!==id)return after;
  check(Number.isSafeInteger(before.turnNo)&&before.turnNo===after.turnNo);
  const next=structuredClone(after);
  for(const e of after.last.events){
    check(typeof e.save?.passes==='boolean');
    if(e.save.passes||after.units[e.id].dead)continue;
    const rows=next.acidDue??=[];
    check(!rows.some(t=>t.target===e.id&&t.instance===c.instance));
    rows.push({instance:c.instance,rank:c.rank,caster:c.actor,target:e.id,since:before.turnNo});
  }
  return next;
}
// A turn owner supplies the current global turn serial. Consume the whole
// due group in one transaction. Ambiguous overlap needs a stacking ruling.
function settle(s,e,draw){
  check(s.revision===e.revision&&e.kind==='end-turn'&&Number.isSafeInteger(e.turn)&&e.turn===s.turnNo&&
    e.actor===s.turn.active&&s.units[e.actor]);
  const rows=(s.acidDue??[]).filter(t=>t.target===e.actor&&t.since<e.turn);
  if(!rows.length)return {state:s,events:[]};
  check(rows.length===1);
  const state=structuredClone(s),events=[];
  state.acidDue=state.acidDue.filter(t=>t.target!==e.actor||t.since>=e.turn);
  if(!state.acidDue.length)delete state.acidDue;
  if(!state.units[e.actor].dead){
    const event={id:e.actor,instance:rows[0].instance,spell:id};
    damage(state,event,{type:'acid',...dice(draw,4,5)}, {},draw);events.push(event);
  }
  return {state,events};
}
module.exports=Object.freeze({id,level,spec,schedule,settle});
