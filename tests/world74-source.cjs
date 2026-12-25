'use strict';
const assert=require('node:assert/strict');
const {compile,paths,validate,verifyFronts}=require('../campaign/interiors74/index.cjs');
const {verify}=require('../campaign/compiler64/verify.cjs');
const base=verify(require('../campaign/adventures/pool-road-preview/pack.json'));
const spec=require('../campaign/adventures/pool-road-preview/interiors.json');
const world=require('../campaign/adventures/pool-road-preview/world.json');
const original=JSON.stringify(base);
const p=compile(base,spec,world);
assert.deepEqual(p,compile(base,spec,world));
assert.equal(JSON.stringify(base),original);
assert.equal(p.revision,base.revision);
for(const key of ['areas','links','sources','npcs','items','events','encounters'])
  assert.deepEqual(p[key].slice(0,base[key].length),base[key]);
const room=p.areas.find(a=>a.id==='interior-e2');
const distances=paths(room.grid,room.spawn);
const event=p.events.find(r=>r.id==='inspect-e2');
assert.equal(distances.get(String(event.at)),8);
assert.equal(distances.get(String(room.interior.actions[0].at)),6);
assert.throws(()=>validate({...room,spawn:[0,0]},[]),/blocked ingress/);
assert.throws(()=>validate(room,[{at:[0,0]}]),/unreachable offer/);
assert.throws(()=>paths(['.#.'],[0,0]),/capacity/);
function refuse(fn,re){
  const d=structuredClone(spec);fn(d.sites[0]);
  assert.throws(()=>compile(base,d,world),re);
}
refuse(s=>s.when={fact:'fake',eq:true},/Invalid consequence/);
refuse(s=>s.force=true,/unknown/);
refuse(s=>s.anchor='missing',/invalid site/);
refuse(s=>s.size=[-1,2],/invalid plan/);
refuse(s=>s.actions=['e4'],/foreign alias/);
refuse(s=>s.furnish=Array(2).fill({kind:'barrels',zone:'N',size:[1,1],host:true}),/interaction host/);
refuse(s=>s.size=[6,6],/clear approach/);
refuse(s=>{delete s.actions;s.furnish=Array(2).fill({kind:'barrels',zone:'N',size:[1,1]})},/footprint/);
assert.deepEqual(p.gameplay.actions.slice(0,base.gameplay.actions.length),base.gameplay.actions);
assert.equal(p.links.filter(l=>l.id.startsWith('enter-')).length,4);
assert.deepEqual(p.links.find(l=>l.id==='enter-e4').when,{fact:'inside',eq:true});
assert.deepEqual(p.links.find(l=>l.id==='enter-e3').requires,['force-e3']);
assert.deepEqual(p.events.find(e=>e.id==='force-e3').requires,['e3']);
assert.deepEqual(p.gameplay.actions.find(e=>e.id==='force-e3').check,{stat:'str',dc:15});
assert.equal(p.areas.find(a=>a.id==='interior-e1').interior.dimensions,'estimated from facade');
const duplicate=structuredClone(spec);
duplicate.sites.push({...duplicate.sites[0],anchor:'accept'});
assert.throws(()=>compile(base,duplicate,world),/multiple entrances/);
const result=[];
for(const r of p.areas.filter(a=>a.interior)){
  const links=p.links.filter(l=>l.from===r.id);
  const offers=[...r.interior.actions,...links,...p.npcs.filter(n=>n.area===r.id),...p.events.filter(e=>e.area===r.id)];
  const route=validate(r,offers);
  for(const l of links){
    const back=p.links.find(q=>q.to===r.id&&q.from===l.to);
    assert.deepEqual(back.arrival,l.at);assert.deepEqual(back.at,l.arrival);
  }
  result.push({id:r.id,role:r.interior.role,walkable:route.size,fixtures:r.interior.objects.length,
    size:[r.grid[0].length,r.grid.length],dimensions:r.interior.dimensions,spawn:r.spawn,steps:Object.fromEntries(offers.map(o=>[o.id,route.get(String(o.at))]))});
}
if(!process.argv.includes('--quick')){
  const live=require('../campaign/catalog66/index.cjs').catalog().find(c=>c.id===base.id);
  assert.deepEqual(live.pack,p);
  const changed=structuredClone(p);
  changed.areas.find(a=>a.interior).interior.facade='other';
  assert.throws(()=>verifyFronts(changed,live.environment),/displaced facade/);
}
console.log(JSON.stringify({annex:p.annex,rooms:result},null,2));
