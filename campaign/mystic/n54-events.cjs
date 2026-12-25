'use strict';
// Host-measured combat fixtures. Buffs point at their normalized grant.
// End-of-turn events carry the affected unit's own verified tick.
const {check,key,integer}=require('../rules-expansion/record.cjs');
const nested=require('./n61-grants.cjs');
const R=require('../spell-engine/rolls.cjs');
const space=require('../spell-world/geometry.cjs');
const {isDeepStrictEqual:same}=require('node:util');
const find=(s,k,id)=>s.buffs.find(r=>r.target===k&&r.id==='exp-'+id);
const remove=(s,row)=>{s.buffs=s.buffs.filter(x=>x!==row)};
const extraCards=['archwizard','balance','coin','flame','martyr','storm','tyrant','wave'].map(k=>'exp-card-'+k);
const extraSurges=[4,12,16,28,30,36,42,49,50];
const events=['tick','hit','move','affected-save','skip'];
function add(s,id,row){
  check(!s.buffs.some(b=>b.id===row.id&&b.target===id));
  const status={id:row.id,target:id,...row.effect};
  if(Number.isInteger(row.duration))status.until=s.clock+row.duration;
  else if(/^\d+-turns?$/.test(row.duration))status.turns=parseInt(row.duration,10);
  else check(row.duration==='caster-at-zero'||row.effect.skipTurns===1);
  if(status.jumpMultiplier===0.5){delete status.jumpMultiplier;status.jumpDivisor=2}
  s.buffs.push(structuredClone(status));
  return status;
}
function card(s,o,row,actor,g,legal){
  if(row.effect.refillOmens){
    // The immediate free draw uses the deck owner in final-orders.
    check(o.redraw===false);s.omens=g.omensPerDay;return {omens:s.omens};
  }
  const target=legal(s,o);
  if(row.effect.redirectDamageToCaster)check(o.target!==actor&&target.side==='ally'&&
    !s.buffs.some(b=>b.redirectDamageToCaster));
  if(row.effect.conditions)check(o.conditionsApproved===true);
  return {status:add(s,o.target,row)};
}
function surge(s,actor,row,event,draw,dc){
  if(row.target.kind==='self')return {status:add(s,actor,row)};
  check(event.groupApproved===true);
  const ids=Object.keys(s.units).filter(k=>s.units[k].hp&&
    space.distance(s.units[actor].position,s.units[k].position)<=row.target.radius);
  check(ids.includes(actor)&&same(ids,event.targets));
  const results=ids.map(id=>{
    const v=s.units[id],stat=row.effect.save;
    const save=stat?R.resolve({kind:'save',mod:v.saves[stat],dc},draw):null;
    if(save?.passes||row.effect.condition&&v.conditionImmune?.includes(row.effect.condition))return {id,save};
    return {id,save,status:add(s,id,row)};
  });
  return {results};
}
function hit(s,o,actor,draw,floor){
  const k=o.source,t=o.target,u=s.units[k],v=s.units[t];
  check(key(k)&&key(t)&&k!==t&&u?.hp&&v?.hp&&o.confirmedHit===true&&o.singleType===true&&
    integer(o.amount,1,100000)&&key(o.type)&&typeof o.melee==='boolean'&&typeof o.weapon==='boolean'&&
    !find(s,k,'card-tyrant')&&!find(s,k,'surge-narcolepsy'));
  // The caller supplies witnessed base damage, never a second attack roll.
  const flame=o.weapon&&find(s,k,'card-flame'),storm=o.melee&&find(s,t,'card-storm');
  const balance=find(s,t,'card-balance'),martyr=find(s,t,'card-martyr');
  check([balance,martyr,flame,storm].filter(Boolean).length<=1);
  function apply(id,parts){
    const target=s.units[id],hit=R.damage(target,parts);
    check(!hit.death);
    target.hp=hit.afterHP;target.temp=hit.afterTemp;
    if(hit.damage){
      // Damage-induced waking requires a separate verified ruling.
      check(!find(s,id,'surge-narcolepsy'));
    }
    return hit;
  }
  if(!flame&&!storm&&!balance&&!martyr){
    const grant=nested.hit(s,o,draw);
    if(grant)return grant;
  }
  const parts=[{type:o.type,sum:o.amount}];
  if(flame){
    check(typeof o.critical==='boolean');
    const d=flame.weaponHit.damage;
    const roll=R.dice(n=>k===actor?floor(draw(n),'damage'):draw(n),d.sides,d.count,0,o.critical);
    parts.push({type:d.type,sum:roll.sum});
  }
  if(balance){
    check(!v.resist?.includes(o.type)&&!v.immune?.includes(o.type)&&!v.vulnerable?.includes(o.type));
    parts[0].sum*=2;remove(s,balance);
  }
  if(martyr){
    const owner=s.units[actor];
    check(owner.hp>0&&!owner.temp&&!v.temp&&!owner.resist?.length&&!owner.immune?.length&&
      !owner.vulnerable?.length&&!v.resist?.length&&!v.immune?.length&&!v.vulnerable?.length);
    const redirected=apply(actor,parts);
    if(!owner.hp){owner.hp=martyr.ifCasterDownedRestore;remove(s,martyr)}
    return {redirected,ownerHP:owner.hp};
  }
  const hit=apply(t,parts);
  if(storm){
    const {damage:d,push}=storm.againstMeleeAttackers;
    check(o.pathApproved===true&&Array.isArray(o.path)&&o.path.length===push/5);
    let last=u.position;
    const dx=Math.sign(last.q-v.position.q),dy=Math.sign(last.r-v.position.r);
    check(Math.abs(dx)+Math.abs(dy)===1&&space.distance(last,v.position)===5);
    for(const to of o.path){
      check(to.q===last.q+dx&&to.r===last.r+dy&&to.z===last.z&&
        !Object.values(s.units).some(w=>space.distance(to,w.position)===0));
      last=to;
    }
    const damage=R.dice(n=>actor===t?floor(draw(n),'damage'):draw(n),d.sides,d.count);
    const retaliation=apply(k,[{type:d.type,sum:damage.sum}]);
    u.position=last;return {hit,retaliation,to:last};
  }
  return {hit};
}
function observe(s,o,actor,draw,floor){
  const k=o.target,u=s.units[k];check(key(k)&&u);
  if(o.kind==='tick'){
    check(o.completed===true&&o.serial===(u.ticks??0)+1);
    u.ticks=o.serial;
    for(const b of s.buffs)if(b.target===k&&b.turns)b.turns--;
    s.buffs=s.buffs.filter(b=>b.turns!==0);
    return {serial:u.ticks};
  }
  if(o.kind==='skip'){
    const row=find(s,k,'surge-truant');check(row&&o.turnDue===true&&k!==actor);
    remove(s,row);return {skipped:true};
  }
  if(o.kind==='affected-save'){
    const amnesia=find(s,k,'surge-amnesia');
    check(amnesia?.autoFailSaves.includes(o.ability));return {automatic:true,passes:false};
  }
  if(o.kind==='move'){
    const wave=find(s,k,'card-wave'),grounded=find(s,k,'surge-grounded');
    const reaper=find(s,k,'card-reaper');
    check((wave||grounded||reaper)&&o.routeApproved===true&&integer(o.speed,1,500)&&integer(o.feet,1,500));
    const speed=o.speed+(wave?.speed??grounded?.speed??0)+(reaper?.speed??0);
    check(o.feet<=speed&&space.distance(u.position,o.to)===o.feet&&
      !Object.values(s.units).some(w=>space.distance(w.position,o.to)===0));
    u.position=o.to;
    if(!wave&&!grounded)return {speed};
    return wave?{speed,ignoreDifficultTerrain:wave.ignoreDifficultTerrain,provoke:wave.provoke,
      proneImmune:wave.proneImmunityOn.includes(o.surface)}:
      {speed,weight:grounded.weight,jumpDivisor:grounded.jumpDivisor,fallDamageMultiplier:grounded.fallDamageMultiplier};
  }
  check(o.kind==='hit');return hit(s,o,actor,draw,floor);
}
module.exports={extraCards,extraSurges,events,card,surge,observe,find,remove};
