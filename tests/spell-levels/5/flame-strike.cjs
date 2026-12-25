'use strict';
const assert=require('node:assert/strict');
const {cold,seats,start,confirm}=require('../../dm-spell-upper.cjs');
const h=require('../../../campaign/spell-levels/5/flame-strike.cjs');
const {preview}=require('../../../campaign/spell-world/targets.cjs');
const {scene}=require('../../spell-engine/pilot.cjs');
let cases=0;
for(const actor of seats)for(const context of ['board','field']){
  for(const [rank,boost,fire,radiant] of [[5,undefined,4,4],[6,'fire',5,4],[6,'radiant',4,5],[7,'fire',6,4],[7,'radiant',4,6]]){
    const f=start(actor,h.id,rank,context,[h]),{other,state:s,q,engine}=f;
    const pos=(q,z=0)=>({q,r:0,z});
    q.targets=[];q.point=pos(12);
    if(boost)q.boost=boost;
    const subject=(q,z=0)=>({hp:70,maxHp:70,temp:0,saves:{dex:0},position:pos(q,z)});
    Object.assign(s.units[other],subject(10),{resist:['fire'],conSave:0});
    s.units.guardian={...subject(12),immune:['fire'],saves:{dex:25}};
    s.units.top={...subject(14,7),hidden:true,vulnerable:['radiant']};
    s.units.above=subject(12,8);
    s.units.outside=subject(15);
    s.effects.push({spell:'guidance',caster:other,target:other,instance:1,start:0,until:60,concentration:true});
    const draw=sides=>sides===6?4:1;
    const after=confirm(f,draw);
    assert.equal(after.units[other].hp,70-fire*2-radiant*4);
    assert.equal(after.units.guardian.hp,70-radiant*2);
    assert.equal(after.units.top.hp,70-fire*4-radiant*8);
    assert.equal(after.units.above.hp,70);assert.equal(after.units.outside.hp,70);
    assert.equal(after.effects.length,0);
    const events=after.last.events;
    assert.equal(events.length,3);
    assert.deepEqual(events[0].delta.entries.map(x=>x.raw),[fire*4,radiant*4]);
    assert.equal(events[0].focus.dc,Math.max(10,fire+2*radiant));
    assert.equal(after.last.rolls.filter(r=>r.sides===20).length,4);
    assert.equal(after.last.rolls.filter(r=>r.sides===6).length,fire+radiant);
    const frame=scene(s),empty={...frame,entities:frame.entities.filter(e=>e.id!=='top')};
    const target=h.spec({rank,boost}).target;
    assert.deepEqual(preview(frame,actor,target,[],q.point),preview(empty,actor,target,[],q.point));
    assert(!JSON.stringify(engine.quote(s,q)).includes('"top"'));
    assert.throws(()=>engine.quote(s,{...q,boost:'acid'}));
    assert.throws(()=>engine.quote(s,{...q,point:pos(15)}));
    if(rank===5)assert.throws(()=>engine.quote(s,{...q,boost:'fire'}));
    else{
      const no=cold(q);delete no.boost;assert.throws(()=>engine.quote(s,no));
      const changed={...q,boost:boost==='fire'?'radiant':'fire'};
      assert.throws(()=>engine.commit(s,changed,engine.quote(s,q),null,draw));
    }
    cases++;
  }
}
console.log('Flame Strike',cases,'mixed packets, common dice, DEX, one focus check, rank/choice, replay');
