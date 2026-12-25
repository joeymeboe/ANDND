'use strict';
// Trusted appointments only. A template, an instantiated creature, and a
// directive have distinct identities. An order never grants an action or path.
const {ceremony,check,valid,subject,Conditions}=require('./dm-spell-ceremony.cjs');
const {sync,choice,stamp}=require('./spell-rulings/host.cjs');
const {equal,pin,n,distance,key}=require('./dm-spell-called.cjs');
const {measured}=require('./spell-world/relocation.cjs');
const {land}=require('./spell-world/space.cjs');
const copy='simulacrum',magen='create-magen';
function identity(s,k){
  const u=subject(s,k);
  check(valid(u.origin)&&Object.values(s.units).filter(t=>t.origin===u.origin).length===1);
  return u.origin;
}
function history(s){
  const b=s.replicaBook;
  check(b?.verified===true&&b.complete===true&&Array.isArray(b.records)&&
    new Set(b.records.map(x=>x.instance)).size===b.records.length);
  return b.records;
}
function inspect(s,q,a,scene){
  const u=subject(s,q.actor),r=choice(s.summonSheets,a.profile);
  check(q.mode==='slot'&&q.rank===7&&s.turn.active===q.actor&&u.hp>0&&!u.dead&&
    !s.pendingContacts&&!s.pendingFall&&!s.focusSave&&a.approved===true&&a.touch===true&&
    a.clearance===true&&a.contactFree===true&&a.placement===true&&a.templatesApproved===true&&
    a.casterOrigin===identity(s,q.actor)&&s.revision===scene.revision&&
    (!scene.id||scene.id===a.place)&&key(scene.entities.find(x=>x.id===q.actor).position)===key(u.position));
  const k=a.member;
  check(valid(k)&&!(k in s.units)&&!(k in s.casters)&&!history(s).some(t=>t.member===k)&&
    valid(a.newOrigin)&&!Object.values(s.units).some(t=>t.origin===a.newOrigin)&&
    !history(s).some(t=>t.origin===a.newOrigin));
  check(r.reviewed===true&&stamp(r.pin)&&a.digest===pin(r)&&r.spell===q.id&&valid(r.species)&&
    [r.ac,r.hp,r.speed].every(v=>n(v)&&v>0)&&r.width===1&&n(r.initiative)&&
    valid(r.profile)&&r.profile===a.profile);
  const at=measured(s,a.place,a.position);
  check(distance(u.position,at)<=5&&scene.knownPoint(q.actor,at)===true&&
    scene.ray(u.position,at).clear===true);
  const unit={origin:a.newOrigin,kind:'creature',type:'construct',place:a.place,position:at,
    hp:r.hp,maxHp:r.hp,ac:r.ac,speed:r.speed,width:r.width,initiativeMod:r.initiative,
    profile:r.profile,pin:r.pin,species:r.species,items:[],conditions:[],owner:q.actor};
  const arrival=land({...s,units:{...s.units,[k]:unit}},s.revision,a.place,[{id:k,position:at}]);
  check(arrival.arrived);
  return {r,member:k,unit:arrival.state.units[k],casterOrigin:a.casterOrigin,digest:a.digest};
}
function create(s,c,d,extra){
  const {member,unit,casterOrigin,digest}=d;
  check(!(member in s.units)&&!history(s).some(x=>x.instance===c.instance));
  const row={spell:c.id,caster:c.actor,casterOrigin,instance:c.instance,member,origin:unit.origin,
    profile:unit.profile,pin:unit.pin,digest,start:s.clock,until:null,...extra};
  history(s).push(structuredClone(row));
  s.units[member]={...structuredClone(unit),replica:c.instance};
  s.last.events=[{spell:c.id,member,instance:c.instance}];
}
function physical(s,row){
  const u=subject(s,row.member);
  check(row.until===null&&s.clock>=row.start&&identity(s,row.member)===row.origin&&
    u.type==='construct'&&u.replica===row.instance&&u.owner===row.caster&&
    u.profile===row.profile&&u.pin===row.pin);
  return u;
}
function stage(s,e,id){
  sync(s,e);
  check(e.spell===id&&e.reviewed===true&&!s.pending&&!s.interrupt&&!s.review&&!s.turn.prompt&&
    !s.pendingContacts&&!s.pendingFall&&!s.focusSave&&n(s.revision+1));
  const out=structuredClone(s),row=history(out).find(x=>x.instance===e.instance);
  check(row&&row.spell===id&&row.caster===e.actor&&row.casterOrigin===identity(s,e.actor)&&
    row.member===e.member&&e.origin===row.origin);
  const unit=physical(out,row);
  out.revision++;
  return {out,row,unit};
}
function command(s,e,id){
  const {out,row,unit}=stage(s,e,id);
  const u=subject(s,e.actor);
  check(e.kind==='command'&&e.orderApproved===true&&valid(e.order)&&e.verbal===true&&e.heard===true&&
    u.place===unit.place&&s.turn.active===e.actor&&n(e.turn)&&e.turn===s.turnSerial&&
    Conditions.traits(s,e.actor).canSpeak&&Conditions.traits(s,e.actor).canAct&&
    !unit.dead&&unit.hp>0&&!row.suppressed&&pin(choice(s.summonSheets,row.profile))===row.digest);
  row.directive={token:e.order,turn:e.turn,stamp:s.sceneStamp,revision:out.revision};
  return out;
}
// Only the owner's host may retire a creature. Material, equipment, links
// and death-trigger effects must have separate receipts before removal.
function retire(s,row,reason){
  const u=physical(s,row);
  check(!u.items?.length&&!s.casters[row.member]&&!s.effects.some(e=>
    e.target===row.member||e.caster===row.member));
  delete s.units[row.member];
  row.until=s.clock;row.reason=reason;delete row.directive;
}
function end(s,e,id){
  const {out,row,unit}=stage(s,e,id);
  check(e.kind==='retire'&&e.cleanupApproved===true);
  if(id===copy)check(e.cause==='zero'&&unit.hp===0||e.cause==='dispelled'&&e.dispelVerified===true);
  else check(id===magen&&e.cause==='dead'&&unit.dead===true&&e.deathResolved===true);
  retire(out,row,e.cause);
  return out;
}
module.exports={copy,magen,identity,history,inspect,create,physical,stage,command,end,retire,
  ceremony,check,valid,subject,Conditions,choice,equal,pin,n,distance,key};
