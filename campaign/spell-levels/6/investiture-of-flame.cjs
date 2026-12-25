'use strict';
// XGE p. 159. The active line and the passive heat use different dice.
const {investiture,check}=require('../shared/investiture.cjs');
const {inside,measured}=require('../4/aura-of-life.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {ledger}=require('../shared/bonus.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const rule=investiture({id:'investiture-of-flame',title:'Line of fire',shape:'line',ability:'dex',
  damage:{type:'fire',count:4,sides:8}});
function light(s,k){
  return rule.active(s,k)?{origin:{...s.units[k].position},bright:30,dim:30}:null;
}
function resist(s,k){return rule.active(s,k)?['cold']:[]}
function immune(s,k){return rule.active(s,k)?['fire']:[]}
// A movement owner supplies a verified subject step, never a moving aura,
// or an actual turn end. Keep the two occurrences separate on the source.
function contact(s,scene,event,draw){
  const {actor,instance,subject,turn,reason,from}=event;
  const link=rule.active(s,actor);
  check(link&&link.instance===instance&&s.revision===event.revision&&
    event.verified===true&&event.stamp&&event.stamp===s.sceneStamp&&
    Number.isSafeInteger(turn)&&turn===s.turnNo&&subject!==actor);
  const origin=measured(s,scene,actor).position,u=measured(s,scene,subject);
  check(u.kind==='creature'&&!s.units[subject].dead&&inside(scene,origin,u.position,5));
  if(reason==='enter'){
    check(event.mover===subject&&distance(from,u.position)===5&&distance(origin,from)>5&&
      scene.cells.some(p=>key(p)===key(from)));
  }else check(reason==='end'&&s.turn.active===subject);
  if(link.contacts?.some(c=>c.turn===turn&&c.subject===subject&&c.reason===reason))return s;
  const next=structuredClone(s),e=rule.active(next,actor);
  e.contacts=(e.contacts??[]).filter(c=>c.turn===turn);
  e.contacts.push({subject,reason,turn});
  const hit={id:subject}, {rolls,die}=ledger(draw);
  damage(next,hit,{type:'fire',...dice(die,10,1)},{magical:true},die);
  next.lastInvestiture={id:rule.id,actor,instance,reason,rolls,hits:[hit]};
  next.revision++;
  return next;
}
module.exports=Object.freeze({...rule,resist,immune,light,contact});
