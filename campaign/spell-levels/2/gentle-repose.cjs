'use strict';
// PHB p. 245. The host supplies the physical arrangement before review.
// Preserve death identity and actual time. Never edit the original date.
const {ceremony,check,Conditions,subject}=require('../../dm-spell-ceremony.cjs');
const {stamp}=require('../../spell-rulings/host.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const id='gentle-repose',seconds=10*86400;
function placed(s,{target,death,coins}){
  const u=s.units[target];
  return u?.dead===true&&u.deathId===death&&u.eyeCount===coins.length&&
    coins.every(({item,serial},eye)=>{
      const piece=s.units[item];
      return piece?.kind==='object'&&piece.instance===serial&&piece.copper===1&&
        piece.type==='copper-piece'&&piece.destroyed===false&&piece.onRemains===target&&
        piece.eye===eye&&piece.place===u.place&&key(piece.position)===key(u.position)&&
        piece.heldBy===null&&piece.wornBy===null&&piece.carriedBy===null;
    });
}
function inspect(s,q,o,scene,frame){
  const target=q.targets[0],u=subject(s,target);
  check(target!==q.actor&&target===o.target&&o.touch===true&&o.remainsReviewed===true&&
    o.death===u.deathId&&stamp(o.death)&&Number.isSafeInteger(u.diedAt)&&u.diedAt>=0&&
    u.diedAt<=s.clock&&u.diedAt===o.at&&stamp(u.remains)&&u.remains===o.remains&&
    scene.id===o.place&&scene.revision===s.revision&&u.place===o.place&&u.type!=='undead'&&
    key(frame.positions[0])===key(s.units[q.actor].position)&&key(frame.positions[1])===key(u.position)&&
    Array.isArray(o.coins)&&new Set(o.coins.map(c=>c.serial)).size===o.coins.length&&
    o.coins.every(c=>stamp(c.serial))&&placed(s,o)&&
    !Object.entries(s.units).some(([k,v])=>k!==target&&v.deathId===o.death));
  return {positions:frame.positions,death:o.death,coins:o.coins,target};
}
function apply(s,c,{death,coins,target}){
  // Recasting starts one new interval. All earned time is already recorded
  // by the preceding clock transitions, including the end of a ritual.
  s.effects=s.effects.filter(x=>x.spell!==id||x.target!==target);
  s.effects.push({spell:id,caster:c.actor,target,instance:c.instance,rank:c.rank,death,coins,
    concentration:false,start:s.clock,until:s.clock+seconds});
}
function active(s,k){
  return s.effects.some(r=>r.spell===id&&r.target===k&&!r.suppressed&&Conditions.inTime(s,r)&&placed(s,r));
}
function reconcile(before,after){
  // Count only measured time that passed with intact remains. When a
  // clock jump spans suppression, coverage resumes after the final mask.
  for(const r of before.effects){
    if(r.spell!==id||!placed(before,r))continue;
    let start=Math.max(before.clock,r.start);
    const end=Math.min(after.clock,r.until);
    if(r.suppressed){
      if(!r.linkMask||r.linkMask.prior||r.linkMask.sources.some(x=>x.until===null))continue;
      start=Math.max(start,...r.linkMask.sources.map(x=>x.until));
    }
    if(end<=start)continue;
    const rows=after.reposeHistory??=[];
    const prior=rows.findLast(x=>x.target===r.target&&x.death===r.death);
    check(!prior||prior.end<=start);
    if(prior?.end===start&&prior.instance===r.instance)prior.end=end;
    else rows.push({spell:id,target:r.target,death:r.death,instance:r.instance,start,end,verified:true});
  }
  after.effects=after.effects.filter(r=>r.spell!==id||placed(after,r)&&Conditions.inTime(after,r));
  return after;
}
// Only closed intervals for this death are eligible for the revival
// reader. A still-active spell keeps that reader on hold.
function intervals(s,k){
  const death=subject(s,k).deathId;
  return (s.reposeHistory??[]).filter(r=>r.target===k&&r.death===death)
    .map(({instance,...receipt})=>receipt);
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'action'],material:'salt',
  range:['point','touch',null],target:{kind:'either',range:5,sight:false},
  duration:['timed','day',10],seconds,inspect,apply}),active,reconcile,intervals});
