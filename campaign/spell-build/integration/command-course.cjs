'use strict';
// PHB 223, 287. A private, uninterrupted course except for ONE
// identified Web. A failed Web save can stop a particular recipient.
// No player route, assumed opportunity waiver or arbitrary area handler.
const {isDeepStrictEqual:eq}=require('node:util');
const {check}=require('../../spell-rulings/host.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const surface=require('../../spell-world/surfaces.cjs');
const {step,area}=require('../../spell-world/movement.cjs');
const H=require('./combat-hooks.cjs');
function course(s,r,e,draw,sceneFor){
  const k=r.target,u=s.units[k],from=s.units[r.caster],near=r.word==='approach';
  const sources=surface.active(s,u.place),w=sources[0];
  check(typeof draw==='function'&&typeof sceneFor==='function'&&
    (near||r.word==='flee')&&from.place===u.place&&u.hp>0&&!u.dead&&
    e.actor===k&&e.noInterrupts===false&&e.fullCourse===true&&e.pathReviewed===true&&
    e.safe===true&&e.noReactions===true&&Array.isArray(e.path)&&e.path.length>0&&
    sources.length===1&&w.spell==='web'&&w.surface.burning?.length===0&&
    eq(e.contact,{spell:'web',instance:w.instance,caster:w.caster})&&
    !s.stride&&!s.pendingContacts&&!s.spellPath&&!s.travelPending&&!s.counterReview&&
    !s.controlled?.prompt&&!s.controlled?.order?.length&&!s.jauntPassage&&
    !Object.keys(s.areas).length&&!s.effects.some(x=>!['command','web'].includes(x.spell))&&
    traits(s,k).canMove&&!surface.has(w.surface.cells,u.position));
  // Preflight every edge including the suffix before asking for any dice.
  // Restrict the interrupt to the first entry, no leaving and re-entering.
  let prior=u.position,inside=false;
  for(const p of e.path){
    const a=distance(prior,from.position),b=distance(p,from.position);
    check((near?a>5&&b<a:b>a)&&H.walk(s,{kind:'walk',actor:k,to:p},prior));
    const here=surface.has(w.surface.cells,p);
    check(!inside||here);inside=here;prior=p;
  }
  check(inside);
  const ground=area(w.surface.cells,{difficult:true});
  const initial={...s,areas:{'order-terrain':ground}};
  const probe=step(initial,surface.geometry(s,u.place),{kind:'walk',subject:k,revision:s.revision,path:e.path});
  check(!probe.events.length&&key(probe.world.units[k].position)===key(prior)&&
    (near&&distance(prior,from.position)<=5||probe.world.units[k].remaining<5));
  const events=[];
  let world=s;
  for(const to of e.path){
    const result=require('../../spell-engine/fields.cjs').step(world,
      {reviewed:true,kind:'walk',actor:k,revision:world.revision,stamp:s.sceneStamp,turn:s.turnNo,to},
      draw,(n,id)=>{
        const scene=sceneFor(n,id);
        check(scene.entities.some(v=>v.id===id&&key(v.position)===key(n.units[id].position)));
        return scene;
      });
    world=result.world;
    check(key(world.units[k].position)===key(to)&&!world.pendingContacts&&!world.spellPath);
    events.push(...result.events);
    if(!traits(world,k).canMove)break;
  }
  check(events.length===1&&events[0].id===k&&events[0].instance===w.instance&&events[0].save);
  const stopped=!traits(world,k).canMove;
  check(stopped?!!events[0].conditionId:key(world.units[k].position)===key(prior));
  // One external order event owns the substeps. Leave all other orders intact.
  world.units[k].remaining=0;world.turn.actions=0;world.turn.bonus=false;
  return {world,event:{order:r.word,endTurn:true,stopped,contact:events[0]},rolls:events[0].rolls};
}
module.exports={course};
