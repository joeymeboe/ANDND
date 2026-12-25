// PHB 2014 p. 278. Cloud spread follows gas-permeable connections.
// The host supplies a reviewed sustained wind, not a client round count.
'use strict';
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {damageImmunities}=require('../../spell-engine/conditions.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const id='stinking-cloud';
function start(s,e,draw){
  const {world:n,link}=Z.boundary(s,e,id,'start'),u=n.units[e.actor];
  check(S.has(link.surface.whole,u.position)&&typeof u.needsBreath==='boolean');
  const immune=!u.needsBreath||damageImmunities(n,e.actor).includes('poison');
  const roll=immune?{automatic:true,passes:true}:save(n,e.actor,'con',link.dc,0,draw);
  if(!roll.passes){
    check(Number.isSafeInteger(n.turn.actions)&&n.turn.actions>0);
    n.turn.actions--;
  }
  return {world:n,save:roll};
}
function disperse(s,e){
  const link=S.source(s,e,id);
  check(Number.isFinite(e.mph)&&e.mph>=10&&e.sustained===true&&Number.isSafeInteger(e.since)&&
    e.since>=link.start&&s.clock-e.since>=(e.mph>=20?6:24));
  const n=structuredClone(s);
  n.effects=n.effects.filter(x=>x.spell!==id||x.instance!==link.instance||x.caster!==link.caster);
  n.revision++;return n;
}
module.exports={...Z.rule({id,range:90,material:'cloud-material',save:true,inspect:Z.area,
  create(s,link,data){Object.assign(link.surface,data)}}),start,disperse};
