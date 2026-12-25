// XGE p. 165. A reaction against a specific witnessed humanoid death.
// The captured soul and a granted sense or next-roll benefit are distinct.
'use strict';
const {check,subject,choice}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const R=require('../../spell-world/relocation.cjs');
const {remember}=require('../../spell-rulings/knowledge.cjs');
const {traits,inTime}=require('../../spell-engine/conditions.cjs');
const {dice,healTarget}=require('../../spell-engine/rolls.cjs');
const Focus=require('../../spell-focus.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='soul-cage',level=6;
function inspect(s,q,a,auth){
  const [target]=q.targets,u=subject(s,target),trigger=s.witnessedDeaths?.[q.actor];
  const item=s.casters[q.actor].components.items.find(i=>i.id===auth.item);
  check(u.type==='humanoid'&&u.dead===true&&u.hp===0&&u.diedAt===s.clock&&
    trigger?.target===target&&trigger.event===q.trigger&&a.trigger===q.trigger&&trigger.at===s.clock&&
    trigger.visible===true&&trigger.available===true&&trigger.revision===s.revision&&
    item?.owner===q.actor&&item.quantity===1&&!s.effects.some(r=>r.spell===id&&r.caster===q.actor&&
      r.item===a.item&&inTime(s,r)));
  return {item:a.item};
}
function apply(s,r,{item}){
  s.effects.push({...r,item,uses:0});
  delete s.witnessedDeaths[r.caster];
  return {id:r.target};
}
function captured(s,target){
  return s.effects.some(r=>r.spell===id&&r.target===target&&r.item&&inTime(s,r));
}
function exploit(s,e,draw){
  const {out,row}=H.stage(s,id,e,e.target);
  const u=subject(out,e.actor),rolls=[];
  check(e.actor===row.caster&&row.item===e.item&&row.uses<6&&subject(out,row.target).dead);
  if(e.kind==='destroy'){
    const c=out.casters[e.actor].components,item=c.items.find(i=>i.id===e.item);
    check(e.destroyed===true&&item?.owner===e.actor&&item.type==='silver-cage'&&item.quantity===1);
    item.quantity=0;
    if(item.held){item.held=false;c.freeHands++}
    H.remove(out,row);
    return out;
  }
  check(traits(s,e.actor).canAct&&['life','query','borrow','eyes'].includes(e.kind));
  const action=e.kind==='eyes'?'action':e.kind==='query'?null:'bonus';
  if(action==='action'){
    out.turn=Timing.use(out.turn,e.actor,'action',0);
  }else if(action==='bonus'){
    check(out.turn.active===e.actor&&out.turn.bonus);
    out.turn.bonus=false;
  }
  const record={kind:e.kind,actor:e.actor,uses:++row.uses,rolls};
  if(e.kind==='life')record.hp=healTarget(out,e.actor,dice(H.die(draw,rolls),8,2).sum);
  else if(e.kind==='query'){
    const fact=choice(choice(s.soulFacts,row.target).questions,e.question);
    check(fact.knownInLife===true&&fact.truthful===true&&fact.permitted===true&&
      fact.actor===e.actor&&[1,2].includes(fact.sentences));
    remember(out,e.actor,fact.answer);
  }else if(e.kind==='borrow'){
    check(Number.isSafeInteger(e.nextTurn)&&e.nextTurn>s.turnNo&&!s.soulLoans?.[e.actor]);
    (out.soulLoans??={})[e.actor]={instance:e.instance,nextTurn:e.nextTurn};
  }else{
    const fact=choice(choice(s.soulFacts,row.target).sites,e.site);
    check(fact.seenInLife===true&&fact.authorized===true&&
      R.location(s,u.place).plane===R.location(s,fact.place).plane);
    R.measured(s,fact.place,fact.position);
    const live=Focus.current(s,e.actor);
    if(live){check(e.replace===live.instance);Focus.release(out,e.actor)}
    else check(e.replace===null);
    out.effects.push({spell:id,rank:row.rank,instance:row.instance,caster:row.caster,target:e.actor,
      concentration:true,start:s.clock,until:s.clock+600,sensor:{place:fact.place,position:structuredClone(fact.position)}});
  }
  if(row.uses===6)H.remove(out,row);
  out.lastCage=record;
  return out;
}
function loan(s,e){
  H.reviewed(s,e);
  const pending=choice(s.soulLoans,e.actor);
  check(e.actor===e.caster&&pending.instance===e.instance&&
    (s.turnNo<pending.nextTurn?['attack','save','check'].includes(e.kind)&&e.next===true:e.kind==='expire'));
  const out=structuredClone(s);
  delete out.soulLoans[e.actor];out.revision++;
  return {advantage:e.kind!=='expire',state:out};
}
// Only the owner's authorized observation adapter may use the sensor.
function sensor(s,k){
  const row=H.live(s,id,k);
  if(!row?.sensor||k!==row.caster)return null;
  return {...structuredClone(row.sensor),invisible:true,sensesOf:k,vision:true,hearing:true};
}
module.exports=Object.freeze({id,level,range:['point','feet',60],casting:[1,'reaction'],seconds:28800,
  material:{id:'silver-cage',minCopper:10000},inspect,apply,captured,exploit,loan,sensor});
