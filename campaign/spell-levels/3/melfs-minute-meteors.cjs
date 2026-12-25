'use strict';
// XGE p. 161. Each meteor explodes separately. Both launch points come
// from reviewed host choices. The private result includes unseen subjects.
const {linked}=require('../shared/linked.cjs');
const {ledger}=require('../shared/bonus.cjs');
const {check,choice}=require('../../spell-rulings/host.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const id='melfs-minute-meteors',aim={kind:'point',range:120,sight:false,area:{shape:'sphere',size:5}};
function resolvePoints(s,scene,actor,decision,revision){
  const offer=choice(s.meteorOffers?.[actor],decision);
  check(offer.actor===actor&&offer.stamp===s.sceneStamp&&offer.reviewed===true&&
    revision===offer.revision&&scene.revision===s.revision&&Array.isArray(offer.points)&&offer.points.length<=2);
  return offer.points.map(point=>{
    const {ids,cover}=bind(scene,actor,aim,[],point).result;
    check(ids.every(k=>Number.isSafeInteger(s.units[k]?.saves?.dex)));
    return {point,ids,cover};
  });
}
function burst(s,e,shots,draw){
  check(e.remaining>=shots.length);
  const {rolls,die}=ledger(draw),events=[];
  e.remaining-=shots.length;
  for(const {ids,cover,point} of shots){
    const part={type:'fire',...dice(die,6,2)},hits=[];
    for(const [i,k] of ids.entries()){
      if(s.units[k].dead)continue;
      const hit={id:k,save:save(s,k,'dex',e.dc,cover[i],die)};
      damage(s,hit,part,{savedHalf:hit.save.passes,magical:true},die);
      hits.push(hit);
    }
    events.push({point,part,hits});
  }
  if(!e.remaining)s.effects=s.effects.filter(x=>x!==e);
  s.lastMeteors={actor:e.caster,instance:e.instance,events,rolls};
}
const rule=linked({id,components:'VSM',minutes:10,save:'dexterity',
  select(s,q,k,scene){
    check(Number.isSafeInteger(s.turnNo));
    return {shots:resolvePoints(s,scene,k,q.decision,q.revision),turn:s.turnNo};
  },
  attach(s,e,{shots,turn},draw){
    e.remaining=2*e.rank;e.lastTurn=turn;
    if(shots.length)burst(s,e,shots,draw);
  }});
function aimAgain(s,scene,event){
  const {actor,decision}=event;
  check(actor===s.turn.active&&event.revision===s.revision&&event.stamp===s.sceneStamp&&
    !s.pending&&!s.interrupt&&!s.review&&!s.turn.prompt&&!s.pendingFall&&!s.travelPending&&
    s.turn.bonus&&Number.isSafeInteger(s.turnNo)&&
    require('../../spell-engine/conditions.cjs').traits(s,actor).canAct);
  const e=rule.active(s,actor);
  check(e&&e.instance===event.instance&&s.turnNo>e.lastTurn);
  const shots=resolvePoints(s,scene,actor,decision,s.revision);
  check(shots.length&&shots.length<=e.remaining);
  return shots;
}
function launch(s,scene,event,draw){
  const shots=aimAgain(s,scene,event);
  const next=structuredClone(s),e=rule.active(next,event.actor);
  next.turn.bonus=false;e.lastTurn=s.turnNo;
  burst(next,e,shots,draw);next.revision++;
  return next;
}
module.exports=Object.freeze({...rule,aimAgain,launch});
