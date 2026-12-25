'use strict';
// PHB p. 275. The old armor profile is inorganic. Other bodies require
// an explicit material ruling, independent of the gear they are wearing.
const {areaSpell}=require('./aganazzars-scorcher.cjs');
const {check,valid}=require('../../spell-rulings/host.cjs');
const {has,same}=require('../../spell-world/surfaces.cjs');
const Roll=require('../../spell-engine/rolls.cjs');
const {simultaneous}=require('../../spell-engine/attacks.cjs');
const Circle=require('../5/circle-of-power.cjs');
function review(s,scene,a,origin,cells,creatures){
  const site=s.places[a.place],objects=[],rows=[];
  check(a.objectsReviewed===true&&Array.isArray(a.silence)&&a.silence.every(p=>has(scene.cells,p)));
  const quiet=p=>has(a.silence,p)||site.cells.some(c=>c.silence===true&&same(c,p));
  for(const r of creatures){
    const u=s.units[r.id];
    if(quiet(u.position))continue;
    check(u.cls==='armor'||typeof u.inorganic==='boolean');
    rows.push({...r,disadvantage:u.cls==='armor'||u.inorganic});
  }
  // Scene-only props have no writable HP ledger. Do not silently omit
  // one that needs damage or invent a duplicate in the unit table.
  for(const r of scene.entities)if(r.kind==='object'&&has(cells,r.position)&&!quiet(r.position))
    check(s.units[r.id]?.kind==='object'&&same(s.units[r.id].position,r.position));
  for(const [k,u] of Object.entries(s.units)){
    if(u.kind!=='object'||u.place!==a.place||u.destroyed||!has(cells,u.position)||quiet(u.position))continue;
    const ray=scene.ray(origin,u.position,k);
    check(typeof ray?.clear==='boolean');
    if(!ray.clear)continue;
    check(typeof u.magical==='boolean');
    if(u.magical)continue;
    const owners=[u.wornBy,u.heldBy,u.carriedBy];
    check(owners.every(x=>x===null||valid(x)));
    if(owners.some(Boolean))continue;
    check((u.width??1)===1&&(u.heightCells??1)===1&&u.simpleDamage===true&&
      Number.isSafeInteger(u.hp)&&u.hp>0&&Number.isSafeInteger(u.maxHp)&&u.hp<=u.maxHp);
    objects.push(k);
  }
  return {rows,objects};
}
function resolve(s,{rows,objects},{damage,dc},die,scene){
  if(!rows.length&&!objects.length)return {events:[]};
  const part={type:damage.type,...Roll.dice(die,damage.sides,damage.count)};
  const events=rows.map(({id,cover,disadvantage})=>({id,...Circle.save(s,scene,id,
    {key:'con',dc,cover,disadvantage,magical:true,half:true,causes:[]},die)}));
  simultaneous(s,events,part,scene,die);
  for(const k of objects){
    const u=s.units[k],delta=Roll.damage(u,[part]);
    u.hp=delta.afterHP;u.temp=delta.afterTemp;
    if(!u.hp)u.destroyed=true;
    events.push({id:k,part,delta,hp:u.hp});
  }
  return {events};
}
module.exports=Object.freeze(areaSpell({id:'shatter',range:60,radius:10,materials:['mica-chip'],
  ability:'con',type:'thunder',sides:8,review,resolve}));
