'use strict';
// PHB 2014 p. 272. A focus can replace the unpriced components. It cannot
// serve as the physical rope that receives the spell.
const {isDeepStrictEqual:equal}=require('node:util');
const World=require('../../spell-world/targets.cjs');
const Pocket=require('../../spell-world/pocket.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {choice,subject,check,stamp}=require('../../spell-rulings/host.cjs');
const id='rope-trick',level=2,seconds=3600;
const target=Object.freeze({kind:'object',range:5,sight:false});
function spec(row){
  check(row.id===id&&row.level===level&&row.components.join('')==='VSM'&&!row.costCp&&!row.consumes&&
    !row.tags.includes('concentration')&&equal(row.casting,[[1,'action']])&&
    equal(row.range,['point','touch',null])&&equal(row.duration,[['timed','hour',1]]));
  return {local:true,target,seconds,focus:false,
    component:{verbal:true,somatic:true,material:{id:'corn-extract-and-parchment-loop'}}};
}
function inspect(s,q,scene){
  check(q.id===id&&Number.isSafeInteger(q.rank)&&q.rank>=level&&q.rank<=7&&
    !Object.hasOwn(q,'condition')&&!s.pendingFall&&Number.isSafeInteger(s.clock+seconds)&&
    scene.revision===s.revision&&['board','room','field'].includes(s.context));
  const proof=choice(s.ropeOffers?.[q.actor],q.decision);
  check(proof.reviewed===true&&proof.actor===q.actor&&proof.revision===q.revision&&
    stamp(proof.stamp)&&proof.stamp===s.sceneStamp&&proof.scene===scene.id&&
    proof.rope===q.targets[0]);
  const bound=World.bind(scene,q.actor,target,q.targets);
  const rope=subject(s,proof.rope),[origin,foot]=bound.positions;
  check(key(origin)===key(s.units[q.actor].position)&&key(foot)===key(rope.position));
  // A private approval covers the measured aperture, not just a target ID.
  // Seal every input that can change an otherwise legal placement.
  Object.assign(bound.result,{positions:bound.positions,scene:scene.id,context:s.context,
    start:s.clock,stamp:proof.stamp,mapRevision:proof.mapRevision,place:proof.place,
    foot:proof.foot,top:proof.top,feet:rope.feet,object:rope.instance??null});
  return {bound,proof};
}
function stage(s,q,proof){
  const instance='cast-'+(s.revision+1);
  check(!Object.hasOwn(s.pockets??{},instance));
  const e={kind:'resolved',actor:q.actor,rank:q.rank,targets:q.targets,spell:id,
    stamp:proof.stamp,revision:s.revision,instance};
  // A declined reaction advances the decision revision. Only after verifying
  // the original approval and unchanged geometry can the host close the cast.
  return Pocket.open(s,e,{...proof,revision:s.revision});
}
function bind(s,q,scene,components,grant,debit){
  check(s.revision===q.revision&&s.turn.active===q.actor&&grant.id===id&&
    grant.rank===q.rank&&grant.pool===debit.pool&&components.itemId!==q.targets[0]);
  const {bound,proof}=inspect(s,q,scene);
  stage(s,q,proof); // Discard the private copy. No payment or world change.
  return bound;
}
function finish(before,after,scene,result){
  const cast=completed(before,after);
  check(cast?.id===id&&!after.last.local&&after.clock===before.clock&&
    after.sceneStamp===before.sceneStamp&&equal(after.units,before.units));
  const q=after.last.choice,{bound,proof}=inspect(before,q,scene);
  check(equal(bound.result,result));
  const opened=stage(before,q,proof);
  check(opened.revision===after.revision);
  // Merge the staged world change into the paid transaction. Keep its turn,
  // payment and single revision, without publishing another cast or a climb.
  return {...after,units:opened.units,pockets:opened.pockets,resolvedWorld:opened.resolvedWorld,
    last:{...after.last,local:{id,instance:cast.instance,pocket:'cast-'+cast.instance}}};
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
