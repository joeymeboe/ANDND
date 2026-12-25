// PHB 2014 p. 250. Attendance follows the ten-minute cast. A time
// transition must reconcile the max-HP benefit before generic effect expiry.
'use strict';
const {check,begin,subject,sync,choice,stamp}=require('../../spell-rulings/host.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const id='heroes-feast',level=6;
const component={verbal:true,somatic:true,material:{id:'gem-bowl',minCopper:100000,consume:true}};
function apply(s,e,proof){
  const next=begin(s,e,id,level,0,0);
  check(proof.stamp===s.sceneStamp&&proof.revision===s.revision&&stamp(proof.place)&&proof.place===subject(s,e.actor).place&&
    proof.clear===true&&proof.startedAt>=0&&s.clock-proof.startedAt===600&&proof.bowlConsumed===true&&
    distance(s.units[e.actor].position,proof.position)<=30);
  (next.feasts??={})[e.instance]={stamp:s.sceneStamp,actor:e.actor,place:proof.place,position:{...proof.position},ready:s.clock};
  return next;
}
function strongest(s,k){
  return Object.values(s.feastBenefits??{}).filter(row=>row.target===k&&s.clock>=row.start&&s.clock<row.until)
    .sort((a,b)=>b.gain-a.gain||b.start-a.start)[0];
}
function traits(s,k){
  const row=strongest(s,k);
  return row?{immunities:['poison','poisoned','frightened'],advantage:['wis'],gain:row.gain}:null;
}
// Host-only, following the actual clock writer. Each interval is attested
// for its entire span. Returning to the same location cannot fill a gap.
function attend(s,e,observed){
  sync(s,e);
  const feast=choice(s.feasts,e.instance),prior=feast.attendance;
  check(e.kind==='attendance'&&feast.actor===e.actor&&stamp(feast.place)&&
    feast.stamp===s.sceneStamp&&observed.confirmed===true&&observed.instance===e.instance&&
    observed.stamp===feast.stamp&&observed.place===feast.place&&observed.revision===s.revision&&
    observed.through===s.clock&&Number.isSafeInteger(observed.from)&&
    !s.pending&&!s.review&&!s.interrupt&&!s.pendingFall&&!s.travelPending);
  const ids=observed.continuous;
  check(Array.isArray(ids)&&new Set(ids).size===ids.length&&ids.length<=12);
  if(prior){
    check(observed.from===prior.through&&observed.from<s.clock&&s.clock<=prior.start+3600&&
      ids.every(k=>prior.eligible.includes(k)));
  }else check(ids.length>0&&observed.from===s.clock&&s.clock>=feast.ready);
  for(const k of ids){
    const u=subject(s,k);
    check(u.kind!=='object'&&!u.dead&&u.hp>0&&u.place===feast.place);
  }
  const next=structuredClone(s),row=next.feasts[e.instance];
  if(!ids.length)delete next.feasts[e.instance];
  else row.attendance={start:prior?.start??s.clock,through:s.clock,
    eligible:prior?prior.eligible.filter(k=>ids.includes(k)):ids.slice()};
  next.revision++;
  return next;
}
function eat(s,e,attendance,draw){
  sync(s,e);
  const feast=choice(s.feasts,e.instance);
  check(feast.actor===e.actor&&stamp(feast.place)&&feast.stamp===s.sceneStamp&&
    attendance.stamp===feast.stamp&&attendance.confirmed===true&&attendance.start>=feast.ready&&
    attendance.start+3600===s.clock&&attendance.instance===e.instance);
  const ids=attendance.fullHour;
  check(Array.isArray(ids)&&ids.length>0&&ids.length<=12&&new Set(ids).size===ids.length);
  if(feast.attendance){
    const a=feast.attendance;
    check(a.start===attendance.start&&a.through===s.clock&&a.eligible.length===ids.length&&
      a.eligible.every((k,i)=>ids[i]===k));
  }
  for(const k of ids){
    const u=subject(s,k);
    check(!u.dead&&stamp(u.place)&&u.place===feast.place&&u.hp>0&&u.hp<=u.maxHp&&
      !Object.values(s.feastBenefits??{}).some(b=>b.target===k));
  }
  const next=structuredClone(s),gain=dice(draw,10,2).sum;
  for(const target of ids){
    const u=next.units[target];
    if(u.conditions?.some(c=>c.spell==='harm'))require('./harm.cjs').cure(u);
    u.conditions=(u.conditions??[]).filter(c=>!['disease','poison','poisoned'].includes(c.kind));
    u.hp+=gain;u.maxHp+=gain;
    (next.feastBenefits??={})[e.instance+'-'+target]={target,gain,start:s.clock,until:s.clock+86400};
  }
  delete next.feasts[e.instance];next.revision++;return next;
}
function expire(s){
  const next=structuredClone(s);
  for(const [k,row] of Object.entries(next.feastBenefits??{})){
    if(row.until>s.clock)continue;
    const u=subject(next,row.target);
    check(u.maxHp>row.gain);u.maxHp-=row.gain;u.hp=Math.min(u.hp,u.maxHp);
    delete next.feastBenefits[k];
  }
  return next;
}
module.exports={id,level,component,apply,attend,eat,expire,traits,strongest};
