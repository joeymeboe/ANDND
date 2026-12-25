// 2014 PHB p. 272 and DMG p. 24. Charge is handled by the component plan
// even on a paid failure. Soul data is never returned to the player.
'use strict';
const {check,begin,subject}=require('../../spell-rulings/host.cjs');
const W=require('../../spell-world/targets.cjs');
const id='revivify',level=3;
function spec({rank}){
  check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
  return {target:{kind:'creature',range:5,sight:false},material:{id:'diamonds',minCopper:30000,consume:true}};
}
function bind(scene,actor,target,targets,point){
  const b=W.bind(scene,actor,target,targets,point);
  check(scene.entities.find(u=>u.id===b.result.ids[0])?.dead===true);
  return b;
}
function apply(s,e,proof){
  const next=begin(s,e,id,level),k=e.targets[0],unit=subject(next,k);
  check(unit.dead===true&&unit.hp===0&&unit.maxHp>=1&&Number.isSafeInteger(unit.diedAt)&&
    unit.diedAt>=0&&unit.diedAt<=s.clock&&s.clock-unit.diedAt<=60&&
    proof.subject===k&&proof.body===true&&proof.touch===true&&proof.at===unit.diedAt&&
    typeof proof.oldAge==='boolean'&&typeof proof.willing==='boolean'&&typeof proof.available==='boolean'&&
    typeof proof.viable==='boolean');
  if(proof.oldAge||!proof.willing||!proof.available||!proof.viable)return next;
  unit.dead=false;unit.hp=1;
  delete unit.diedAt;delete unit.deathSaves;
  unit.conditions=(unit.conditions??[]).filter(c=>c.cause!=='zero-hp');
  return next;
}
module.exports={id,level,spec,bind,apply};
