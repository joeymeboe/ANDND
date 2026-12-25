'use strict';
// EGW 190. One item has one location. The pocket holds the actual physical
// instance only while stored, never a reusable copy of a retrieved item.
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {physical,unique}=require('./immovable-object.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const Timing=require('../../../game/spell-timing.js');
const id='wristpocket';
function held(s,k,item,serial){
  const t=physical(s,item,serial,5,k);
  check(!s.effects.some(r=>r.target===item&&Conditions.inTime(s,r)));
  return t;
}
function inspect(s,q,o,scene,frame){
  check(o.exclusive===true&&s.turn.active===q.actor&&!q.targets.length&&!s.wristpockets?.[q.actor]&&
    !s.travelPending&&!s.pendingFall&&scene.id===o.place&&scene.revision===s.revision);
  const t=held(s,q.actor,o.item,o.objectInstance);
  check(key(t.position)===key(frame.positions[0])&&subject(s,q.actor).held.length===1);
  return {item:o.item,serial:t.instance,position:t.position,weight:t.weightLb};
}
function store(s,k,r){
  const t=held(s,k,r.item,r.serial),u=s.units[k];
  delete s.units[r.item];
  for(const list of [u.items,u.held])list.splice(list.indexOf(r.item),1);
  r.stored={...t,heldBy:null,carriedBy:null,place:null,position:null};
}
function apply(s,c,{item,serial}){
  const r={instance:c.instance,item,serial,stored:null};
  store(s,c.actor,r);
  (s.wristpockets??={})[c.actor]=r;
  s.effects.push({spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,
    concentration:true,start:s.clock,until:s.clock+3600});
}
function release(s,k,r,toHand){
  const u=subject(s,k),t=r.stored;
  check(t?.instance===r.serial&&t.kind==='object'&&!t.heldBy&&!t.carriedBy&&t.place===null&&
    t.position===null&&!Object.hasOwn(s.units,r.item));
  if(toHand)check(u.held.length<2);
  r.stored=null;
  unique(s,r.item,r.serial,null);
  const holder=toHand?k:null;
  s.units[r.item]={...t,heldBy:holder,carriedBy:holder,place:u.place,
    position:{...measured(s,u.place,u.position)}};
  if(toHand){u.held.push(r.item);u.items.push(r.item)}
  physical(s,r.item,r.serial,5,holder);
}
function action(s,e){
  const {out,row}=H.stage(s,id,e);
  const r=out.wristpockets?.[e.actor];
  check(e.actor===e.caster&&row.instance===r?.instance&&r.serial===e.objectInstance&&e.item===r.item&&
    Conditions.traits(s,e.actor).canAct&&!s.focusSave&&!s.travelPending&&e.handlingApproved===true);
  out.turn=Timing.use(s.turn,e.actor,'action',0);
  if(e.kind==='retrieve'){
    check(e.freeHand===true&&r.stored);
    release(out,e.actor,r,true);
  }else{
    check(e.kind==='return'&&e.exclusive===true&&!r.stored);
    store(out,e.actor,r);
  }
  return out;
}
// Links.reconcile runs once per host transition, including a lost or
// replaced focus. A suppression mask does not end concentration.
function reconcile(before,after){
  let out=after;
  for(const row of before.effects.filter(r=>r.spell===id)){
    const k=row.caster,prior=before.wristpockets?.[k];
    check(prior&&prior.instance===row.instance&&row.target===k&&row.concentration);
    if(out.effects.some(r=>r.spell===id&&r.caster===k&&r.target===k&&r.instance===row.instance&&
      r.concentration&&Conditions.inTime(out,r)))continue;
    if(out===after)out=structuredClone(after);
    const r=out.wristpockets?.[k];
    check(r?.instance===row.instance&&r.item===prior.item&&r.serial===prior.serial);
    if(r.stored)release(out,k,r,false);
    delete out.wristpockets[k];
    if(!Object.keys(out.wristpockets).length)delete out.wristpockets;
  }
  return out;
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'action'],range:['point','self',null],
  target:{kind:'self',range:0},duration:['timed','hour',1],seconds:3600,components:'S',
  focus:true,inspect,apply}),action,reconcile});
