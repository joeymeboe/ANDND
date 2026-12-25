// PHB p. 265. The host approves the patron, actual arrival and agreement.
// A request never selects or commands the creature that answers.
'use strict';
const {check,subject,choice,valid}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {remember}=require('../../spell-rulings/knowledge.cjs');
const R=require('../../spell-world/relocation.cjs');
const id='planar-ally',level=6;
function inspect(s,q,a){
  const u=subject(s,q.actor);
  check(valid(a.patron)&&u.knownPowers?.includes(a.patron)&&valid(a.visitor)&&!s.units[a.visitor]&&
    (a.request===undefined||valid(a.request)&&u.knownServants?.includes(a.request))&&
    !s.planarServices?.[a.visitor]&&R.empty(s,u.place,a.position));
  const t=choice(s.planarVisitors,a.visitor);
  check(t.patron===a.patron&&t.approved===true&&t.available===true&&
    ['celestial','elemental','fiend'].includes(t.unit.type)&&!t.unit.dead&&t.unit.hp>0&&(t.unit.width??1)===1);
  R.measured(s,u.place,a.position);
  return {name:a.visitor,patron:a.patron,unit:t.unit,position:a.position,place:u.place};
}
function apply(s,r,facts){
  const {name,unit,place,position,patron}=facts;
  s.planarVisitors[name].available=false;
  s.units[name]={...unit,place,position};
  (s.planarServices??={})[name]={patron,caster:r.caster,instance:r.instance,status:'negotiating'};
  return {id:name};
}
// Suggested ordinary rates only. A reviewed settlement, including a gift,
// undertaking or waiver, is required independently of the guideline.
function terms(unit,count){
  check(['minute','hour','day'].includes(unit)&&Number.isSafeInteger(count)&&count>=1);
  const seconds=count*({minute:60,hour:3600,day:86400})[unit];
  check(seconds<=864000);
  return {seconds,suggestedCp:count*({minute:10000,hour:100000,day:1000000})[unit]};
}
function enter(s,e){
  H.reviewed(s,e);
  const out=structuredClone(s),r=choice(out.planarServices,e.visitor);
  check(e.actor===r.caster&&e.caster===r.caster&&e.instance===r.instance&&
    !subject(out,e.visitor).dead&&subject(out,e.visitor).hp>0);
  out.revision++;
  return {out,r};
}
function leave(out,e,r){
  check(e.returnApproved===true&&!out.effects.some(r=>r.caster===e.visitor||r.target===e.visitor));
  const visitor=choice(out.planarVisitors,e.visitor);
  const {place,position,...unit}=subject(out,e.visitor);
  visitor.unit=unit;
  delete out.units[e.visitor];
  delete out.planarServices[e.visitor];
  out.lastService={visitor:e.visitor,instance:r.instance,result:e.kind};
  return out;
}
function bargain(s,e){
  const {out,r}=enter(s,e);
  check(r.status==='negotiating');
  if(e.kind==='refuse')return leave(out,e,r);
  check(e.kind==='agree'&&e.communication===true&&e.accepted===true&&valid(e.task)&&typeof e.join==='boolean');
  const {seconds}=terms(e.unit,e.count);
  const paid=choice(out.servicePayments,e.receipt);
  check(paid.instance===r.instance&&paid.caster===e.actor&&paid.visitor===e.visitor&&paid.task===e.task&&
    paid.seconds===seconds&&paid.settled===true&&!paid.used&&
    ['gift','undertaking','waived','coin'].includes(paid.kind)&&Number.isSafeInteger(out.clock+seconds));
  if(paid.kind==='coin')check(Number.isSafeInteger(paid.copper)&&paid.copper>0);
  paid.used=true;
  Object.assign(r,{status:'enlisted',receipt:e.receipt,task:e.task,share:e.join,until:out.clock+seconds});
  return out;
}
function finish(s,e){
  const {out,r}=enter(s,e);
  check(r.status==='enlisted'&&((e.kind==='complete'&&e.fulfilled===true)||e.kind==='expire'&&s.clock>=r.until));
  if(e.report!==undefined){
    check(e.permitted===true&&e.communication===true);
    remember(out,e.actor,e.report);
  }
  return leave(out,e,r);
}
module.exports=Object.freeze({id,level,range:['point','feet',60],casting:[10,'minute'],inspect,apply,terms,bargain,finish});
