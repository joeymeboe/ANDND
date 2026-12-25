'use strict';
// XGE 155. A saving success ends the tether. Later actions never roll a save.
const {agent,unit,check,World,integer,save,damage,Roll,follow,remove,distance}
  =require('../../dm-spell-agents.cjs');
const id='enervation';
function measure(s,q,scene,a){
  check(q.targets.length===1&&a.target===q.targets[0]);
  const {result}=World.bind(scene,q.actor,{kind:'creature',range:60,sight:true},q.targets);
  const u=unit(s,scene,a.place,a.target);
  check(integer(u.saves?.dex));
  return {target:a.target,cover:result.cover[0]};
}
function drain(s,scene,r,die,initial){
  const event={id:r.target};
  if(initial)event.save=initial;
  damage(s,scene,event,die,'necrotic',8,(initial?.passes?2:4)+r.rank-5);
  // Necrotic is not an eligible Elemental Bane choice. A future expansion
  // must split any independent damage source before crediting healing.
  check(!event.bane);
  event.healed=Roll.healTarget(s,r.caster,Math.floor(event.delta.damage/2));
  if(s.units[r.target].dead)remove(s,r);
  return [event];
}
function apply(s,scene,r,d,die){
  r.target=d.target;
  const initial=save(s,scene,r.target,'dex',r.dc,d.cover,die);
  if(!initial.passes)s.effects.push(r);
  return drain(s,scene,r,die,initial);
}
function intact(s,scene,r){
  const caster=s.units[r.caster],victim=s.units[r.target];
  if(caster.place!==r.place||victim.place!==r.place||victim.dead)return false;
  unit(s,scene,r.place,r.caster);unit(s,scene,r.place,r.target);
  if(distance(caster.position,victim.position)>60)return false;
  const line=scene.ray(caster.position,victim.position,r.target);
  check(line?.clear===false&&line.cover===Infinity||line?.clear===true&&[0,2,5].includes(line.cover));
  return line.clear;
}
// Invoke on every position/cover change and every other action. A later
// return to the original cell cannot recreate a broken link.
function reconcile(s,e,scene){
  return follow(s,e,scene,id,'tether','event',null,(out,r)=>{
    check(e.actor===r.caster&&['other-action','geometry'].includes(e.reason));
    const ended=e.reason==='other-action'||!intact(out,scene,r);
    if(ended)remove(out,r);
    return [{ended}];
  });
}
function repeat(s,e,scene,draw){
  return follow(s,e,scene,id,'drain','action',draw,(out,r,map,die)=>{
    check(e.actor===r.caster&&e.target===r.target&&e.turn>r.turn&&intact(out,scene,r));
    r.turn=e.turn;
    return drain(out,scene,r,die);
  });
}
module.exports=Object.freeze({...agent({id,level:5,range:60,measure,apply}),repeat,reconcile});
