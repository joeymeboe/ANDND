'use strict';
// Sigil and the Outlands p. 12. Only the presence bit and the caster's
// successful findings are observations. Keep frames and seals host-side.
const {createHash}=require('node:crypto');
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {effect,follow,active}=require('../../spell-rulings/routes.cjs');
const {stamp,choice}=require('../../spell-rulings/host.cjs');
const {text,remember}=require('../../spell-rulings/knowledge.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {reconcile}=require('../../spell-engine/links.cjs');
const {distance,graph,key}=require('../../spell-world/geometry.cjs');
const Focus=require('../../spell-focus.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='warp-sense',seconds=60;
function inspect(s,q,o,scene,frame){
  check(o.kind==='self'&&!q.targets.length&&scene.revision===s.revision&&
    key(frame.positions[0])===key(subject(s,q.actor).position));
  const p=s.casters[q.actor];
  const grants=p.grants.filter(g=>g.id===id&&g.rank===q.rank&&g.mode===q.mode&&g.provider===q.provider);
  const [g]=grants;
  check(grants.length===1&&['int','wis','cha'].includes(g.stat)&&Number.isSafeInteger(g.attack)&&
    Number.isSafeInteger(p.proficiency));
  return {ability:g.stat,mod:g.attack-p.proficiency};
}
function apply(s,c,data){
  effect(s,c,c.actor,seconds,{concentration:true,warp:{...data,failed:[]}});
}
const cast=ceremony({id,level:2,casting:[1,'action'],range:['point','self',null],material:'razorvine-leaf',
  duration:['timed','minute',1],focus:true,seconds,target:{kind:'self',range:0},inspect,apply});
function penetrable(b){
  check(typeof b.lead==='boolean'&&[b.stone,b.commonMetal,b.woodOrDirt].every(v=>Number.isFinite(v)&&v>=0));
  return !b.lead&&b.stone<12&&b.commonMetal<1&&b.woodOrDirt<36;
}
// A fresh private survey binds each ray to this observer, scene, origin
// and single measured portal. Neither the portal nor a ray is a target.
function scan(s,actor,f){
  const row=follow(s,f,id),u=subject(s,actor);
  check(f.actor===actor&&row.caster===actor&&row.concentration===true&&f.complete===true&&
    Focus.current(s,actor)?.instance===row.instance&&Array.isArray(f.rays)&&
    new Set(f.rays.map(r=>r.portal)).size===f.rays.length);
  const site=graph(s.places[f.place]),origin=site.position(u.position);
  check(key(origin)===key(f.origin));
  const sensed=[];
  for(const ray of f.rays){
    const p=choice(s.portals,ray.portal);
    check(p.place===f.place&&p.instance===ray.instance&&Number.isSafeInteger(p.instance)&&p.instance>0&&
      typeof p.open==='boolean'&&typeof ray.permitted==='boolean'&&key(p.position)===key(ray.position)&&
      (!p.cells||p.cells.length===1&&key(p.cells[0])===key(p.position)));
    const point=site.position(p.position);
    if(ray.permitted&&distance(origin,point)<=30&&penetrable(ray.inches))sensed.push(ray.portal);
  }
  return {row,sensed};
}
function present(s,actor,f){
  return !!active(s,actor,id)&&scan(s,actor,f).sensed.length>0;
}
// The host reviews a specific detected portal and safe, observer-specific
// wording. No public enumeration, coordinates or persistent portal handles.
function prepare(s,actor,f){
  const {row,sensed}=scan(s,actor,f),a=f.study;
  check(a?.reviewed===true&&stamp(a.nonce)&&sensed.includes(a.portal)&&!row.warp.failed.includes(a.portal)&&
    !s.focusSave&&!s.pendingContacts&&!s.travelPending&&!s.spellPath&&!s.turn.prompt&&
    Conditions.traits(s,actor).canAct&&typeof a.fearInSight==='boolean'&&
    [a.advantage,a.disadvantage].every(n=>Number.isSafeInteger(n)&&n>=0));
  const turn=Timing.use(s.turn,actor,'action',0);
  const plane=text(a.plane),requiredKey=a.requiredKey===null?null:text(a.requiredKey);
  const finding=text('Destination plane — '+plane+'. '+(requiredKey===null?'No key required.':'Required key — '+requiredKey+'.'));
  const {mod,ability}=row.warp;
  const checkSpec={dc:15,mod,ability,advantage:a.advantage,disadvantage:a.disadvantage,fearInSight:a.fearInSight};
  const seal=createHash('sha256').update(JSON.stringify([id,actor,s.clock,f,checkSpec])).digest('hex');
  return {turn,seal,checkSpec,finding};
}
function approval(s,actor,f){return prepare(s,actor,f).seal}
function study(s,actor,f,approval,draw){
  const {turn,seal,checkSpec,finding}=prepare(s,actor,f);
  check(approval===seal);
  const out=structuredClone(s),rolls=[];
  out.turn=turn;
  const result=abilityCheck(out,actor,checkSpec,sides=>{
    const value=draw(sides,rolls.length);rolls.push({sides,value});return value;
  });
  if(result.passes){
    remember(out,actor,finding);
    Focus.release(out,actor);
  }else active(out,actor,id).warp.failed.push(f.study.portal);
  out.lastWarpStudy={actor,instance:f.instance,rolls,passed:result.passes};
  out.revision++;
  return reconcile(s,out);
}
module.exports=Object.freeze({...cast,present,approval,study});
