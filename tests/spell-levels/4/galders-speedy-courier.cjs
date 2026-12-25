'use strict';
const h=require('../../../campaign/spell-levels/4/galders-speedy-courier.cjs');
const {assert,site,run,point,cold,commit,setup,event,fail,cloneStep}=require('../../dm-spell-custody.cjs');
run(h,setup,(f,out)=>{
  const {other,actor,cargo}=f;
  assert.equal(out.casters[actor].components.items.find(t=>t.type==='courier-offering')?.quantity??0,0);
  const load={...event(f,out,'load'),items:cargo,inReach:true};
  const overlap=cold(load);overlap.items[1].offset[0]--;assert.throws(()=>h.follow(out,overlap));
  const full=cloneStep(h,out,load);
  assert.equal(full.parcels.items.packet.holder,'sealed');
  const close={...event(f,full,'close'),inReach:true,met:true,seen:true,recipient:other,
    protected:false,arrivalReviewed:true,next:point(6)};
  assert.throws(()=>h.follow(full,{...close,met:false}));
  assert.throws(()=>h.follow(full,{...close,next:point(7)}));
  const arrived=cloneStep(h,full,close);
  const read=event(f,arrived,'view',other);
  assert.deepEqual(h.contents(arrived,read),{ids:['cushion','packet'],seconds:600});
  assert.throws(()=>h.contents(arrived,{...read,actor}));
  const take={...read,kind:'take',item:'packet',capacity:true,inReach:true,informed:true};
  assert.throws(()=>h.follow(arrived,{...take,actor}));
  const got=cloneStep(h,arrived,take);
  assert.equal(got.parcels.items.packet.holder,other);
  const ret={...take,kind:'return',revision:got.revision};
  const returned=cloneStep(h,got,ret);
  assert.equal(returned.parcels.items.cushion.holder,'ground');
  assert.deepEqual(returned.parcels.items.cushion.position,point(0));
  assert.equal(returned.parcels.items.packet.holder,other);assert(!returned.parcels.dispatches[actor]);
  const done=cloneStep(h,got,{...take,item:'cushion',revision:got.revision});
  assert(!done.parcels.dispatches[actor]);
  for(const blocked of [true,false]){
    const copy=cold(full);
    if(!blocked){copy.places.there={plane:'other'};copy.units[other].place='there'}
    const bounced=h.follow(copy,{...close,protected:blocked});
    assert.equal(bounced.parcels.items.packet.holder,'ground');
  }
  const late=cold(arrived);late.clock+=600;
  assert.throws(()=>h.follow(late,take));
  const missed=h.follow(late,event(f,late,'expiry'));
  assert.equal(missed.parcels.items.packet.holder,'ground');
},()=>{
  for(const alter of [f=>f.a.siteApproved=false,f=>f.q.point=point(3),f=>f.s.parcels.reviewed=false,
    f=>f.s.units.guardian.position=point(1),f=>f.s.casters.hero.components.items.at(-1).copper--])
    fail(setup(site(h)),alter);
},7,['board','room','field']);
