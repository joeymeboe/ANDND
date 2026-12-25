'use strict';
// PHB 2014 p.251. A single concentration instance owns separate recipients.
const World=require('../../spell-world/targets.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
function spec({rank}){
  if(!Number.isSafeInteger(rank)||rank<2||rank>7)throw Error('Invalid Hold Person rank.');
  return {target:{kind:'creature',range:60,sight:true,max:rank-1},
    material:{id:'straight-iron'},save:{ability:'wis',half:false},
    hold:{type:'humanoid',condition:'paralyzed',seconds:60}};
}
function bind(scene,actor,target,targets,point){
  const bound=World.bind(scene,actor,target,targets,point);
  const subjects=bound.positions.slice(1);
  for(const [i,a] of subjects.entries())for(const b of subjects.slice(i+1))
    if(distance(a,b)>30)throw Error('Hold Person targets too far apart.');
  return bound;
}
module.exports=Object.freeze({id:'hold-person',level:2,spec,bind});
