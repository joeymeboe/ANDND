'use strict';
// PHB 254. Independent physical chest and replica. No gateway or free access.
const {ceremony,check,subject}=require('../../dm-spell-ceremony.cjs');
const {plan}=require('../../../game/spell-components.js');
const {choice}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const C=require('../../dm-spell-custody.cjs');
const id='leomunds-secret-chest',day=86400;
const material={alternatives:[['rare-chest','chest-replica'].map((id,i)=>({
  id,quantity:1,minCopper:i?5000:500000,consume:false}))]};
function inspect(s,q,o){
  const p=C.store(s),user=s.casters[q.actor];
  const {items}=plan(user,{verbal:true,somatic:true,material});
  check(o.contact===true&&o.pairVerified===true&&o.dimensionsVerified===true&&o.layerAuthorized===true&&
    items[0].itemId===o.chest&&items[1].itemId===o.replica&&items.every(t=>t.quantityBefore===1)&&
    !Object.values(p.vaults).some(t=>t.chest===o.chest||t.replica===o.replica)&&
    !p.unavailable?.includes(o.chest)&&Number.isSafeInteger(s.clock+80*day));
  return {chest:o.chest,replica:o.replica,place:o.place,items:C.pack(s,q.actor,o.cargo,[36,24,24])};
}
function end(s,r){
  if(r.phase==='hidden'){
    for(const x of r.cargo)C.transfer(s,r,x.id,'lost');
    (s.parcels.unavailable??=[]).push(r.chest);
  }else{
    (s.parcels.returned??=[]).push({...r,phase:'ordinary'});
  }
  delete s.parcels.vaults[r.caster];
}
function apply(s,c,{chest,replica,place,items}){
  const previous=s.parcels.vaults[c.actor];
  if(previous)end(s,previous);
  const r=s.parcels.vaults[c.actor]={spell:id,caster:c.actor,phase:'hidden',chest,replica,place,
    instance:c.instance,start:s.clock,days:60,cargo:[]};
  C.load(s,r,items);
}
function follow(s,e,draw){
  const {out,row:r}=C.start(s,e,'vaults');
  check(e.actor===r.caster&&s.clock>=r.start);
  const at=Math.floor((s.clock-r.start)/day);
  if(e.kind==='daily'){
    check(at>=r.days+1);
    const roll=draw(100,0);check(Number.isSafeInteger(roll)&&roll>=1&&roll<=100);
    const risk=(++r.days-60)*5;
    out.lastStorage={roll,risk,instance:r.instance};
    if(roll<=risk)end(out,r);
    return out;
  }
  check(at<=r.days);
  if(e.kind==='destroy'){
    check(e.replica===r.replica&&e.destroyed===true);
    (out.parcels.unavailable??=[]).push(r.replica);
    const v=out.casters[e.actor].components.items.find(t=>t.id===r.replica);
    if(v){v.quantity=0;v.held=false}
    end(out,r);return out;
  }
  C.action(out,e);
  if(e.kind==='end'){end(out,r);return out}
  check(e.contact===true&&s.casters[e.actor].components.items.some(t=>t.id===r.replica&&
    t.type==='chest-replica'&&t.quantity===1&&t.owner===e.actor)&&e.replica===r.replica);
  const u=subject(s,e.actor);
  if(e.kind==='recall'){
    check(r.phase==='hidden'&&e.ground===true&&e.placementReviewed===true);
    C.vacant(s,r.caster,e.at,u.place,5);
    r.phase='ground';r.at=structuredClone(e.at);r.place=u.place;
  }else{
    check(e.kind==='hide'&&r.phase==='ground'&&u.place===r.place&&e.chest===r.chest&&
      e.touchBoth===true&&distance(u.position,r.at)<=5&&e.layerAuthorized===true);
    r.phase='hidden';delete r.at;
  }
  return out;
}
const base=ceremony({id,level:4,casting:[1,'action'],range:['point','touch',null],
  target:{kind:'self',range:0},material,copper:500000,inspect,apply});
module.exports=Object.freeze({...base,follow});
