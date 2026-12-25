'use strict';
const assert=require('node:assert/strict');
const h=require('../../../campaign/spell-levels/5/cone-of-cold.cjs');
const {cold,seats,confirm}=require('../../dm-spell-upper.cjs');
const {start,p,scene}=require('../../dm-spell-mage.cjs');
let count=0;
for(const actor of seats)for(const context of ['field','board','room'])for(const rank of [5,6,7]){
  const f=start(h,actor,rank,context),{state:s,other,q}=f;
  q.point=p(1);
  Object.assign(s.units.guardian,{position:p(12),maxHp:5,hp:5,hidden:true});
  Object.assign(s.units[other],{position:p(2),hp:1});
  s.units.outside={...cold(s.units[actor]),position:p(13)};
  s.units.saver={...cold(s.units[actor]),position:p(3),saves:{con:30}};
  const twin=cold(s);delete twin.units.guardian;
  assert.deepEqual(h.preview(scene(s),actor,q.point),h.preview(scene(twin),actor,q.point));
  // The hidden subject must change the host-only approval seal, never the
  // public target preview or the visible cost.
  const {binding:opaque,...menu}=f.engine.quote(s,q);
  const {binding:empty,...otherMenu}=f.engine.quote(twin,q);
  assert.deepEqual(menu,otherMenu);assert.notEqual(opaque,empty);
  assert.throws(()=>f.engine.commit(twin,q,f.engine.quote(s,q),null,()=>assert.fail('stale approval')));
  const paid=confirm(f,d=>d===8?3:1);
  const next=h.freeze(s,paid);
  assert.equal(next.units.saver.hp,100-Math.floor(3*(rank+3)/2));
  assert.equal(next.units[actor].hp,100);assert.equal(next.units.outside.hp,100);
  assert.equal(next.units[other].hp,0);assert(!next.units[other].dead&&!next.units[other].frozenRemains);
  assert(next.units.guardian.dead&&next.units.guardian.frozenRemains);
  const thaw={target:'guardian',verified:true,kind:'thaw',instance:next.revision,revision:next.revision};
  const after=h.thaw(cold(next),thaw);assert(!after.units.guardian.frozenRemains);
  assert.throws(()=>h.thaw(after,thaw));
  assert.throws(()=>h.thaw(next,{...thaw,verified:false}));
  for(const point of [p(0),p(2),p(1,1),p(0,0,1)])assert.throws(()=>f.engine.quote(s,{...q,point}));
  count++;
}
console.log('Cone of Cold',count,'60-foot extent, cardinal direction, save, death vs unconscious, private subject, thaw');
