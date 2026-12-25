'use strict';
// BMT 50. Victims' turns end independently. The host reports each one's
// first subsequent turn end even if the condition is currently suppressed.
const {check}=require('../../spell-rulings/host.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const {instant}=require('../../spell-rulings/instant.cjs');
const {directed,victims}=require('../../spell-rulings/bursts.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {simultaneous}=require('../../spell-engine/attacks.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Links=require('../../spell-engine/links.cjs');
const Circle=require('../5/circle-of-power.cjs');
const id='spray-of-cards',level=2;
function inspect(s,q,scene,a){
  const cells=directed(s,q,scene,a,'cone',15);
  return {turn:s.turnNo,cells,ids:victims(s,scene,a,s.units[q.actor].position,cells,'dex')};
}
function apply(s,c,plan,dc,draw,scene){
  if(!plan.ids.length)return {events:[]};
  const part={type:'force',...dice(draw,10,c.rank)};
  const events=plan.ids.map(({id,cover})=>({id,...Circle.save(s,scene,id,
    {key:'dex',dc,cover,magical:true,half:true,causes:['blinded']},draw)}));
  simultaneous(s,events,part,scene,draw);
  for(const e of events){
    if(e.save.passes||s.units[e.id].dead||Conditions.immunities(s,e.id).has('blinded'))continue;
    const conditionId=id+'-'+c.instance+'-'+e.id;
    s.effects.push({spell:id,caster:c.actor,target:e.id,rank:c.rank,instance:c.instance,
      concentration:false,instantaneous:true,start:s.clock,until:null,castTurn:plan.turn,
      condition:'blinded',conditionId});
    check(Conditions.unique(s,e.id,conditionId));
  }
  return {events};
}
function endTurn(s,e){
  reviewed(s,e);
  check(e.kind==='end-turn'&&!s.focusSave&&s.turn.active===e.actor&&Number.isSafeInteger(e.turn)&&e.turn===s.turnNo);
  const n=structuredClone(s);
  n.effects=n.effects.filter(r=>r.spell!==id||r.target!==e.actor||r.castTurn>=e.turn);
  check(n.effects.length<s.effects.length);
  n.revision++;
  return Links.reconcile(s,n);
}
const handler=lookup=>instant({id,level,components:'VSM',shape:'cone',range:15,material:{id:'deck-of-cards'},
  save:true,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler,endTurn});
