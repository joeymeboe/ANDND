// PHB pp. 238–239. The caster retains the remaining minute even when
// no target is currently affected. Saved identities belong to that casting.
'use strict';
const H=require('../../spell-rulings/influence.cjs');
const U=require('../../spell-rulings/upper-influence.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const Focus=require('../../spell-focus.cjs');
const Timing=require('../../../game/spell-timing.js');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {run}=require('../../spell-world/path.cjs');
const id='eyebite',level=6,feet=60;
function inspect(s,k,{mode}){
  const t=subject(s,k);
  check(Number.isSafeInteger(s.turnNo)&&s.turnNo>=0&&['asleep','panicked','sickened'].includes(mode)&&
    Number.isSafeInteger(t.saves?.wis)&&(mode!=='asleep'||typeof t.magicSleepImmune==='boolean'));
  const immune=Conditions.immunities(s,k);
  return {mode,immune:mode==='asleep'?t.magicSleepImmune||immune.has('unconscious'):
    mode==='panicked'&&immune.has('frightened')};
}
function anchor(s,caster,instance){
  const row=s.effects.find(r=>r.anchor&&r.spell===id&&r.caster===caster&&r.instance===instance);
  return row&&!row.suppressed&&Conditions.inTime(s,row)?row:null;
}
function live(s,k){
  const rows=s.effects.filter(r=>r.spell===id&&!r.anchor&&r.target===k&&!r.suppressed&&
    Conditions.inTime(s,r)&&anchor(s,r.caster,r.instance)&&
    (!r.condition||Conditions.list(s,k).some(c=>c.id===r.conditionId)));
  check(rows.length<=1);return rows[0];
}
function resolve(s,a,k,{mode,immune},draw){
  const test=save(s,k,'wis',a.dc,0,draw);
  if(test.passes)a.passed.push(k);
  else if(!immune){
    const {anchor:_,passed:skip,lastUse:turn,...source}=a;
    const r={...source,target:k,mode};
    if(mode!=='sickened')U.condition(r,mode==='asleep'?'unconscious':'frightened');
    s.effects.push(r);
    if(mode==='asleep'&&s.casters[k])Focus.release(s,k);
  }
  return {id:k,mode,save:test,immune};
}
function apply(s,r,facts,draw){
  const a={...r,target:r.caster,anchor:true,passed:[],lastUse:s.turnNo};
  s.effects.push(a);
  return resolve(s,a,r.target,facts,draw);
}
function retarget(s,e,scene,draw){
  H.reviewed(s,e);
  check(e.kind==='retarget'&&e.caster===e.actor&&s.turn.active===e.actor&&s.turnNo===e.turn&&
    scene.revision===s.revision&&Conditions.traits(s,e.actor).canAct);
  const a=anchor(s,e.actor,e.instance),k=U.target(s,{id,actor:e.actor,targets:[e.target]},scene,feet);
  check(a&&a.lastUse<e.turn&&!a.passed.includes(k)&&
    !s.effects.some(r=>r.spell===id&&!r.anchor&&r.target===k&&Conditions.inTime(s,r)));
  const facts=inspect(s,k,e),out=structuredClone(s),rolls=[];
  out.turn=Timing.use(s.turn,e.actor,'action',0);
  const next=anchor(out,e.actor,e.instance);
  next.lastUse=e.turn;
  const event=resolve(out,next,k,facts,H.die(draw,rolls));
  out.revision++;out.lastInfluence={instance:e.instance,event,rolls};
  return require('../../spell-engine/links.cjs').reconcile(s,out);
}
function stage(s,e,mode){
  H.reviewed(s,e);
  const out=structuredClone(s),r=live(out,e.actor);
  check(r?.mode===mode&&r.caster===e.caster&&r.instance===e.instance);
  out.revision++;
  return {out,r};
}
function wake(s,e){
  check(live(s,e.target)?.mode==='asleep');
  return H.wake(s,e,id);
}
function endTurn(s,e,draw){
  const {out,r}=stage(s,e,'sickened');
  check(e.kind==='end-turn'&&s.turn.active===e.actor&&e.turn===s.turnNo&&e.turn>(r.lastSave??-1)&&
    typeof e.attempt==='boolean');
  r.lastSave=e.turn;
  if(e.attempt&&H.repeat(out,r,'wis',draw))anchor(out,r.caster,r.instance).passed.push(e.actor);
  return out;
}
function restrictions(s,k){
  const r=live(s,k);
  if(!r)return null;
  if(r.mode==='asleep')return {unconscious:true};
  if(r.mode==='sickened')return {attackDisadvantage:true,checkDisadvantage:true};
  return {frightened:true,dash:r.lastDash!==s.turnNo,route:'safest-shortest-away'};
}
// The room verifies safety, shortest available route and effective sight on
// each visited cell. A sight change without movement cannot grant escape.
function walk(s,e){
  const {out,r}=stage(s,e,'panicked');
  const t=subject(out,e.actor),c=subject(out,e.caster);
  check(e.kind==='walk'&&s.turn.active===e.actor&&e.turn===s.turnNo&&r.lastDash!==e.turn&&
    t.place===c.place&&s.places[t.place].authorized===true&&e.safest===true&&e.shortest===true&&
    e.reactionsSettled===true&&Array.isArray(e.path)&&Array.isArray(e.sight)&&e.path.length===e.sight.length);
  r.lastDash=e.turn;
  if(!e.path.length){check(e.nowhere===true);return out}
  const traits=Conditions.traits(s,e.actor);
  check(!e.nowhere&&traits.canMove&&traits.canAct&&Number.isSafeInteger(t.speedFeet)&&t.speedFeet>0&&
    Number.isSafeInteger(t.remaining)&&t.remaining>=0);
  out.turn=Timing.use(s.turn,e.actor,'action',0);
  t.remaining+=t.speedFeet;
  const first=distance(t.position,c.position);
  let prior=first,escaped=false;
  for(const [i,cell] of e.path.entries()){
    const now=distance(cell,c.position);
    check(!escaped&&now>=prior&&typeof e.sight[i]==='boolean');
    escaped=now>=60&&!e.sight[i];prior=now;
  }
  check(prior>first);
  const {world}=run(out,s.places[t.place],{kind:'walk',subject:e.actor,revision:out.revision,path:e.path});
  world.revision=out.revision;
  if(escaped&&key(world.units[e.actor].position)===key(e.path.at(-1)))H.remove(world,live(world,e.actor));
  return world;
}
function moved(s,e){
  const {out,r}=stage(s,e,'panicked'),t=subject(s,e.actor),c=subject(s,e.caster);
  check(e.kind==='moved'&&t.place===c.place&&key(e.from)!==key(t.position)&&typeof e.seesCaster==='boolean');
  if(distance(t.position,c.position)>=60&&!e.seesCaster)H.remove(out,r);
  return out;
}
module.exports=Object.freeze({id,level,feet,components:'VS',save:'wisdom',inspect,apply,retarget,
  restrictions,wake,endTurn,walk,moved});
