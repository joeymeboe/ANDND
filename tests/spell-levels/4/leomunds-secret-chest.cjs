'use strict';
const h=require('../../../campaign/spell-levels/4/leomunds-secret-chest.cjs');
const {assert,site,run,point,cold,setup,event,fail,cloneStep}=require('../../dm-spell-custody.cjs');
run(h,setup,(f,out)=>{
  const {actor,a}=f;
  assert.deepEqual(out.casters[actor].components.items,f.s.casters[actor].components.items);
  assert.equal(out.parcels.items.packet.holder,'sealed');
  const recall={...event(f,out,'recall'),at:point(1),ground:true,contact:true,placementReviewed:true,replica:a.replica};
  assert.throws(()=>h.follow(out,recall));
  const ready=cold(out);ready.turn.actions=1;
  for(const x of [{at:point(2)},{at:point(0)},{actor:f.other},{replica:'other'},{ground:false}])
    assert.throws(()=>h.follow(ready,{...recall,...x}));
  const found=cloneStep(h,ready,recall);assert.equal(found.parcels.vaults[actor].phase,'ground');
  assert.equal(found.turn.actions,0);found.turn.actions=1;
  const hide={...event(f,found,'hide'),contact:true,touchBoth:true,layerAuthorized:true,chest:a.chest,replica:a.replica};
  const hidden=cloneStep(h,found,hide);assert.equal(hidden.parcels.vaults[actor].phase,'hidden');
  const ended=cloneStep(h,found,event(f,found,'end'));
  assert.equal(ended.parcels.returned[0].phase,'ordinary');assert(!ended.parcels.unavailable);
  const lost=cloneStep(h,hidden,{...event(f,hidden,'destroy'),destroyed:true,replica:a.replica});
  assert.equal(lost.parcels.items.packet.holder,'lost');
  assert(lost.parcels.unavailable.includes(a.chest));
  const late=cold(hidden);late.clock+=61*86400-1;
  const daily=event(f,late,'daily');assert.throws(()=>h.follow(late,daily,()=>1));
  late.clock++;const safe=h.follow(late,daily,()=>6);
  assert.equal(safe.lastStorage.risk,5);safe.clock+=86400;
  const fail=h.follow(safe,event(f,safe,'daily'),()=>10);
  assert.equal(fail.lastStorage.risk,10);assert(!fail.parcels.vaults[actor]);
  assert.equal(fail.parcels.items.packet.holder,'lost');
},()=>{
  for(const alter of [f=>f.a.contact=false,f=>f.a.layerAuthorized=false,f=>f.a.pairVerified=false,
    f=>f.s.parcels.items.packet.nonliving=false,f=>f.s.parcels.items.packet.holder='other',
    f=>f.s.parcels.items.packet.size[1]++,f=>f.a.cargo[1].offset[0]--,
    f=>f.s.casters.hero.components.items.at(-1).copper--,f=>f.s.casters.hero.components.items.at(-2).copper--])
    fail(setup(site(h)),alter);
},7,['board','room','field']);
