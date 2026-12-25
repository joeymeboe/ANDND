'use strict';
const assert=require('node:assert/strict');
const h=require('../../../campaign/spell-levels/5/holy-weapon.cjs');
const C=require('../../../campaign/spell-engine/conditions.cjs');
const {run,cold,p,no,scene,timing,advance}=require('../../../evidence/production/spells/6.6/phone-b4/fixtures.cjs');
run(h,{object:true,choices:['imbue'],
  prepare({state:s,actor}){
    s.units.relic={kind:'object',type:'weapon',instance:'item-a',magical:false,destroyed:false,
      place:'room',position:p(1),carriedBy:actor};
    s.weaponOffers={[actor]:{imbue:{actor,reviewed:true,weapon:'relic',instance:'item-a',
      stamp:s.sceneStamp,revision:s.revision}}};
  },
  verify({state,q,actor,other,engine,quote,after,link,event,expired,released,suppressed}){
    for(const patch of [{instance:'item-b'},{destroyed:true},{hidden:true},{position:p(3)},
      {magical:true},{type:'book'}]){
      const bad=cold(state);Object.assign(bad.units.relic,patch);
      assert.throws(()=>engine.commit(bad,q,quote,null,no));
    }
    const hands=cold(state);hands.casters[actor].components.freeHands=0;
    assert.throws(()=>engine.quote(hands,q));
    assert.deepEqual(h.traits(after,'relic'),{magical:true,bright:30,dimTo:60});
    const hit={...event,weapon:'relic'},d8=d=>{assert.equal(d,8);return 3};
    assert.equal(h.extra(after,hit,d8).sum,6);
    assert.equal(h.extra(after,{...hit,critical:true},d8).sum,12);
    assert(!h.extra(after,{...hit,hit:false},no));assert(!h.extra(after,{...hit,weapon:'other'},no));
    for(const s of [expired,released,suppressed]){
      assert(!h.extra(s,hit,no));assert(!h.traits(s,'relic').magical);
    }
    released.units.relic.magical=true;assert(h.traits(released,'relic').magical);
    const cmd={revision:after.revision,actor,instance:link.instance,stamp:after.sceneStamp,targets:[other,'guardian']};
    assert.throws(()=>h.burst(after,cmd,scene(after),no));
    const next=cold(after);next.turn=timing.next(next.turn,actor);next.turnNo++;
    next.units.relic.carriedBy=other;next.units.guardian.position=p(7);
    assert.equal(h.extra(next,{...hit,actor:other},d8).sum,6);
    for(const change of [s=>s.units.guardian.position=p(8),s=>s.units.guardian.hidden=true,
      s=>s.barrier=7,s=>s.units.relic.instance='other']){
      const bad=cold(next);change(bad);assert.throws(()=>h.burst(bad,cmd,scene(bad),no));
    }
    const draw=(d,i)=>d===8?3:i===4?1:20;
    const out=h.burst(next,cmd,scene(next),draw);
    assert.deepEqual(out,h.burst(cold(next),cold(cmd),scene(next),draw));
    assert(!out.turn.bonus&&!h.active(out,actor));assert.deepEqual(out.casters,next.casters);
    assert.deepEqual(out.lastBurst.rolls.map(r=>r.sides),[8,8,8,8,20,20]);
    assert.equal(out.units[other].hp,52);assert.equal(out.units.guardian.hp,58);
    assert.throws(()=>h.burst(out,cmd,scene(out),no));
    const [blind]=C.list(out,other);assert.equal(blind.kind,'blinded');
    assert(!C.list(out,'guardian').length);
    out.turn=timing.next(out.turn,other);out.turnNo++;
    const retry={actor:other,turn:out.turnNo,revision:out.revision,condition:blind.id,attempt:true};
    const fail=h.repeat(out,retry,()=>1);assert.equal(C.list(fail,other).length,1);
    assert.throws(()=>h.repeat(fail,{...retry,revision:fail.revision},no));
    const pass=h.repeat(out,retry,()=>20);assert.equal(C.list(pass,other).length,0);
    const skip=h.repeat(out,{...retry,attempt:false},no);assert.equal(C.list(skip,other).length,1);
    advance(skip,60);assert.equal(C.list(skip,other).length,0);
    return {bright:30,dimTo:60,hit:6,critical:12,burst:[12,6],blind:1};
  }
});
