'use strict';
// PHB p. 255. The primary replaces ordinary weapon damage. The burst
// reaches other creatures even on a miss. Measure from the intended target.
const {linked}=require('../shared/linked.cjs');
const {ledger}=require('../shared/bonus.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {measured}=require('../4/aura-of-life.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const id='lightning-arrow';
const rule=linked({id,bonus:true,save:'dexterity'});
function strike(s,scene,event,draw){
  const {target,actor,critical,hit}=event,e=rule.active(s,actor);
  check(e&&e.instance===event.instance&&s.revision===event.revision&&s.sceneStamp===event.stamp&&
    event.verified===true&&event.rangedWeaponAttack===true&&typeof hit==='boolean'&&
    typeof critical==='boolean'&&(!critical||hit)&&!s.interrupt&&!s.review&&!s.pending);
  const primary=measured(s,scene,target),origin=primary.position;
  check(primary.kind==='creature'&&!s.units[target].dead);
  const victims=[];
  for(const row of scene.entities){
    if(row.kind!=='creature'||row.id===target||distance(origin,row.position)>10)continue;
    const line=scene.ray(origin,measured(s,scene,row.id).position,row.id);
    if(!line.clear)continue;
    check(Number.isSafeInteger(s.units[row.id].saves?.dex));
    victims.push({id:row.id,cover:line.cover});
  }
  const next=structuredClone(s),{rolls,die}=ledger(draw);
  next.effects=next.effects.filter(x=>x.spell!==id||x.caster!==actor||x.instance!==e.instance);
  const direct={id:target},part={type:'lightning',...dice(die,8,e.rank+1,0,critical)};
  damage(next,direct,part,{crit:critical,savedHalf:!hit,magical:true},die);
  if(victims.length){
    const burst={type:'lightning',...dice(die,8,e.rank-1)};
    for(const v of victims){
      v.save=save(next,v.id,'dex',e.dc,v.cover,die);
      damage(next,v,burst,{savedHalf:v.save.passes,magical:true},die);
    }
  }
  next.lastArrow={actor,direct,victims,rolls};next.revision++;
  return next;
}
module.exports=Object.freeze({...rule,strike});
