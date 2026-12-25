// PHB 2014 p. 243. Host effects are the sole owner of concentration.
'use strict';
const {inTime}=require('../../spell-engine/conditions.cjs');
const altitude=require('../../spell-world/altitude.cjs');
const W=require('../../spell-world/targets.cjs');
function check(v){if(!v)throw Error('Invalid flight.')}
function spec({rank}){
  check(Number.isSafeInteger(rank)&&rank>=3&&rank<=7);
  return {target:{kind:'creature',range:5,max:rank-2,sight:false},material:{id:'wing-feather'},
    flight:{speed:60,seconds:600}};
}
function bind(scene,actor,target,targets,point){
  const b=W.bind(scene,actor,target,targets,point);
  for(const id of b.result.ids)check(scene.entities.find(u=>u.id===id).willing===true);
  return b;
}
function airborne(s,id){
  const unit=s.units[id];
  if(unit.heldAloft||altitude.held(s,id))return true;
  const grant=unit.otherFlight||s.effects.some(e=>e.target===id&&e.spell==='fly'&&
    inTime(s,e)&&!e.suppressed);
  return !!grant&&altitude.speed(s,id,60)>0;
}
// Take the difference at the exact effect boundary, after all replacements.
// Missing vertical facts suspend the move. No guessed floor or invented fall.
function falls(before,after,support){
  check(after.revision===before.revision+1);
  const affected=new Set(before.effects.filter(e=>e.spell==='fly'&&!e.suppressed&&inTime(before,e)).map(e=>e.target));
  // Losing the last descent link above ground also requires a support
  // check, even if the original flight grant ended on an earlier round.
  for(const e of before.effects)if(e.spell==='earthbind'&&altitude.descending(before,e.target))affected.add(e.target);
  const events=[];
  for(const id of affected){
    const u=after.units[id];check(u);
    if(airborne(after,id))continue;
    const from=u.position,ground=support(id,from);
    check(ground&&ground.q===from.q&&ground.r===from.r&&[ground.z,from.z].every(Number.isSafeInteger)&&ground.z<=from.z);
    if(from.z>ground.z)events.push({id:'fall-'+after.revision+'-'+id,actor:id,from:{...from},
      landing:{...ground},feet:5*(from.z-ground.z)});
  }
  return events;
}
module.exports=Object.freeze({id:'fly',level:3,spec,bind,falls,airborne});
