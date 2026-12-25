// New-reader adapter for simple, resolved encounter casts. A projection is
// a synchronized view of the shared ledger, never an alternate spell resolver.
// Keep it inside the host. No imports or changes to old save readers.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {key}=require('./geometry.cjs');
const {create}=require('../spell-session.cjs');
const check=x=>{if(!x)throw Error('Unmeasured or stale encounter.')};
function slots(s,k){
  const rows=[];
  for(let n=1;n<=7;n++)rows.push(s.casters[k].pools['slot-'+n]?.remaining??0);
  return rows;
}
function point(pos){
  check(pos&&[pos.q,pos.r,pos.z].every(Number.isSafeInteger));
  return {q:pos.q,r:pos.r,z:pos.z};
}
function board(b,map){
  const actor=b.active,u=b.units[actor];
  check(b.tactical===true&&b.map===map.id&&b.mapVersion===map.revision&&map.measurement&&
    !b.result&&!b.pending&&!b.continuation&&u&&!u.dead&&u.action===true&&!u.extra);
  const units={};
  for(const [id,v] of Object.entries(b.units)){
    check(id===v.id&&v.hp>0&&!v.dead);
    units[id]={hp:v.hp,position:point({q:v.q,r:v.r,z:map.height(v)/5}),ac:v.profile.ac};
  }
  return {mode:'board',actor,units,actions:1,source:b.map,round:b.round};
}
function room(r,foes,anchor){
  const f=r.fight,actor=r.actor;
  check(f&&!r.ending&&!r.withdrawn&&!f.board&&!f.reaction&&!f.strikeChoice&&!f.volley&&!r.pending&&!f.used&&f.order[f.index]===actor&&f.party.includes(actor)&&
    f.origins?.length===foes.length&&foes.length===f.hp.length&&new Set(foes.map(x=>x.id)).size===foes.length);
  const units={};
  const locate=x=>{check(Array.isArray(x)&&x.length===3);return point(anchor(f.place,x))};
  for(const k of f.party){
    const m=r.members[k],a=r.sheets[k];
    check(m?.place===f.place&&m.status==='alive'&&a?.hp>0);
    units[k]={hp:a.hp,position:locate(m.position)};
  }
  for(const [i,v] of foes.entries()){
    check(!Object.hasOwn(units,v.id)&&f.hp[i]>0&&Number.isSafeInteger(v.ac));
    units[v.id]={hp:f.hp[i],position:locate(f.origins[i]),ac:v.ac};
  }
  return {mode:'room',actor,units,actions:1,source:f.place,round:f.round,
    foeIds:foes.map(v=>v.id)};
}
function aligned(s){
  const f=s.encounter;
  check(f&&s.context===f.mode&&s.turn.active===f.actor&&s.turn.actions===f.actions&&
    equal(f.slots,slots(s,f.actor))&&f.stamp===s.sceneStamp&&f.revision===s.revision);
  const entries=Object.entries(f.units);
  // Opt-in scenery pins are host-only. Never import an object as a
  // combatant, infer its identity, or project it in the HP/slot response.
  const props=Object.entries(f.staticProps??{});
  const flight=f.projectilePin!==undefined;
  if(flight)require('./projectile.cjs').aligned(s,f);
  check(entries.length+props.length+Number(flight)===Object.keys(s.units).length);
  for(const [id,pin] of props){
    const u=s.units[id];
    check(Object.hasOwn(s.units,id)&&!Object.hasOwn(f.units,id)&&!Object.hasOwn(s.casters,id)&&
      u.kind==='object'&&u.occupies===false&&u.place===f.source&&!u.destroyed&&!u.hidden&&!u.invisible&&
      !u.heldBy&&!u.carriedBy&&!u.wornBy&&typeof u.instance==='string'&&u.instance.length>0&&
      equal(pin,{place:u.place,instance:u.instance,position:point(u.position)}));
  }
  for(const [k,v] of entries){
    const u=s.units[k];
    check(u&&v.hp===u.hp&&key(v.position)===key(u.position)&&
      (v.ac===undefined||u.ac===v.ac));
  }
  return f;
}
// Initial bridge from an explicitly authorized new-reader host snapshot.
// Refuse omitted subjects and stale profiles instead of synthesizing a grant.
// A host may keep a visible, stationary, loose object alongside the
// encounter. This binds identity only. A spell still needs its normal
// current scene, grant, material, legal target and witnessed approval.
function withProps(s,frame,geometry){
  const actor=frame.actor;
  check(!s.encounter&&!frame.staticProps&&frame.mode===s.context&&frame.source===geometry.id&&
    geometry.actor===actor&&actor===s.turn.active&&geometry.stamp===s.sceneStamp);
  const scene=require('./scene.cjs').adapt(s,geometry,actor);
  const objects=Object.entries(s.units).filter(([,u])=>u.kind==='object');
  check(objects.length>0);
  const pins=objects.map(([id,u])=>{
    check(scene.known(actor,id)&&scene.knownPoint(actor,u.position)&&scene.cells.some(p=>key(p)===key(u.position)));
    const line=scene.ray(s.units[actor].position,u.position,id);
    check(line?.clear===true&&line.visible===true);
    return [id,{place:u.place,instance:u.instance,position:point(u.position)}];
  });
  const next={...frame,staticProps:Object.fromEntries(pins)};
  attach(s,next);
  return next;
}
function attach(s,frame){
  check(!s.encounter&&!s.interrupt&&!s.pendingFall&&!s.review&&!s.pending);
  const next=structuredClone(s);
  // The old sheet has only three slot columns. Never infer a larger grant from it.
  next.encounter={...structuredClone(frame),slots:slots(s,frame.actor),revision:s.revision,stamp:s.sceneStamp};
  aligned(next);
  return next;
}
function createReader(options){
  const inner=create(options);
  function menu(record,play){
    check(require('./pending.cjs').ordinary(record.state));
    aligned(record.state);
    return inner.menu(record,play);
  }
  function execute(s,command,draw){
    check(require('./pending.cjs').ordinary(s));
    const base=aligned(s);
    check(['review','cancel','cast'].includes(command.kind)&&!s.interrupt&&!s.pendingFall&&!s.pending);
    const after=inner.execute(s,command,draw);
    if(command.kind!=='cast'){aligned(after);return after}
    check(!after.pending&&!after.interrupt&&!after.pendingFall&&after.revision===s.revision+1&&
      after.turn.active===base.actor&&after.sceneStamp===base.stamp);
    const f=structuredClone(base);
    f.revision=after.revision;f.actions=after.turn.actions;f.slots=slots(after,f.actor);
    for(const [k,v] of Object.entries(f.units))v.hp=after.units[k].hp;
    const next={...after,encounter:f};
    aligned(next);
    return next;
  }
  return {menu,execute};
}
function changes(s){
  const frame=aligned(s),actor=frame.actor;
  const hp=Object.fromEntries(Object.entries(frame.units).map(([id,u])=>[id,u.hp]));
  return frame.mode==='board'?{actor,action:!!frame.actions,slots:frame.slots.slice(),hp}:
    {actor,used:!frame.actions,slots:frame.slots.slice(),hp:frame.foeIds.map(k=>hp[k]),
      sheets:Object.fromEntries(Object.entries(hp).filter(([k])=>!frame.foeIds.includes(k)))};
}
module.exports={board,room,slots,attach,withProps,createReader,changes};
