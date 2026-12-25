// PHB p. 244. Keep the real inventory attached. Its contents are inaccessible
// while the owner is mist, and return unchanged on ending the transformation.
'use strict';
const {check,subject}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const R=require('../../spell-world/relocation.cjs');
const {run}=require('../../spell-world/path.cjs');
const id='gaseous-form',level=3;
function inspect(s,k){
  const u=subject(s,k);
  check(u.willing===true&&typeof u.incorporeal==='boolean'&&u.hp>0);
  return {incorporeal:u.incorporeal};
}
function apply(s,r,facts){
  if(!facts.incorporeal)s.effects.push(r);
  return {id:r.target,changed:!facts.incorporeal};
}
function traits(s,k){
  const t=subject(s,k);
  if(t.hp<=0||t.dead||!H.live(s,id,k))return null;
  return {flight:10,onlyFlight:true,hover:true,canSpeak:false,canAttack:false,canCast:false,
    canHandle:false,canDrop:false,nonmagicalResistance:true,saveAdvantage:['str','dex','con']};
}
function reconcile(before,after){
  const effects=after.effects.filter(r=>r.spell!==id||subject(after,r.target).hp>0&&!subject(after,r.target).dead);
  return effects.length===after.effects.length?after:{...after,effects};
}
// Only explicitly surveyed mist passages grant an exception to ordinary
// edge permissions. Even a mist passage cannot cross liquid or a solid wall.
// One edge per transaction so a contact cannot resume a stale mist path.
function fly(s,e){
  const {out,row}=H.stage(s,id,e);
  const t=subject(out,e.actor),site=R.location(out,t.place);
  check(e.kind==='fly'&&e.turn===s.turnNo&&Number.isSafeInteger(e.turn)&&
    s.turn.active===e.actor&&traits(s,e.actor)&&Conditions.traits(s,e.actor).canMove&&
    !s.spellPath&&e.reactionsSettled===true&&e.to&&Number.isSafeInteger(t.remaining)&&
    t.remaining>=0&&(t.width??1)===1);
  const used=row.turn===e.turn?row.spent:0;
  t.remaining=Math.min(t.remaining,10-used);
  const before=t.remaining;
  const map={...site,links:site.links.map(edge=>({...edge,
    walk:edge.mist===true&&edge.liquid===false}))};
  const sharing=[];
  for(const [key,u] of Object.entries(out.units)){
    if(key!==e.actor&&u.place===t.place&&u.kind!=='object'&&!u.dead&&u.occupies!==false){
      sharing.push(key);u.occupies=false;
    }
  }
  const {world}=run(out,map,{kind:'walk',revision:out.revision,subject:e.actor,path:[e.to]});
  for(const key of sharing){
    if(Object.hasOwn(s.units[key],'occupies'))world.units[key].occupies=s.units[key].occupies;
    else delete world.units[key].occupies;
  }
  const current=H.live(world,id,e.actor);
  current.turn=e.turn;
  current.spent=used+before-world.units[e.actor].remaining;
  world.revision=out.revision;
  return world;
}
module.exports=Object.freeze({id,level,range:['point','touch',null],components:'VSM',material:'gauze-smoke',
  duration:()=>({focus:true,seconds:3600}),inspect,apply,traits,reconcile,fly});
