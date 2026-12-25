'use strict';
// PHB 256, 282. The hand and disk are moving local effects. A carried
// item keeps its sole physical serial. Never manufacture inventory records.
const {check,choice,sync,stamp,subject}=require('../../spell-rulings/host.cjs');
const {effect,bindWorld}=require('../../spell-rulings/routes.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {same,point}=require('../../spell-world/surfaces.cjs');
const {physical}=require('../../spell-levels/2/immovable-object.cjs');
const {projection}=require('../../spell-levels/2/enlarge-reduce.cjs');
const {traits,inTime,active}=require('../../spell-engine/conditions.cjs');
const Timing=require('../../../game/spell-timing.js');
const handId='mage-hand',diskId='tensers-floating-disk';
const carrier=r=>'spell-load-'+r.instance;
const anchor=r=>r.spell===handId||r.spell===diskId;
const matches=(a,b)=>a.spell===b.spell&&a.instance===b.instance&&a.caster===b.caster;
const lb=(s,k)=>projection(s,k)?.weightLb??s.units[k].weightLb;
function object(s,k,serial,place){
  const t=subject(s,k);
  check(t.kind==='object'&&t.destroyed===false&&t.place===place&&stamp(serial)&&
    t.instance===serial&&Object.values(s.units).filter(u=>u.instance===serial).length===1);
  return t;
}
function inspect(input){
  const {s,q,site,o}=input,disk=q.id===diskId;
  const grant=s.casters[q.actor].grants.filter(g=>g.id===q.id&&g.rank===q.rank&&
    g.mode===q.mode&&g.provider===q.provider);
  check(grant.length===1&&!q.targets.length);
  const range=grant[0].handRange??30;
  check([30,60].includes(range)&&(!o.invisible||!!grant[0].handRange));
  const center=point(o.center);
  bindWorld(input,{kind:'point',range,sight:disk},center);
  graph(site).position(center);
  check(o.clearance===true);
  if(disk){
    check(o.ground===true&&o.unoccupied===true&&
      !Object.values(s.units).some(u=>u.place===o.place&&u.occupies!==false&&same(u.position,center)));
    if(input.scene.isGround)check(input.scene.isGround(center)===true);
  }
  return {place:o.place,position:center,range,invisible:o.invisible===true};
}
function summon(s,input,facts,c){
  const hand=c.id===handId;
  if(hand)for(const r of s.effects.filter(r=>r.spell===handId&&r.caster===c.actor))end(s,r);
  effect(s,c,c.actor,hand?60:3600,{...facts,anchor:true,cargo:[]});
}
function owned(s,r,x){
  const t=object(s,x.item,x.serial,r.place);
  check(t.carriedBy===carrier(r)&&t.heldBy===null&&t.wornBy===null&&t.airborne===true&&
    t.occupies===false&&same(t.position,r.position));
  return t;
}
function unload(s,r,x){
  const t=owned(s,r,x);
  t.carriedBy=null;t.airborne=false;
  r.cargo.splice(r.cargo.indexOf(x),1);
  return t;
}
function end(s,r){
  for(const x of [...r.cargo])unload(s,r,x);
  s.effects=s.effects.filter(e=>!matches(e,r));
}
function shift(s,r,to){
  const items=r.cargo.map(x=>owned(s,r,x));
  r.position=point(to);
  for(const t of items)t.position=point(to);
}
function load(s,r,k,serial){
  const t=physical(s,k,serial,Number.MAX_SAFE_INTEGER);
  check(t.place===r.place&&t.secured===false&&!t.airborne&&same(t.position,r.position)&&
    !active(s,k,'immovable-object')&&!Object.hasOwn(s.units,carrier(r))&&
    (t.width??1)===1&&!t.items?.length&&!t.contents?.length&&!t.container);
  const weight=lb(s,k);
  check(Number.isFinite(weight)&&weight>=0);
  if(r.spell===handId)check(r.cargo.length===0&&weight<=10);
  r.cargo.push({item:k,serial});
  t.carriedBy=carrier(r);t.airborne=true;
}
function mass(s,r){
  return r.cargo.reduce((sum,x)=>{
    owned(s,r,x);
    const weight=lb(s,x.item);
    check(Number.isFinite(weight)&&weight>=0);
    return sum+weight;
  },0);
}
// A host supplies a reviewed choice by key for the still-current actor.
// It resolves the movement and the manipulation in the same transaction.
function operation(s,e,lookup,spell){
  sync(s,e);
  check(typeof lookup==='function'&&s.turn.active===e.actor&&traits(s,e.actor).canAct&&
    !s.review&&!s.pending&&!s.focusSave&&!s.interrupt&&!s.pendingFall&&!s.travelPending&&!s.turn.prompt);
  const o=choice(lookup(s,e.actor),e.decision),u=subject(s,e.actor);
  check(o.actor===e.actor&&o.spell===spell&&o.revision===s.revision&&o.stamp===s.sceneStamp&&
    o.reviewed===true&&o.place===u.place&&s.places[o.place]?.authorized===true&&o.instance===e.instance);
  const n=structuredClone(s),r=n.effects.find(x=>x.spell===spell&&x.instance===o.instance&&
    x.caster===e.actor&&x.place===o.place&&!x.suppressed&&inTime(n,x));
  check(r&&distance(u.position,r.position)<=(spell===handId?r.range:100));
  n.revision++;
  return {n,r,o};
}
function route(s,r,path,hand,owner){
  check(Array.isArray(path));
  const measured=graph(restricted(s,r.place));
  let feet=0;
  for(const p of path){
    const to=point(p),edge=measured.edge(r.position,to);
    check(edge?.walk&&(hand||Math.abs(to.z-r.position.z)<2));
    feet+=edge.feet;
    if(hand)check(feet<=30);
    else check(distance(r.position,owner.position)>20);
    shift(s,r,to);
    if(hand&&distance(to,owner.position)>r.range){
      end(s,r);
      return false;
    }
  }
  return true;
}
function hand(s,e,lookup,scene){
  const {n,r,o}=operation(s,e,lookup,handId),owner=subject(n,e.actor);
  n.turn=Timing.use(s.turn,e.actor,'action',0);
  if(o.mode==='dismiss'){
    end(n,r);
    return n;
  }
  check(o.clearance===true&&o.contactFree===true&&scene.id===r.place&&scene.revision===s.revision);
  if(!route(n,r,o.path,true,owner)){
    check(o.mode==='move');
    return n;
  }
  if(o.mode==='move'){check(o.path.length);return n}
  check(o.accessible===true);
  const at=(k,serial)=>{
    const t=object(n,k,serial,r.place);
    check(same(t.position,r.position)&&scene.known(e.actor,k)&&
      scene.entities.some(v=>v.kind==='object'&&v.id===k&&same(v.position,t.position))&&t.wornBy===null&&
      t.heldBy===null&&t.carriedBy===null);
    return t;
  };
  const held=()=>{const x=r.cargo[0];check(x&&x.item===o.item&&x.serial===o.serial);return x};
  if(o.mode==='take'){
    at(o.item,o.serial);load(n,r,o.item,o.serial);
  }else if(o.mode==='drop'){
    check(o.ground===true);
    unload(n,r,held());
  }else if(o.mode==='open'){
    const t=at(o.item,o.serial);
    check(!r.cargo.length&&o.unlocked===true&&(t.locked===undefined||t.locked===false)&&
      t.closable===true&&t.closed===true&&
      Array.isArray(t.fasteners)&&t.fasteners.every(f=>f.engaged===false)&&
      (!t.arcaneLock||t.arcaneLock.suppressedUntil>s.clock));
    t.closed=false;
  }else if(o.mode==='stow'||o.mode==='retrieve'){
    const box=at(o.container,o.containerSerial);
    check(o.container!==o.item&&box.closable===true&&box.closed===false&&
      box.container==null&&Array.isArray(box.contents)&&o.fits===true);
    if(o.mode==='stow'){
      check(!box.contents.includes(o.item));
      const t=unload(n,r,held());
      t.container=o.container;t.carriedBy=o.container;
      box.contents.push(o.item);
    }else{
      check(box.contents.filter(k=>k===o.item).length===1);
      const t=object(n,o.item,o.serial,r.place);
      check(t.container===o.container&&t.carriedBy===o.container&&same(t.position,r.position)&&
        scene.known(e.actor,o.item)&&scene.entities.some(v=>v.kind==='object'&&
          v.id===o.item&&same(v.position,t.position)));
      box.contents.splice(box.contents.indexOf(o.item),1);
      delete t.container;t.carriedBy=null;
      load(n,r,o.item,o.serial);
    }
  }else if(o.mode==='pour'){
    const t=owned(n,r,held());
    check(o.safeSpill===true&&t.kind==='object'&&t.vial===true&&t.closed===false&&
      t.magical===false&&t.liquid==='water'&&t.pints>0&&Number.isFinite(t.pints)&&
      Number.isFinite(t.emptyWeightLb)&&t.emptyWeightLb>=0&&t.emptyWeightLb<=t.weightLb);
    t.pints=0;t.liquid=null;t.weightLb=t.emptyWeightLb;
  }else{
    check(o.mode==='toggle'&&!r.cargo.length);
    const t=at(o.item,o.serial);
    check(t.magical===false&&t.simpleSwitch===true&&typeof t.on==='boolean'&&o.linkFree===true);
    t.on=!t.on;
  }
  return n;
}
function cargo(s,e,lookup){
  const {n,r,o}=operation(s,e,lookup,diskId);
  check(distance(subject(s,e.actor).position,r.position)<=5&&o.accessible===true&&
    o.handlingReviewed===true&&o.safeDrop===true);
  // The caller confirmed a normal action to lift or lower the item.
  n.turn=Timing.use(s.turn,e.actor,'action',0);
  if(o.mode==='load'){
    load(n,r,o.item,o.serial);
    if(mass(n,r)>500)end(n,r);
  }else{
    const x=r.cargo.find(x=>x.item===o.item&&x.serial===o.serial);
    check(o.mode==='unload'&&x);
    unload(n,r,x);
  }
  return n;
}
function reconcile(before,after){
  if(!before.effects?.some(anchor)&&!after.effects?.some(anchor))return after;
  const n=structuredClone(after);
  for(const r of before.effects.filter(anchor)){
    const next=n.effects.find(x=>matches(x,r));
    if(!next){
      // Explicit release, dismissal or replacement may already have dropped
      // the object. An expired link has no row left on which to store it.
      const prior=structuredClone(r);
      for(const x of [...prior.cargo])if(n.units[x.item]?.carriedBy===carrier(r))unload(n,prior,x);
    }
  }
  for(const r of n.effects.filter(anchor)){
    if(!inTime(n,r)){end(n,r);continue}
    if(r.suppressed){
      for(const x of [...r.cargo])unload(n,r,x);
      continue;
    }
    if(mass(n,r)>(r.spell===handId?10:500)){
      if(r.spell===diskId)end(n,r);
      else unload(n,r,r.cargo[0]);
    }
  }
  return n;
}
// Run for every reviewed host leg, including forced travel. Clearance is
// checked against the real graph, never an inferred line through a wall.
function moved(before,after,review){
  let n=reconcile(before,after);
  if(!n.effects?.some(anchor))return n;
  for(const r of n.effects.filter(anchor)){
    const owner=subject(n,r.caster),old=subject(before,r.caster);
    if(r.suppressed||old.place===owner.place&&same(old.position,owner.position))continue;
    const local=owner.place===r.place;
    let feet=local?distance(r.position,owner.position):null,o;
    if(!local||r.spell===diskId&&feet>20&&feet<=100){
      check(typeof review==='function');
      o=review(before,after,r);
      check(o?.reviewed===true&&o.actor===r.caster&&o.instance===r.instance&&
        o.revision===before.revision&&o.stamp===before.sceneStamp&&o.contactFree===true&&o.clearance===true);
      if(!local){
        check(o.crossRoom===true&&Number.isSafeInteger(o.feet)&&o.feet>=0);
        feet=o.feet;
      }
    }
    if(feet>(r.spell===handId?r.range:100)){end(n,r);continue}
    if(r.spell===handId||feet<=20)continue;
    check(typeof o.blocked==='boolean');
    if(local){
      route(n,r,o.path,false,owner);
      check(o.blocked===(distance(r.position,owner.position)>20));
    }else check(o.blocked===true);
  }
  return n;
}
module.exports={inspect,summon,hand,cargo,reconcile,moved};
