'use strict';
// PHB 2014 p. 287. The measured world supplies liquid boundaries. A
// crossing does not remove independent heat, barriers or occupancy.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,subject,stamp}=require('../../spell-rulings/host.cjs');
const {active,protection}=require('./intellect-fortress.cjs');
const {graph,key}=require('../../spell-world/geometry.cjs');
const Path=require('../../spell-world/path.cjs');
const id='water-walk';
const group=protection({id,components:'VSM',duration:['hour',1],material:'cork',
  ritual:true,focus:false,sight:true,willing:true,max:()=>10});
function submerged(s,targets){
  return targets.map(k=>{
    const u=subject(s,k),water=u.submerged;
    if(!water)return null;
    const {q,r,z}=u.position;
    check(water.reviewed===true&&water.liquid===true&&water.place===u.place&&
      s.places?.[u.place]?.authorized===true&&stamp(s.sceneStamp)&&
      [q,r,z,water.surfaceZ].every(Number.isSafeInteger)&&water.surfaceZ>z);
    return {place:u.place,stamp:s.sceneStamp,q,r,surfaceZ:water.surfaceZ};
  });
}
function bind(s,q,...args){
  const binding=group.bind(s,q,...args);
  binding.result.immersed=submerged(s,q.targets);
  return binding;
}
function finish(before,after,scene,{immersed,...result}){
  const next=group.finish(before,after,scene,result);
  if(next===after)return after;
  check(equal(immersed,submerged(after,result.ids)));
  // Only the newly created links remember an immersion at cast time.
  for(const [i,link] of next.effects.slice(after.effects.length).entries())
    if(immersed[i])link.ascent={...immersed[i],due:after.clock+6};
  return next;
}
function source(s,e){
  const unit=subject(s,e.subject),link=active(s,e.subject,id);
  check(link&&e.reviewed===true&&e.instance===link.instance&&e.revision===s.revision&&
    e.stamp===s.sceneStamp&&stamp(e.stamp)&&e.place===unit.place&&s.places?.[e.place]?.authorized===true);
  return {unit,link};
}
// One approved edge only. The caller still resolves thermal and other
// hazards and all contacts before requesting the next leg.
function cross(s,geometry,e){
  const {unit}=source(s,e);
  check(e.liquid===true&&typeof e.heat==='boolean'&&key(unit.position)===key(e.from)&&!unit.submerged);
  const edge=graph(geometry).edge(e.from,e.to);
  check(edge?.walk&&edge.feet===5);
  const moved=Path.run(s,geometry,{kind:'walk',revision:s.revision,subject:e.subject,path:[e.to]});
  return {...moved,heat:e.heat};
}
// A trusted clock boundary supplies one round, not a client-selected
// distance. Do not invent a path through an unmeasured ceiling.
function rise(s,geometry,e){
  const {unit,link}=source(s,e),a=link.ascent;
  check(a&&s.clock===a.due&&a.place===e.place&&a.stamp===e.stamp&&
    equal(submerged(s,[e.subject])[0],{q:a.q,r:a.r,surfaceZ:a.surfaceZ,place:a.place,stamp:a.stamp}));
  const grid=graph(geometry),path=[];
  let last=unit.position;
  for(let z=last.z+1;z<=a.surfaceZ&&path.length<12;z++){
    const cell={q:a.q,r:a.r,z};
    check(grid.edge(last,cell)?.feet===5);
    path.push(cell);last=cell;
  }
  const moved=Path.run(s,geometry,{kind:'forced',revision:s.revision,subject:e.subject,path,feet:60});
  const now=active(moved.world,e.subject,id);
  now.ascent.due+=6;
  if(moved.world.spellPath)moved.world.spellPath.waterWalk={instance:link.instance,caster:link.caster};
  return arrived(moved,e.subject);
}
function arrived(moved,k){
  const s=moved.world,now=active(s,k,id),u=subject(s,k);
  if(now?.ascent&&u.position.z===now.ascent.surfaceZ){delete now.ascent;delete u.submerged}
  return moved;
}
// After applying an intervening area contact, continue only the original
// measured leg. Losing the ward or shifting time cancels the remainder.
function resume(s,revision,geometry){
  const p=s.spellPath;
  check(p?.waterWalk&&p.kind==='forced');
  const moved=Path.resume(s,revision,geometry,(state,path)=>{
    const link=active(state,path.subject,id),a=link?.ascent;
    return !!a&&state.clock===a.due-6&&a.place===state.units[path.subject].place&&
      link.instance===path.waterWalk.instance&&link.caster===path.waterWalk.caster;
  });
  if(moved.world.spellPath)moved.world.spellPath.waterWalk={...p.waterWalk};
  return arrived(moved,p.subject);
}
module.exports=Object.freeze({...group,bind,finish,cross,rise,resume});
