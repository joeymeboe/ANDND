'use strict';
// XGE p. 157. The host binds the actual object, independently of who
// carries it. The caster alone can dismiss it for the optional burst.
const {bonus,ledger}=require('../shared/bonus.cjs');
const {objectOffer}=require('../shared/linked.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const id='holy-weapon';
function select(s,q,target){
  const {u}=objectOffer(s,q,target,'weapon');
  check(typeof u.magical==='boolean');
  return {weapon:u.instance,holder:u.carriedBy??null,magical:u.magical};
}
function attach(s,link,details){link.weapon=details.weapon}
const rule=bonus({id,level:5,type:'radiant',save:'constitution',object:true,select,attach});
function live(s,e){
  const u=s.units[e.target];
  return e.spell===id&&e.concentration&&u?.instance===e.weapon&&!u.destroyed&&
    Conditions.inTime(s,e)&&!e.suppressed;
}
function traits(s,target){
  const active=s.effects.some(e=>e.target===target&&live(s,e));
  return {magical:active||s.units[target]?.magical===true,bright:active?30:0,dimTo:active?60:0};
}
function extra(s,{weapon,weaponAttack,hit,critical},draw){
  if(weaponAttack!==true||hit!==true||!s.effects.some(e=>e.target===weapon&&live(s,e)))return null;
  check(typeof critical==='boolean');
  return {type:'radiant',...dice(draw,8,2,0,critical)};
}
function aimBurst(s,{actor,revision,stamp,instance,targets},scene){
  const link=rule.active(s,actor);
  check(link&&live(s,link)&&link.instance===instance&&revision===s.revision&&s.sceneStamp&&stamp===s.sceneStamp&&
    scene.revision===s.revision&&
    s.turn.active===actor&&s.turn.bonus&&!s.turn.prompt&&!s.pending&&!s.interrupt&&!s.review&&
    Conditions.traits(s,actor).canAct&&Array.isArray(targets)&&new Set(targets).size===targets.length);
  const origin=s.units[link.target].position,eyes=s.units[actor].position;
  for(const target of targets){
    const u=s.units[target];
    check(u&&!u.dead&&u.kind!=='object'&&Number.isSafeInteger(u.saves?.con)&&scene.known(actor,target)===true&&
      distance(origin,u.position)<=30&&scene.ray(eyes,u.position,target)?.visible===true&&
      scene.ray(origin,u.position,target)?.clear===true);
  }
  return link;
}
function burst(s,event,scene,draw){
  const {actor,instance,targets}=event;
  const link=aimBurst(s,event,scene);
  const next=structuredClone(s),{rolls,die}=ledger(draw);
  next.turn.bonus=false;
  next.effects=next.effects.filter(e=>!(e.caster===actor&&e.spell===id&&e.instance===instance&&e.concentration));
  const part=targets.length?{type:'radiant',...dice(die,8,4)}:null;
  const events=targets.map(target=>({id:target,save:save(next,target,'con',link.dc,0,die)}));
  for(const event of events){
    const target=event.id;
    damage(next,event,part,{savedHalf:event.save.passes},die);
    if(event.save.passes||next.units[target].dead||Conditions.immunities(next,target).has('blinded'))continue;
    event.conditionId=id+'-'+instance+'-'+target;
    next.effects.push({spell:id,caster:actor,instance,rank:link.rank,target,condition:'blinded',conditionId:event.conditionId,
      dc:link.dc,concentration:false,start:s.clock,until:s.clock+60});
  }
  next.lastBurst={actor,instance,events,rolls};next.revision++;
  return next;
}
// Host end-of-turn event. A victim can elect to skip the optional save.
function repeat(s,{actor,revision,turn,condition,attempt},draw){
  const e=s.effects.find(x=>x.spell===id&&x.target===actor&&x.condition==='blinded'&&x.conditionId===condition);
  check(e&&Conditions.inTime(s,e)&&!e.suppressed&&s.revision===revision&&!s.turn.prompt&&!s.interrupt&&!s.pending&&
    s.turn.active===actor&&s.turnNo===turn&&Number.isSafeInteger(turn)&&turn>(e.savedOn??-1)&&typeof attempt==='boolean');
  const next=structuredClone(s),{rolls,die}=ledger(draw);
  const result=attempt?save(next,actor,'con',e.dc,0,die):null;
  if(result?.passes)Conditions.remove(next,actor,condition);
  else next.effects[s.effects.indexOf(e)].savedOn=turn;
  next.lastBlindSave={actor,condition,result,rolls};next.revision++;
  return next;
}
module.exports=Object.freeze({...rule,traits,extra,aimBurst,burst,repeat});
