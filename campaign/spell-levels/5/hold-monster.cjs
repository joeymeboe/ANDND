'use strict';
// PHB 2014 p. 251. The shared save engine accounts for undead privately.
const W=require('../../spell-world/targets.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const id='hold-monster',level=5;
function spec({rank}){
  if(!Number.isSafeInteger(rank)||rank<level||rank>7)throw Error('Invalid Hold Monster rank.');
  return {target:{kind:'creature',range:90,sight:true,max:rank-4},
    material:{id:'straight-iron'},save:{ability:'wis',half:false},
    hold:{exclude:'undead',condition:'paralyzed',seconds:60}};
}
function bind(scene,actor,target,targets,point){
  const frame=W.bind(scene,actor,target,targets,point);
  const chosen=frame.positions.slice(1);
  for(let i=1;i<chosen.length;i++)for(let j=0;j<i;j++)
    if(distance(chosen[i],chosen[j])>30)throw Error('Invalid Hold Monster cluster.');
  return frame;
}
module.exports=Object.freeze({id,level,spec,bind});
