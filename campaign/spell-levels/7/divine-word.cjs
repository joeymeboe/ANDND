'use strict';
// PHB 2014 p. 234. An instantaneous word with lasting consequences.
// The private host certifies hearing separately from sight and language.
const {isDeepStrictEqual:equal}=require('node:util');
const {named,creature,series,World,Conditions}=require('../../dm-spell-instant.cjs');
const {check,valid,subject}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {preventDeath}=require('../../spell-support.cjs');
const Focus=require('../../spell-focus.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {hash}=require('../../spell-world/surfaces.cjs');
const R=require('../../spell-world/relocation.cjs');
const Gate=require('../4/gate-seal.cjs');
const Sanctum=require('../4/mordenkainens-private-sanctum.cjs');
const Purity=require('../4/aura-of-purity.cjs');
const Circle=require('../5/circle-of-power.cjs');
const Forbiddance=require('../6/forbiddance.cjs');
const id='divine-word',level=7,day=86400;
const planar=new Set(['celestial','elemental','fey','fiend']);
const target=Object.freeze({kind:'creature',range:30,sight:true,max:1e6});
function spec(row){
  check(row.id===id&&row.level===level&&row.source==='phb'&&row.components.join('')==='V'&&
    equal(row.casting,[[1,'bonus']])&&equal(row.saves,['charisma'])&&equal(row.range,['point','feet',30])&&
    equal(row.duration,[['instant',null,null]])&&!row.tags.includes('concentration'));
  return {local:true,target,focus:false,seconds:0,component:{verbal:true,somatic:false}};
}
function band(hp){
  if(hp<=20)return {lethal:true,causes:[]};
  if(hp<=30)return {seconds:3600,causes:['deafened','blinded','stunned']};
  if(hp<=40)return {seconds:600,causes:['deafened','blinded']};
  if(hp<=50)return {seconds:60,causes:['deafened']};
  return {causes:[]};
}
function transfer(s,k,a){
  const u=subject(s,k),plane=R.location(s,u.place).plane;
  // Simultaneous instant death and removal, custody and unresolved contacts
  // need a separate world decision. Never guess a plane or a landing cell.
  check(valid(plane)&&valid(u.nativePlane)&&u.hp>20&&!s.blinkTransit?.[k]&&!s.etherealTransit?.[k]&&
    !s.banishmentTransit?.[k]&&!s.banishments?.[k]&&!s.controlled?.actors[k]);
  if(u.nativePlane===plane)return {plane};
  const to=u.nativeAnchor;
  check(a.contactFree===true&&to?.reviewed===true&&R.location(s,to.place).plane===u.nativePlane&&
    !s.pendingContacts&&!s.pendingFall&&!s.travelPending&&!s.spellPath&&!s.stride&&u.occupies!==false);
  const places=[u.place,to.place];
  check(!Object.values(s.areas??{}).some(x=>(!x.place||places.includes(x.place))&&(x.onEntry||x.movable||x.barrier))&&
    !Object.values(s.shelters??{}).some(x=>places.includes(x.place))&&
    !Object.values(s.wards??{}).some(w=>places.includes(w.place)&&w.spell==='magic-circle'&&Conditions.inTime(s,w))&&
    !s.effects.some(x=>Conditions.inTime(s,x)&&(places.includes(x.surface?.place)||
      x.spell==='hallow'&&places.includes(x.place))));
  const site=R.location(s,to.place),position=R.measured(s,to.place,to.position);
  check(site.landingComplete===true&&site.landingOrder.some(p=>key(position)===key(p))&&
    [to.position.q,to.position.r,to.position.z??0].every(Number.isSafeInteger));
  const gear=[];
  for(const [name,item] of Object.entries(s.units)){
    if(item.kind!=='object')continue;
    const owners=[item.heldBy,item.carriedBy,item.wornBy].filter(Boolean);
    if(!owners.includes(k))continue;
    check(new Set(owners).size===1&&item.occupies===false&&item.place===u.place&&key(item.position)===key(u.position));
    gear.push(name);
  }
  // A known ward can veto the transfer without revealing a hidden ward
  // in the preview. Other consequences of a failed save still apply.
  const blocked=Gate.blocks(s,{kind:'planar',from:u,to})||!Forbiddance.permits(s,to.place,position,'planar')||
    Sanctum.blocks(s,u.place,'planes',u.position)||Sanctum.blocks(s,to.place,'planes',position);
  return {plane,blocked,place:to.place,position,gear};
}
function place(s,orders){
  let next=s;
  for(const dest of new Set(orders.map(x=>x.home.place))){
    const batch=orders.filter(x=>x.home.place===dest);
    next=R.placeAll(next,dest,batch.map(({k,home})=>({id:k,position:home.position})));
    for(const {k,home} of batch)for(const key of home.gear)
      Object.assign(next.units[key],{place:dest,position:{...next.units[k].position}});
  }
  return next.units;
}
function inspect(s,q,scene,dc){
  const a=named(s,q),actor=subject(s,q.actor);
  check(q.id===id&&q.rank===level&&s.turn.active===q.actor&&scene.revision===s.revision&&
    a.place===actor.place&&a.place===scene.id&&equal(a.subjects,q.targets)&&
    !Object.hasOwn(q,'ready')&&!Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&
    Number.isSafeInteger(s.clock)&&s.clock>=0&&Number.isSafeInteger(s.clock+day)&&
    Number.isSafeInteger(dc)&&dc>0&&!Conditions.traits(s,q.actor).blinded);
  const frame=World.bind(scene,q.actor,target,q.targets);
  check(key(frame.positions[0])===key(actor.position));
  const facts=q.targets.map((k,i)=>{
    const u=creature(s,k);
    check(u.place===a.place&&(u.width??1)===1&&key(frame.positions[i+1])===key(u.position)&&
      a.hearing&&Object.hasOwn(a.hearing,k)&&typeof a.hearing[k]==='boolean');
    if(!a.hearing[k])return {k,heard:false};
    check(!Conditions.traits(s,k).deafened&&u.canHear!==false&&Conditions.knownType(u.type)&&
      u.hp>=0&&u.hp<=u.maxHp&&u.maxHp>0&&Number.isSafeInteger(u.saves?.cha)&&
      Array.isArray(u.conditionImmunities));
    const tier=band(u.hp),home=planar.has(u.type)?transfer(s,k,a):null;
    const aura=Circle.advantage(s,scene,k,true)||Purity.advantage(s,scene,k,tier.causes);
    return {k,heard:true,tier,home,aura};
  });
  // Validate simultaneous placement before any roll or payment. A save
  // cannot be required to free a cell for another recipient.
  place(s,facts.filter(f=>f.home?.place&&!f.home.blocked));
  const seal=hash([a,q.decision,dc,s.clock,s.units,s.effects,frame.positions,facts]);
  return {result:{ids:[...q.targets],dc,seal},facts};
}
function bind(s,q,scene,components,grant,debit){
  check(q.revision===s.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
  return {result:inspect(s,q,scene,grant.dc).result};
}
function finish(before,after,scene,result,draw){
  const c=completed(before,after);
  check(c?.id===id&&!after.last.local&&before.clock===after.clock&&before.sceneStamp===after.sceneStamp&&
    equal(before.units,after.units));
  const {facts,result:bound}=inspect(before,after.last.choice,scene,result.dc);
  check(equal(result,bound));
  const n=structuredClone(after),die=series(n.last.rolls,draw),orders=[],lost=[];
  // Resolve all saves before removing a source of another creature's bonus.
  n.last.events=facts.map(({k,heard,tier})=>heard?{id:k,
    save:Circle.save(n,{...scene,revision:n.revision},k,{key:'cha',dc:result.dc,cover:0,
      magical:true,half:false,causes:tier.causes},die).save}:{id:k,heard:false});
  for(const [i,e] of n.last.events.entries()){
    if(!e.save||e.save.passes)continue;
    const {k,tier,home}=facts[i],u=n.units[k];
    const link={spell:id,instance:c.instance,caster:c.actor,target:k,rank:c.rank,start:n.clock,
      concentration:false,instantaneous:true};
    if(tier.lethal){
      e.ward=preventDeath(n,k,'instant-without-damage');
      if(!e.ward){u.dead=true;u.hp=0;e.killed=true;lost.push(k)}
      continue;
    }
    for(const condition of tier.causes){
      if(Conditions.immunities(n,k).has(condition)||Conditions.prevents(n,k,condition,true))continue;
      const conditionId=id+'-'+c.instance+'-'+condition+'-'+i;
      n.effects.push({...link,condition,conditionId,until:n.clock+tier.seconds});
      check(Conditions.unique(n,k,conditionId));
      if(condition==='stunned')lost.push(k);
    }
    if(home){
      const departed=!!home.place&&!home.blocked;
      if(departed)orders.push({k,home});
      n.effects.push({...link,barredPlane:home.plane,departed,until:n.clock+day});
      e.departed=departed;
    }
  }
  n.units=place(n,orders);
  for(const k of lost)if(n.casters[k])Focus.release(n,k);
  n.last.local={id,instance:c.instance};
  return n;
}
// A native already here can stay. Once it leaves, bar re-entry for the
// remainder of the day. The Wish exception needs a separate authority.
function permits(s,k,plane){
  check(valid(plane));
  return !s.effects.some(r=>r.spell===id&&r.target===k&&r.barredPlane===plane&&r.departed&&Conditions.inTime(s,r));
}
function reconcile(s){
  const n=structuredClone(s);
  for(const r of n.effects){
    if(r.spell!==id||!r.barredPlane||!Conditions.inTime(n,r))continue;
    check(r.instantaneous===true&&!r.suppressed&&typeof r.departed==='boolean'&&r.until===r.start+day);
    const plane=R.location(n,subject(n,r.target).place).plane;
    check(permits(n,r.target,plane));
    r.departed=plane!==r.barredPlane;
  }
  return n;
}
module.exports=Object.freeze({id,level,kind:'local-effect',spec,bind,finish,permits,reconcile});
