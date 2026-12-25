// PHB 2014 p. 284. Bounded domestic commands on a trusted measured path.
// No combat turn, skills, perception or inventory grant.
'use strict';
const {check,sync,choice,subject}=require('./host.cjs');
const {key,distance}=require('../spell-world/geometry.cjs');
// A new command spends a bonus action. A later step can only continue the
// same simple job, never change its object, task, scene or destination.
function intent(s,e,task){
  return {option:e.option,kind:task.kind,object:task.object,
    destination:key(task.destination),place:e.place,stamp:s.sceneStamp};
}
function work(s,e,proof,resuming){
  sync(s,e);
  const next=structuredClone(s),u=subject(next,e.actor);
  const force=choice(next.servants,e.instance);
  check(force.caster===e.actor&&force.until>s.clock&&force.hp===1&&force.ac===10&&force.str===2&&
    force.invisible===true&&force.medium===true&&proof.actor===e.actor&&proof.revision===e.revision&&
    s.turn.active===e.actor&&Number.isSafeInteger(proof.turn)&&proof.turn>(force.lastTurn??-1));
  const task=choice(proof.options,e.option);
  check(task.household===true&&task.approved===true&&!task.attack&&!task.check&&[0,1].includes(task.interactions));
  const domestic=['fold','clean'].includes(task.kind)&&typeof task.object==='string';
  if(resuming){
    const expected=intent(s,e,task);
    check(proof.paid==='continuation'&&domestic&&force.order===e.option&&force.job&&
      Object.keys(expected).every(k=>force.job[k]===expected[k])&&
      task.interactions===(task.completed?1:0)&&(task.completed||task.path.length>0));
  }else check(proof.paid==='bonus');
  next.revision++;
  if(distance(u.position,task.destination)>60){
    check(!resuming);
    delete next.servants[e.instance];return next;
  }
  let feet=0;
  for(const leg of task.path){
    check(key(force.position)===key(leg.from)&&leg.open===true&&distance(leg.from,leg.to)===5&&
      Number.isSafeInteger(leg.feet)&&leg.feet>=5);
    feet+=leg.feet;check(feet<=15);force.position={...leg.to};
  }
  force.lastTurn=proof.turn;
  delete force.job;
  if(task.completed===true){
    check(key(force.position)===key(task.destination));
    delete force.order;
  }else{
    force.order=e.option;
    if(domestic)force.job=intent(s,e,task);
  }
  return next;
}
const issue=(s,e,proof)=>work(s,e,proof,false);
const resume=(s,e,proof)=>work(s,e,proof,true);
function expire(s){
  const next=structuredClone(s);
  for(const [id,v] of Object.entries(next.servants??{}))if(v.until<=s.clock||v.hp<=0)delete next.servants[id];
  return next;
}
module.exports={issue,resume,expire};
