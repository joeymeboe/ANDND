'use strict';
// XGE 152. Only the trusted roster and the specific model location approved
// for this casting may mint a body. A form label alone stays request-only.
const {check,choice,subject,stamp,valid}=require('../spell-rulings/host.cjs');
const {present}=require('../spell-rulings/knowledge.cjs');
const {graph,key,distance}=require('./geometry.cjs');
const {restricted,land}=require('./space.cjs');
const {at}=require('./sites.cjs');
const {bind}=require('./targets.cjs');
const {reserved}=require('../spell-levels/2/flock-of-familiars.cjs');
const id='create-homunculus',form='mm-homunculus',n=Number.isSafeInteger;
function identity(s,k,b){
  const v=subject(s,b.unit);
  check(b.form===form&&valid(b.instance)&&s.resolvedWorld?.[b.instance]===id&&
    b.controller===k&&s.casters[k]?.actor===k&&v.owner===k&&v.creation===b.instance&&
    v.kind==='creature'&&v.type==='construct'&&v.profile===b.profile&&v.pin===b.pin);
  return v;
}
function inspect(s,q,scene,lookup){
  const k=q.actor,u=subject(s,k),a=lookup(s,k),p=a?.position;
  check(q.id===id&&s.context==='field'&&s.turn.active===k&&s.casters[k]?.actor===k&&
    !s.fieldHost&&!s.focusSave&&!s.spellPath&&!s.pendingContacts&&!s.pendingFall&&
    !s.interrupt&&!s.turn.prompt&&!s.encounter&&!s.fight&&!s.travelPending&&!s.controlled?.prompt&&!s.controlled?.order?.length&&
    a?.reviewed===true&&a.clearance===true&&a.contactFree===true&&a.form===form&&
    a.actor===k&&a.controller===k&&a.controlApproved===true&&
    (a.team==='neutral'||a.team==='ally'&&a.partyApproved===true)&&a.spell===id&&a.rank===q.rank&&a.stamp===s.sceneStamp&&
    a.revision===s.revision&&stamp(a.plane)&&a.plane===u.plane&&a.place===u.place&&
    scene.id===a.place&&scene.revision===s.revision&&present(s,k)&&u.hp>0&&!u.dead&&
    !s.homunculi?.[k]&&valid(a.unit)&&!Object.hasOwn(s.units,a.unit)&&!reserved(s,a.unit)&&
    !Object.hasOwn(s.casters,a.unit)&&!s.controlled?.actors[a.unit]&&
    !Object.values(s.familiars??{}).some(r=>r.member===a.unit)&&
    !Object.values(s.wristpockets??{}).some(r=>r.item===a.unit)&&
    !Object.values(s.steedBonds??{}).some(r=>r.bond?.member===a.unit)&&
    !Object.values(s.homunculi??{}).some(b=>b.unit===a.unit)&&
    !Object.values(s.units).some(v=>v.owner===k&&v.creation&&!v.dead));
  const ref=choice(s.summonSheets,a.profile);
  check(ref.reviewed===true&&Array.isArray(ref.allowed)&&ref.allowed.includes(id)&&
    ref.source==='mm'&&n(ref.page)&&ref.page>0&&ref.species==='homunculus'&&ref.type==='construct'&&
    stamp(ref.pin)&&ref.pin===a.pin&&ref.width===1&&[ref.hp,ref.ac,ref.speed].every(x=>n(x)&&x>0)&&
    n(ref.initiative)&&p&&[p.q,p.r,p.z].every(n));
  // Touch requires the actual reviewed workpiece cell and an open edge.
  // Do not look for a nearby substitute when the work surface is occupied.
  const g=graph(restricted(s,a.place)),point=g.position(p);
  check(a.touch===true&&distance(u.position,p)===5&&g.edge(u.position,p)?.walk&&
    !at(s,a.place,u.position,p)&&scene.knownPoint(k,p)&&scene.ray(u.position,p)?.clear===true&&
    !scene.entities.some(x=>key(x.position)===key(p))&&
    !Object.values(s.servants??{}).some(x=>x.place===a.place&&x.hp>0&&s.clock<x.until&&key(x.position)===key(p)));
  const pose=bind(scene,k,{kind:'point',range:5,sight:false},[],point);
  check(key(pose.positions[0])===key(u.position));
  const sheet={kind:'creature',type:ref.type,profile:a.profile,pin:ref.pin,width:ref.width,
    ac:ref.ac,hp:ref.hp,maxHp:ref.hp,speed:ref.speed,initiative:ref.initiative,
    owner:k,team:a.team,plane:a.plane,conditions:[]};
  const permit={actor:k,unit:a.unit,place:a.place,position:{q:p.q,r:p.r,z:p.z},sheet};
  check(place(s,permit).arrived);
  return permit;
}
function place(s,p){
  return land({...s,units:{...s.units,[p.unit]:p.sheet}},s.revision,p.place,[{id:p.unit,position:p.position}]);
}
function spawn(s,request,p){
  check(request?.actor===p.actor&&request.form===form&&s.resolvedWorld?.[request.instance]===id&&
    !s.homunculi?.[p.actor]&&!Object.hasOwn(s.units,p.unit));
  const {state,arrived}=place(s,p);check(arrived);
  const {actor:k,unit,sheet}=p,instance=request.instance;
  state.revision=s.revision;
  state.units[unit].creation=instance;
  const bonds=state.homunculi??={};
  bonds[k]={form,instance,unit,controller:k,profile:sheet.profile,pin:sheet.pin};
  const c=state.controlled??={actors:{},round:-1,order:[]};
  c.actors[unit]={caster:k,controller:k,instance,bond:true};
  return state;
}
// Permanent bonds have no concentration row and cannot be reassigned like
// animated objects. Death settles only a linked outstanding reduction.
function reconcile(s,actors){
  for(const [k,b] of Object.entries(s.homunculi??{})){
    if(b.form!==form)continue;
    const v=identity(s,k,b),u=subject(s,k),r=s.controlled?.actors[b.unit];
    check(!actors[b.unit]&&r?.bond===true&&r.caster===k&&r.controller===k&&r.instance===b.instance);
    if(u.dead||v.dead){
      const result=require('../spell-levels/6/create-homunculus.cjs').settle(s,{
        revision:s.revision,stamp:s.sceneStamp,actor:k});
      s.units=result.units;s.homunculi=result.homunculi;
      continue;
    }
    actors[b.unit]=r;
  }
  for(const [key,r] of Object.entries(s.controlled?.actors??{}))
    if(r.bond&&!actors[key])check(s.units[key]?.dead);
}
module.exports={inspect,spawn,reconcile,identity};
