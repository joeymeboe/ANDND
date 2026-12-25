'use strict';
// LLoK p. 57. Rank 8 planar delivery is outside this reader.
const {ceremony,check,valid,subject}=require('../../dm-spell-ceremony.cjs');
const {choice}=require('../../spell-rulings/host.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const C=require('../../dm-spell-custody.cjs');
const id='galders-speedy-courier';
function inspect(s,q,o){
  const p=C.store(s);
  check(!p.dispatches[q.actor]&&o.siteApproved===true&&key(o.at)===key(q.point)&&o.contactFree===true);
  C.vacant(s,q.actor,q.point,o.place,10);
  return {at:q.point,place:o.place};
}
function apply(s,c,data){
  s.parcels.dispatches[c.actor]={instance:c.instance,caster:c.actor,spell:id,phase:'open',cargo:[],
    start:s.clock,until:s.clock+600,...data};
}
function returnGoods(out,r){
  const u=subject(out,r.caster);
  check(u.place===r.place&&u.position);
  for(const {id} of r.cargo)C.transfer(out,r,id,'ground',u.position);
  delete out.parcels.dispatches[r.caster];
}
function follow(s,e){
  const {out,row:r}=C.start(s,e,'dispatches');
  const u=subject(s,e.actor);
  if(e.kind==='expiry'){
    check(e.actor===r.caster&&s.clock>=r.until);
    returnGoods(out,r);return out;
  }
  check(s.clock>=r.start&&s.clock<r.until);
  if(r.phase==='open'){
    check(e.actor===r.caster&&u.place===r.place&&e.inReach===true);
    if(e.kind==='load'){
      const items=C.pack(s,e.actor,e.items,[36,36,36],r.cargo);
      check(items.length>0);C.load(out,r,items);return out;
    }
    check(e.kind==='close'&&r.cargo.length&&valid(e.recipient)&&e.recipient!==r.caster);
    const t=subject(s,e.recipient);
    check(!t.dead&&t.kind!=='object'&&t.hp>0&&(e.met===true&&e.seen===true||
      e.sample?.owner===r.caster&&e.sample?.from===e.recipient&&e.sample?.present===true)&&
      typeof e.protected==='boolean');
    const from=choice(s.places,r.place),to=choice(s.places,t.place);
    check(valid(from.plane)&&valid(to.plane));
    if(from.plane!==to.plane||e.protected){returnGoods(out,r);return out}
    check(e.arrivalReviewed===true);
    C.vacant(s,e.recipient,e.next,t.place,5);
    r.recipient=e.recipient;r.at=structuredClone(e.next);r.phase='delivered';r.destination=t.place;
    return out;
  }
  check(r.phase==='delivered'&&r.recipient===e.actor&&u.place===r.destination&&e.inReach===true&&e.informed===true);
  if(e.kind==='return'){returnGoods(out,r);return out}
  check(e.kind==='take'&&e.capacity===true);
  C.transfer(out,r,e.item,e.actor);
  if(!r.cargo.length)delete out.parcels.dispatches[e.caster];
  return out;
}
function contents(s,e){
  const {row:r}=C.start(s,e,'dispatches');
  check(r.recipient===e.actor&&r.phase==='delivered'&&r.until>s.clock&&subject(s,e.actor).place===r.destination);
  return {ids:r.cargo.map(t=>t.id),seconds:r.until-s.clock};
}
const base=ceremony({id,level:4,casting:[1,'action'],range:['point','feet',10],target:{kind:'point',range:10,sight:false},
  duration:['timed','minute',10],seconds:600,copper:2500,consume:true,material:'courier-offering',inspect,apply});
module.exports=Object.freeze({...base,contents,follow});
