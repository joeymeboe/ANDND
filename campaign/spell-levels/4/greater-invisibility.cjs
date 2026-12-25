'use strict';
// PHB 2014 pp. 246, 291. Self or one touched creature, without a save.
// Attacking or casting does not end this spell. Re-evaluate worn and carried
// objects on every observation, including after dropping or passing an item.
const {touch}=require('../shared/touch.cjs');
const {list}=require('../../spell-engine/conditions.cjs');
const rule=touch({id:'greater-invisibility',level:4,seconds:60,willing:false,condition:'invisible'});
function invisible(s,subject){
  const u=s.units[subject];
  if(!u)return false;
  if(s.effects.some(e=>e.spell==='invisibility')&&require('../2/invisibility.cjs').invisible(s,subject))return true;
  if(s.effects.some(e=>e.spell==='sequester')&&require('../7/sequester.cjs').invisible(s,subject))return true;
  const target=u.kind==='object'?u.wornBy||u.carriedBy:subject;
  return !!s.units[target]&&rule.active(s,target)&&list(s,target).some(c=>c.kind==='invisible');
}
// Keep the host's knowledge of a location distinct from actual sight. A
// special sense may pierce invisibility but cannot grant a ray through a wall.
function tracked(s,observer,subject){
  return s.effects.some(r=>r.spell==='mind-spike'&&r.caster===observer&&r.target===subject)&&
    require('../2/mind-spike.cjs').tracks(s,observer,subject);
}
function view(s,scene,observer,perceives=()=>false){
  return {...scene,ray:(from,to,subject)=>{
    const line=scene.ray(from,to,subject);
    if(!line?.visible||!subject||observer===subject||!invisible(s,subject)||perceives(observer,subject)===true||tracked(s,observer,subject)||
      s.effects.some(r=>r.spell==='see-invisibility'&&r.target===observer)&&
        require('../2/see-invisibility.cjs').perceives(s,observer,subject))return line;
    return {...line,visible:false};
  }};
}
// 2014 Invisible condition. The host decides whether a separate effect
// negates the benefits for this observer (e.g. an applicable outline).
function modifiers(s,attacker,target,negated=()=>false){
  const unseen=(a,b)=>a!==b&&invisible(s,b)&&!tracked(s,a,b)&&negated(a,b)!==true;
  return {advantage:Number(unseen(target,attacker)),disadvantage:Number(unseen(attacker,target))};
}
module.exports=Object.freeze({...rule,invisible,tracked,view,modifiers});
