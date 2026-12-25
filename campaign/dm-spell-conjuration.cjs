'use strict';
// Trusted roster entries only. No client provides a template or an actor.
// Host resolves attacks and produces the initiative order after any ties.
const {ceremony,check,valid,subject,Conditions}=require('./dm-spell-ceremony.cjs');
const {sync}=require('./spell-rulings/host.cjs');
const {empty,measured}=require('./spell-world/relocation.cjs');
const {key,distance}=require('./spell-world/geometry.cjs');
const id='conjure-elemental';
function roster(s,q,o,scene,type,budget){
  const units=o.roster;
  check(Object.values(s.units).every(u=>u.place!==o.place||(u.width??1)===1));
  check(o.placement===true&&o.contactFree===true&&o.templatesApproved===true&&
    Array.isArray(units)&&units.length===budget.count&&new Set(units.map(u=>u.id)).size===units.length&&
    new Set(units.map(u=>key(u.position))).size===units.length);
  for(const u of units){
    check(valid(u.id)&&!(u.id in s.units)&&valid(u.template)&&u.place===o.place&&
      u.kind==='creature'&&u.type===type&&!u.dead&&!u.owner&&u.occupies!==false&&(u.width??1)===1&&
      Number.isSafeInteger(u.hp)&&u.hp===u.maxHp&&u.hp>0&&Number.isSafeInteger(u.initiativeMod)&&
      Number.isFinite(u.cr)&&u.cr>=0&&u.cr<=budget.max&&
      empty(s,o.place,measured(s,o.place,u.position)));
    if(!budget.area)check(distance(s.units[q.actor].position,u.position)<=budget.feet&&
      scene.knownPoint(q.actor,u.position)&&scene.ray(s.units[q.actor].position,u.position).visible===true&&
      scene.ray(s.units[q.actor].position,u.position).clear===true);
    else check(budget.area.some(p=>distance(p,u.position)<=10&&scene.ray(p,u.position).clear===true));
  }
  // This branch rolls one initiative for identical creatures. Mixed groups
  // need reviewed tie and modifier rules before using a shared result.
  check(units.every(u=>u.initiativeMod===units[0].initiativeMod&&u.template===units[0].template));
  return units;
}
function create(s,c,units,draw){
  const {actor:caster,instance,rank,id:spell}=c;
  const total=draw(20)+units[0].initiativeMod;
  const until=s.clock+3600;
  const row={caster,instance,spell,rank,until,start:s.clock,initiative:total,members:units.map(u=>u.id),hostile:false};
  for(const u of units){
    s.units[u.id]={...structuredClone(u),owner:caster,order:'defend',origin:{spell,instance,caster}};
  }
  (s.conjurations??=[]).push(row);
  s.effects.push({spell,caster,instance,target:caster,rank,concentration:true,start:s.clock,until});
}
function group(s,e){
  sync(s,e);
  const r=s.conjurations?.find(g=>g.instance===e.instance);
  check(r&&e.authorized===true&&r.caster===e.actor&&e.spell===r.spell&&!s.interrupt&&!s.pending&&
    r.members.every(k=>subject(s,k).origin?.instance===r.instance));
  return r;
}
function match(g,t){return t.spell===g.spell&&t.caster===g.caster&&t.instance===g.instance}
function command(s,e){
  const g=group(s,e),link=s.effects.find(t=>match(g,t));
  check(!g.hostile&&link&&Conditions.inTime(s,link)&&!link.suppressed&&
    Conditions.traits(s,e.actor).canSpeak&&e.heard===true&&e.verbal===true&&valid(e.order)&&
    Array.isArray(e.targets)&&e.targets.length>0&&new Set(e.targets).size===e.targets.length);
  const out=structuredClone(s);
  for(const k of e.targets){
    check(g.members.includes(k)&&s.units[k].hp>0&&s.units[k].place===s.units[e.actor].place);
    out.units[k].order=e.order;
  }
  out.revision++;return out;
}
// Use at a verified boundary. Never turn a merely missing link or a
// suppressed effect into an authorized hostile actor or a dismissal.
function finish(s,e){
  const g=group(s,e),out=structuredClone(s),row=out.conjurations.find(r=>r.instance===g.instance);
  const link=s.effects.find(t=>match(g,t));
  if(e.cause==='zero'){
    check(g.members.includes(e.target)&&s.units[e.target].hp===0);
    row.members=row.members.filter(k=>k!==e.target);
    delete out.units[e.target];
  }else if(e.cause==='focus'){
    check(!link&&!g.hostile&&e.breakVerified===true&&s.clock<g.until);
    if(g.spell===id){
      row.hostile=true;
      for(const k of row.members){
        delete out.units[k].owner;
        delete out.units[k].order;
        out.units[k].hostileTo=g.caster;
      }
    }else row.members=[];
  }else{
    check(e.cause==='expiry'&&s.clock>=g.until||
      e.cause==='dispelled'&&!g.hostile&&e.dispelVerified===true);
    row.members=[];
  }
  if(!row.members.length){
    for(const k of g.members)delete out.units[k];
    out.effects=out.effects.filter(x=>!match(g,x));
    out.conjurations=out.conjurations.filter(t=>t!==row);
  }
  out.revision++;
  return out;
}
function many(spell){
  const nature=spell==='conjure-woodland-beings',range=nature?60:90;
  check(nature||spell==='conjure-minor-elementals');
  const inspect=(s,q,o,scene)=>{
    check([1,2,4,8].includes(o.group));
    if(q.rank===7){
      // Only an explicit table decision may choose the literal printed
      // thresholds. No silent inheritance of rank six, or client override.
      const ruling=s.conjurationRulings?.[spell];
      check(ruling?.reviewed===true&&ruling.edition===s.casters[q.actor].edition&&
        ruling.spell===spell&&ruling.rank===7&&ruling.rule==='printed-thresholds'&&
        valid(ruling.receipt)&&o.ruling===ruling.receipt);
    }else check(o.ruling===undefined);
    const count=o.group*(q.rank===6?2:1);
    const units=roster(s,q,o,scene,nature?'fey':'elemental',{count,max:2/o.group,feet:range});
    check(key(q.point)===key(units[0].position));
    return units;
  };
  const h=ceremony({id:spell,level:4,casting:[1,nature?'action':'minute'],
    range:['point','feet',range],target:{kind:'point',range,sight:true},
    components:nature?'VSM':'VS',material:nature?'holly-berries':undefined,duration:['timed','hour',1],
    seconds:3600,focus:true,inspect,apply:create});
  function bind(s,q,scene,plan,grant,debit){
    const b=h.bind(s,q,scene,plan,grant,debit);
    if(nature&&plan.method==='item'){
      const berries=s.casters[q.actor].components.items.find(t=>t.id===plan.itemId);
      check(berries?.type==='holly-berries'&&berries.quantity>=b.result.data.length);
    }
    return b;
  }
  return Object.freeze({...h,bind,finishGroup:finish,command});
}
module.exports={roster,create,command,finish,many};
