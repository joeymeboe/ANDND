'use strict';
// AI p. 75. A private observer's estimate is independent of inventory,
// an actual price, ownership, the witness list and business decisions.
const {ceremony,check,valid,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const id='distort-value',seconds=28800;
function inspected(s,item){
  check(valid(item)&&Object.hasOwn(s.appraisals??{},item));
  const obj=s.appraisals[item];
  check(obj.present===true&&obj.kind==='object'&&obj.verified===true&&obj.id===item&&
    Number.isSafeInteger(obj.copper)&&obj.copper>=0&&obj.copper<=Number.MAX_SAFE_INTEGER/2);
  return obj;
}
function inspect(s,q,o){
  const item=o.item,v=inspected(s,item);
  check(o.touch===true&&v.place===o.place&&o.identified===true&&
    (v.holder===q.actor||!v.holder&&v.at&&distance(subject(s,q.actor).position,v.at)<=5)&&
    ['raise','lower'].includes(o.change)&&Array.isArray(v.inches)&&v.inches.length===3&&
    v.inches.every(n=>Number.isFinite(n)&&n>0&&n<=12*q.rank));
  const routes=s.casters[q.actor].grants.filter(g=>g.id===id&&g.mode===q.mode&&g.rank===q.rank&&g.provider===q.provider);
  check(routes.length===1&&Number.isSafeInteger(routes[0].dc)&&routes[0].dc>0);
  check(!v.illusion||!Conditions.inTime(s,v.illusion));
  return {item,dc:routes[0].dc,change:o.change,snapshot:structuredClone(v)};
}
function apply(s,c,d){
  const x=inspected(s,d.item);
  x.illusion={caster:c.actor,spell:id,instance:c.instance,change:d.change,dc:d.dc,start:s.clock,
    until:s.clock+seconds,rank:c.rank,identified:[]};
}
function current(s,e){
  sync(s,e);
  const v=inspected(s,e.item),t=v.illusion;
  check(e.reviewed===true&&e.canInspect===true&&v.place===subject(s,e.actor).place&&t?.spell===id&&
    e.instance===t.instance&&Conditions.inTime(s,t)&&!t.suppressed);
  return v;
}
function estimate(s,e){
  const {copper,illusion:t}=current(s,e);
  if(t.identified.includes(e.actor))return {numerator:copper,denominator:1};
  return t.change==='raise'?{numerator:copper*2,denominator:1}:{numerator:copper,denominator:2};
}
function examine(s,e,draw){
  const t=current(s,e).illusion;
  check(e.skill==='investigation'&&e.ability==='int'&&Number.isSafeInteger(e.mod)&&e.mod>=-5&&e.mod<=40&&
    !t.identified.includes(e.actor)&&e.ordinary===true&&Number.isSafeInteger(e.serial)&&e.serial>(t.serial??0));
  const die=draw(20);check(Number.isSafeInteger(die)&&die>=1&&die<=20);
  const out=structuredClone(s);out.revision++;
  const row=out.appraisals[e.item].illusion;
  row.serial=e.serial;
  const success=die+e.mod>=t.dc;
  if(success)row.identified.push(e.actor);
  out.lastAppraisal={actor:e.actor,instance:e.instance,die,success};
  return out;
}
module.exports=Object.freeze({...ceremony({id,level:1,casting:[1,'minute'],components:'V',
  range:['point','touch',null],target:{kind:'self',range:0},duration:['timed','hour',8],
  seconds,inspect,apply}),examine,estimate});
