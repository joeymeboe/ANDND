'use strict';
// PHB 2014 p. 258. A point is selected before the player chooses recipients.
// The whole sphere never becomes the public list of potential subjects.
const W=require('../../spell-world/targets.cjs');
const id='mass-cure-wounds',level=5;
const check=ok=>{if(!ok)throw Error('Invalid Mass Cure Wounds selection.')};
function spec({rank}){
  check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7);
  return {target:{kind:'point',range:60},heal:{count:rank-2,sides:8,flat:null}};
}
const sphere=target=>({...target,area:{kind:'creature',shape:'sphere',size:30,includeOrigin:true}});
function preview(scene,actor,point){
  return W.preview(scene,actor,sphere({kind:'point',range:60}),[],point);
}
function bind(scene,actor,target,targets,point){
  check(Array.isArray(targets)&&targets.length>=1&&targets.length<=6&&new Set(targets).size===targets.length);
  const frame=W.bind(scene,actor,sphere(target),[],point);
  const indices=targets.map(id=>{
    const i=frame.result.ids.indexOf(id);
    check(i>=0&&scene.known(actor,id)===true);
    return i;
  });
  return {...frame,targets:[...targets],positions:[frame.positions[0],...indices.map(i=>frame.positions[i+1])],
    result:{...frame.result,ids:[...targets],cover:indices.map(i=>frame.result.cover[i])}};
}
module.exports=Object.freeze({id,level,spec,bind,preview});
