'use strict';
// One measured opponent, one surviving paralysis source, no concurrent
// prompts. Preserve the original order and skip only a genuinely lost turn.
const {isDeepStrictEqual:equal}=require('node:util');
const Conditions=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Battle=require('../../dm-house-battle43.cjs');
const House=require('../../dm-house-events43.cjs');
const ids=Object.freeze(['hold-person','hold-monster']);
const int=Number.isSafeInteger;
const check=ok=>{if(!ok)throw Error('Unresolved opponent turn.')};
function source(s){
  const active=s.effects.filter(e=>ids.includes(e.spell));
  check(active.length<=1);
  return active[0];
}
function policies(library,witnessed){
  return require('./overnight-world.cjs').measured(library,ids,(s,k,id,rank,g)=>{
    const foe=witnessed(s,k,g);
    if(!foe||source(s))return [];
    const u=s.units[foe.id];
    if(!int(u.saves?.wis)||!Array.isArray(u.conditionImmunities))return [];
    return [{id:foe.id,label:foe.target}];
  });
}
function validate(s,e){
  const id=s.encounter.foeIds[0],u=s.units[id];
  check(e===source(s)&&int(s.turnNo)&&e.target===id&&e.concentration===true&&
    e.ability==='wis'&&int(e.dc)&&int(u.saves?.wis)&&Array.isArray(u.conditionImmunities)&&
    (e.spell==='hold-person'?u.type==='humanoid':Conditions.knownType(u.type)&&u.type!=='undead')&&
    e.condition==='paralyzed'&&e.conditionId===e.spell+'-'+e.instance+'-'+id&&
    !e.suppressed&&!e.linkMask&&Conditions.traits(s,id).paralyzed&&
    s.casters[e.caster].grants.some(g=>g.id===e.spell&&g.rank===e.rank&&g.dc===e.dc));
}
function skipped(s,early){
  const e=source(s);
  if(!e||e.until<=s.clock+(early?6:0))return false;
  const turn=s.turnNo+1;
  check(turn>(s.saveTurns?.[e.target]??-1)&&equal(Saves.due(s,e.target),[e]));
  return true;
}
function advance(h,f,opponent,cmd,rows){
  // Let Battle apply its own round clock and start-of-seat refresh. Its
  // compact room API otherwise attacks unconditionally for every enemy.
  const {order,index}=f;
  check(order[(index+1)%3]==='enemies');
  f.order=order.filter(id=>id!=='enemies');
  f.index=f.order.indexOf(h.actor);
  const result=Battle.advance(h,f,opponent,cmd,rows);
  check(!result&&h.actor===order[(index+2)%3]);
  f.order=order;
  f.index=(index+2)%3;
  return result;
}
function repeat(n){
  const h=n.roomHost,actor=source(n).target,turn=n.turnNo+1;
  const atEnd={...n,turnNo:turn,turn:{...n.turn,active:actor}};
  const out=Saves.repeat(atEnd,{kind:'repeat-save',actor,turn,revision:n.revision},sides=>House.die(h,sides));
  check(out.lastRepeat.results.length===1&&out.revision===n.revision+1&&out.saveTurns[actor]===turn);
  // This is the turn event's one revision. Restore the party cursor before
  // the normal transition rebuilds the frame. Never disclose the save DC.
  out.turn=n.turn;
  out.roomHost=h;
  return out;
}
module.exports={ids,policies,validate,skipped,advance,repeat};
