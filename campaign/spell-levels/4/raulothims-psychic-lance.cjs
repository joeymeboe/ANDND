'use strict';
// FTD p. 21. The host resolves known names privately. A paid miss and an
// invisible subject both use zero explicit targets. Never expose the binding.
const {instant,creature,named,hit,save,dice,check,World,Conditions}=require('../../dm-spell-instant.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const Focus=require('../../spell-focus.cjs');
const id='raulothims-psychic-lance',level=4,target={kind:'creature',sight:true,range:120};
function measure(s,q,scene){
  check(Number.isSafeInteger(s.turnSerial)&&s.turnSerial>=0);
  if(q.decision==='visible'){
    const bound=World.bind(scene,q.actor,target,q.targets);
    creature(s,q.targets[0],'int');
    return {key:q.targets[0],positions:bound.positions,turn:s.turnSerial};
  }
  check(!q.targets.length);
  const proof=named(s,q);
  check(proof.kind==='name'&&proof.recognized===true&&proof.unique===true);
  if(proof.distant===true){
    check(proof.key===undefined&&Number.isSafeInteger(proof.feet)&&proof.feet>120);
    return {key:null,turn:s.turnSerial,proof};
  }
  const u=creature(s,proof.key,'int'),caster=s.units[q.actor];
  check(proof.distant===false&&u.place===caster.place&&scene.entities.some(e=>e.id===proof.key));
  const feet=distance(caster.position,u.position);
  check(Number.isSafeInteger(feet)&&feet===proof.feet);
  if(feet>120)return {key:null,turn:s.turnSerial,proof};
  // Cover is disputed. Accept only a measured clear path for this scope.
  check(scene.ray(caster.position,u.position,proof.key)?.clear===true);
  return {key:proof.key,positions:[caster.position,u.position],turn:s.turnSerial,proof};
}
function apply(s,c,m,dc,draw,scene){
  if(!m.key)return [];
  const key=m.key,e={id:key,...save(s,key,'int',dc,draw,scene)};
  if(!e.save.passes){
    s.effects.push({spell:id,rank:c.rank,caster:c.actor,target:key,instance:c.instance,
      concentration:false,start:s.clock,until:null,condition:'incapacitated',
      conditionId:id+'-'+c.instance+'-'+key,castTurn:m.turn});
  }
  hit(s,e,{type:'psychic',...dice(draw,6,c.rank+3)},draw,scene);
  if(!e.focus&&s.casters[key]&&Conditions.traits(s,key).incapacitated){
    const focus=Focus.current(s,key);
    if(focus){
      const next=Focus.stage(s,{actor:key,revision:s.revision,instance:focus.instance,reason:'incapacitated'},draw);
      s.effects=next.effects;s.turn=next.turn;e.focus=next.lastFocus;
      if(s.areas)s.areas=next.areas;
    }
  }
  return [e];
}
// Call once from the host's turn-start transaction, after its serial advances.
function start(s){
  check(s.turn?.active&&Number.isSafeInteger(s.turnSerial));
  return {...s,effects:s.effects.filter(e=>e.spell!==id||e.caster!==s.turn.active||e.castTurn>=s.turnSerial)};
}
module.exports=Object.freeze({...instant({id,level,target,components:'V',type:'psychic',
  subjects:m=>m.key?[m.key]:[],measure,apply}),start});
