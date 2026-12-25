'use strict';
const assert=require('node:assert/strict');
const h=require('../../../campaign/spell-levels/4/blight.cjs');
const {cold,seats,confirm}=require('../../dm-spell-upper.cjs');
const {start,p}=require('../../dm-spell-mage.cjs');
const no=()=>assert.fail('unexpected draw');
let count=0;
for(const actor of seats)for(const context of ['board','room','field'])for(const rank of [4,5,6,7]){
  const f=start(h,actor,rank,context),{state:s,q,engine}=f;
  q.targets=['guardian'];
  const g=s.units.guardian;g.position=p(6);
  const out=confirm(f,d=>d===8?2:1);
  assert.equal(out.units.guardian.hp,100-2*(rank+4));
  for(const type of ['construct','undead']){
    g.type=type;
    const paid=confirm(f,no);
    assert.equal(paid.units.guardian.hp,100);assert(paid.last.events[0].immune);
  }
  g.type='plant';
  const quote=engine.quote(s,q);
  const plant=confirm(f,d=>{assert.equal(d,20);return 2});
  assert.equal(plant.units.guardian.hp,100-8*(rank+4));
  assert.equal(plant.last.rolls.length,2);
  assert.equal(confirm(f,()=>20).units.guardian.hp,100-4*(rank+4));
  g.saveModifiers={con:{advantage:1}};
  assert.equal(confirm(f,()=>2).last.rolls.length,1);
  delete g.saveModifiers;
  for(const patch of [{type:'unknown'},{hidden:true},{position:p(7)},{kind:'object'}]){
    const bad=cold(s);Object.assign(bad.units.guardian,patch);
    assert.throws(()=>engine.quote(bad,q));
  }
  g.type='beast';
  assert.throws(()=>engine.commit(s,q,quote,null,no));
  count++;
}
console.log('Blight',count,'ordinary, undead, construct, maximum plant damage, advantage, saved half, stale private type');
