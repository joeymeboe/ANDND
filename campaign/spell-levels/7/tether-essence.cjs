'use strict';
// EGW 189. One paid link with two dispellable ends. Apply an actual HP
// gain once. Damage copies start at the original recipient's damage taken,
// before temporary HP. Never feed that copy back to its source.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,creature,named,series,World,Conditions}=require('../../dm-spell-instant.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {healTarget}=require('../../spell-engine/rolls.cjs');
const id='tether-essence',level=7,seconds=3600;
const target={kind:'creature',range:60,sight:true,min:2,max:2};
function spec(row){
  check(row.id===id&&row.level===level&&equal(row.casting,[[1,'action']])&&
    equal(row.range,['point','feet',60])&&equal(row.duration,[['timed','hour',1]])&&
    equal(row.saves,['constitution'])&&row.components.join('')==='VSM'&&row.costCp===25000&&
    row.tags.includes('concentration')&&row.tags.includes('dunamancy')&&row.consumes===true);
  return {local:true,component:{verbal:true,somatic:true,
    material:{id:'platinum-cord',minCopper:25000,consume:true}},target,focus:true,seconds};
}
function measure(s,q,scene,dc){
  const {place,subjects,voluntary}=named(s,q);
  check(q.id===id&&q.rank===level&&!Object.hasOwn(q,'condition')&&equal(subjects,q.targets)&&
    s.places?.[place]?.authorized===true&&s.units[q.actor].place===place&&Number.isSafeInteger(dc)&&
    Array.isArray(voluntary)&&voluntary.length===2&&voluntary.every(v=>typeof v==='boolean'));
  const {positions}=World.bind(scene,q.actor,target,subjects);
  const recipients=subjects.map((k,i)=>{
    const u=creature(s,k,'con');
    check(u.place===place&&u.hp>0&&!s.effects.some(r=>r.spell===id&&r.target===k&&
      r.caster!==q.actor&&Conditions.inTime(s,r)));
    return {id:k,con:u.saves.con,voluntary:voluntary[i]};
  });
  return {ids:subjects.slice(),dc,place,recipients,positions,close:distance(positions[1],positions[2])<=30};
}
function bind(s,q,scene,components,grant,debit){
  check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool&&
    components.method==='item'&&components.consume===true);
  return {result:measure(s,q,scene,grant.dc)};
}
function finish(before,after,scene,result,draw){
  const c=completed(before,after);
  check(c?.id===id&&!after.last.local&&equal(result,measure(before,after.last.choice,scene,result.dc)));
  const out=structuredClone(after),die=series(out.last.rolls,draw);
  const events=result.recipients.map(r=>({id:r.id,save:r.voluntary?
    {passes:false,voluntary:true,die:[]}:require('../5/circle-of-power.cjs').save(out,scene,r.id,
      {key:'con',dc:result.dc,magical:true,half:false,cover:0,causes:[],disadvantage:result.close},die).save}));
  const linked=events.every(r=>!r.save.passes);
  if(linked)for(const [i,k] of c.targets.entries())
    out.effects.push({spell:id,target:k,partner:c.targets[1-i],caster:c.actor,rank:level,instance:c.instance,
      concentration:true,start:out.clock,until:out.clock+seconds});
  out.last.local={id,instance:c.instance,linked};out.last.events=events;
  return out;
}
function counterpart(s,r){
  return s.effects.find(e=>e.spell===id&&e.caster===r.caster&&e.instance===r.instance&&
    e.target===r.partner&&e.partner===r.target&&e.target!==e.partner&&e.until===r.until);
}
function partner(s,k){
  const rows=s.effects.filter(e=>e.spell===id&&e.target===k&&!e.suppressed&&Conditions.inTime(s,e));
  if(!rows.length)return null;
  const [r]=rows,other=counterpart(s,r);
  check(rows.length===1&&other&&r.concentration&&other.concentration);
  return other.suppressed||!Conditions.inTime(s,other)?null:other.target;
}
function reconcile(s){
  const effects=s.effects.filter(r=>r.spell!==id||counterpart(s,r)&&
    [r.target,r.partner].every(k=>s.units[k].hp>0&&!s.units[k].dead));
  return effects.length===s.effects.length?s:{...s,effects};
}
function restore(s,k,amount){
  const other=partner(s,k),n=healTarget(s,k,amount);
  if(other&&n)healTarget(s,other,n);
  return n;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,partner,restore,reconcile});
