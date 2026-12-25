// Optional host turn accounting for a single ground speed. Keep spent feet
// even at zero remaining so a speed change cannot mint another move. The
// caller supplies the reviewed speed at turn start and checks control rights.
// Consume one destination at a time, after settling any pending contacts.
'use strict';
const Duration=require('../spell-build/integration/durations-events.cjs');
const guardians=require('../spell-levels/3/spirit-guardians.cjs');
const {run}=require('./path.cjs');
const {traits}=require('../spell-engine/conditions.cjs');
const check=v=>{if(!v)throw Error('Unavailable walking allowance.')};
const amount=n=>Number.isSafeInteger(n)&&n>=0;
function verify(s){
  const b=s.stride;
  check(b&&s.turn.active===b.subject&&s.turnNo===b.turn&&b.stamp===s.sceneStamp&&
    Object.hasOwn(s.units,b.subject)&&amount(b.base)&&amount(b.spent)&&b.spent<=4*(b.base+50));
  return b;
}
function refresh(s){
  const {subject,base,spent}=verify(s),world=structuredClone(s),u=world.units[subject];
  // Base excludes linked modifiers. Preserve actual expenditure if an effect ends mid-turn.
  const free=require('../spell-levels/4/freedom-of-movement.cjs').active(s,subject);
  const fast=require('../spell-levels/3/haste.cjs').constraints(s,subject);
  const slow=require('../spell-levels/3/slow.cjs').constraints(s,subject);
  const bonus=require('../spell-levels/4/guardian-of-nature.cjs').traits(s,subject).walkBonus;
  // Preserve spent distance when a temporary boost ends. The validation
  // ceiling also allows the 30-foot burst plus the existing 10-foot bonus.
  const burst=require('../spell-levels/1/zephyr-strike.cjs').mobility(s,subject).extra;
  const jaunt=require('../spell-levels/2/kinetic-jaunt.cjs').mobility(s,subject).extra;
  const initial=Duration.speed(s,subject,base+bonus+burst+jaunt);
  const walk=free?initial:require('../spell-build/pilot/attacks-riders.cjs').speed(s,subject,initial);
  let speed=walk*(fast?.speedFactor??1);
  if(!free){
    speed=guardians.speed(s,subject,Math.floor(speed*(slow?.speedFactor??1)));
    speed=require('../spell-levels/6/investiture-of-ice.cjs').speed(s,subject,speed);
    speed=require('../spell-levels/7/power-word-pain.cjs').speed(s,subject,speed);
  }
  if(require('../spell-engine/conditions.cjs').active(s,subject,'gaseous-form'))speed=0;
  check(amount(speed));
  u.remaining=traits(s,subject).canMove?Math.max(0,speed*(1+Duration.dashes(s,subject))-spent):0;
  return world;
}
function begin(s,subject,base){
  check(amount(s.turnNo)&&(!s.stride||s.stride.turn<s.turnNo)&&s.sceneStamp);
  return refresh({...s,stride:{subject,base,spent:0,turn:s.turnNo,stamp:s.sceneStamp}});
}
function leg(input,geometry,revision,to){
  const s=refresh(input),{subject}=s.stride;
  check(!s.pending&&!s.travelPending&&!s.turn.prompt&&s.units[subject].remaining>0);
  check(require('../spell-build/integration/combat-hooks.cjs').walk(s,{kind:'walk',actor:subject,to}));
  const result=run(s,geometry,{revision,subject,kind:'walk',path:[to]});
  const cost=s.units[subject].remaining-result.world.units[subject].remaining;
  check(amount(cost)&&cost>0);
  result.world.stride.spent+=cost;
  result.world=refresh(result.world);
  return result;
}
module.exports={begin,refresh,leg};
