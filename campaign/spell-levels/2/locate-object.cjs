'use strict';
// PHB 256. Only a trusted survey can assert completeness and crossings.
// Match the closest subject first, then apply its wards and intervening lead.
const {ceremony,check,Conditions}=require('../../dm-spell-ceremony.cjs');
const {stamp,sync}=require('../../spell-rulings/host.cjs');
const {permits}=require('../3/nondetection.cjs');
const id='locate-object',seconds=600;
const bearing=x=>['north','northeast','east','southeast','south','southwest','west','northwest',
  'above','below','here'].includes(x);
function nearest(s,rows,feet){
  check(Array.isArray(rows));
  for(const r of rows)check(r.matches===true&&Number.isFinite(r.feet)&&r.feet>=0&&
    typeof r.blocked==='boolean'&&typeof r.permitted==='boolean');
  const min=Math.min(...rows.map(r=>r.feet));
  if(min>feet)return null;
  const ties=rows.filter(r=>r.feet===min);
  const picks=ties.length===1?ties:ties.filter(r=>r.tieSelected===true);
  check(picks.length===1);
  const [r]=picks;
  if(r.blocked||!r.permitted)return null;
  if(r.subject&&!permits(s,{revision:s.revision,stamp:s.sceneStamp,reviewed:true,permitted:true,
    subject:r.subject,method:'divination-target',kind:s.units[r.subject]?.kind??'creature'}))return null;
  check(bearing(r.bearing));
  return r;
}
function inspect(s,q,o){
  check(stamp(o.ref)&&o.familiar===true&&['specific','kind'].includes(o.kind));
  if(o.kind==='specific')check(Number.isFinite(o.seenFeet)&&o.seenFeet>=0&&o.seenFeet<=30);
  return {ref:o.ref,query:o.kind};
}
function apply(s,c,seek){
  s.effects.push({caster:c.actor,target:c.actor,spell:id,instance:c.instance,rank:c.rank,seek,
    concentration:true,start:s.clock,until:s.clock+seconds});
}
function direction(s,e){
  sync(s,e);
  const r=s.effects.find(x=>x.spell===id&&x.caster===e.actor&&x.instance===e.instance&&
    x.concentration&&!x.suppressed&&Conditions.inTime(s,x));
  check(r&&e.observer===e.actor&&e.reviewed===true&&e.complete===true&&r.seek.ref===e.ref&&
    e.place===s.units[e.actor].place&&s.places?.[e.place]?.authorized===true&&Array.isArray(e.candidates));
  if(r.seek.query==='specific')check(e.candidates.length<=1);
  const pick=nearest(s,e.candidates,1000);
  if(!pick)return null;
  check(typeof pick.lead==='boolean'&&typeof pick.moving==='boolean');
  if(pick.lead)return null;
  if(pick.moving)check(bearing(pick.heading)&&pick.heading!=='here');
  return {direction:pick.bearing,...pick.moving?{movement:pick.heading}:{}};
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'action'],range:['point','self',null],
  target:{kind:'self',range:0},duration:['timed','minute',10],seconds,focus:true,
  material:'forked-twig',inspect,apply}),direction,nearest});
