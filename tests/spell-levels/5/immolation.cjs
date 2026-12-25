'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {fixture}=require('../4/phantasmal-killer.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const focus=require('../../../campaign/spell-focus.cjs');
const spell=require('../../../campaign/spell-levels/5/immolation.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const no=()=>assert.fail('unexpected roll');
const first=(save=14,die=3)=>[...Array(8).fill([6,die]),[20,save]];
const repeat=[[20,14],...Array(4).fill([6,3])];
const flames={magical:true,brightFeet:30,dimAdditionalFeet:30};
for(const actor of ['hero','ally']){
  const {caster,record}=earned(actor,spell.id);
  assert.equal(record.cls,'wizard');
  assert.equal(record.acquired,9);
  const setup=(fn,context='room',rank=5)=>fixture(spell,caster,context,rank,(s,other)=>{
    s.casters[actor].components.freeHands=0;
    fn?.(s,other);
  });
  for(const context of ['board','room','field'])for(const rank of [5,6,7])
    test(actor+' · '+context+' · rank '+rank+' fixed opening and repeat fire, ending on success',()=>{
      const {s,other,tap,end}=setup(null,context,rank);
      const review=tap('ability');
      assert.deepEqual(review.casters,s.casters);
      assert.match(review.review.label,/8d6 fire \(avg 28\) · DEX save DC 17 for half · Save chance unknown · Concentration up to 1 min/);
      assert(!/4d6|immun|resist|ash/i.test(review.review.label));
      const cast=tap('confirm',first());
      const paid=cold(s.casters);
      paid[actor].pools['slot-'+rank].remaining--;
      assert.deepEqual(cast.casters,paid);
      assert.equal(cast.units[other].hp,76);
      assert.equal(cast.effects[0].rank,rank);
      assert.equal(cast.effects[0].until,60);
      assert.deepEqual(spell.light(cast,other),flames);
      assert.equal(spell.light(cast,actor),null);
      assert.equal(focus.current(cast,actor).spell,spell.id);
      assert(!end().lastRepeat);
      const hit=end(repeat);
      assert.equal(hit.lastRepeat.turn,2);
      assert.deepEqual(hit.lastRepeat.results[0].part,{type:'fire',sum:12,values:[3,3,3,3]});
      assert.equal(hit.units[other].hp,64);
      assert.deepEqual(spell.light(hit,other),flames);
      end();
      const done=end([[20,15]]);
      assert.equal(done.lastRepeat.turn,4);
      assert.equal(done.units[other].hp,64);
      assert.deepEqual(done.casters,paid);
      assert.equal(focus.current(done,actor),null);
      assert.equal(spell.light(done,other),null);
      end();assert.deepEqual(end().lastRepeat,done.lastRepeat);
    });
  test(actor+' · initial success halves before resistance, cancellation and refusal spend nothing',()=>{
    const {s,other,tap,end,menu}=setup((s,t)=>s.units[t].resist=['fire']);
    tap('ability');assert.deepEqual(tap('cancel'),s);
    tap('ability');const saved=tap('confirm',first(15));
    assert.equal(saved.units[other].hp,94);
    assert.equal(saved.casters[actor].pools['slot-5'].remaining,s.casters[actor].pools['slot-5'].remaining-1);
    assert.deepEqual(saved.effects,[]);
    end();assert(!end().lastRepeat);
    for(const change of [x=>x.units[other].hidden=true,x=>x.units[other].dead=true,
      x=>x.casters[actor].components.canSpeak=false,x=>x.casters[actor].grants=[],
      x=>x.effects.push({spell:spell.id,caster:'guardian',target:other,start:0,until:60})]){
      const bad=cold(s);change(bad);
      const before=cold(bad);
      assert(!menu(bad).actions.some(a=>a.verb==='ability'));
      assert.deepEqual(bad,before);
    }
  });
  test(actor+' · suppression, expiry and release remove light and repeats, duplicate turn refuses',()=>{
    const {tap,end,session,other}=setup((s,t)=>s.units[t].immune=['fire']);
    tap('ability');const cast=tap('confirm',first());
    assert.equal(cast.units[other].hp,100);
    assert.deepEqual(spell.light(cast,other),flames);
    const due=end(),boundary={kind:'boundary',key:'end'};
    const release=focus.resolve(due,{actor,revision:due.revision,instance:cast.effects[0].instance,reason:'release'},no);
    const suppressed=cold(due);
    suppressed.effects[0].suppressed=true;
    for(const inactive of [release,suppressed,{...due,clock:60}]){
      assert.equal(spell.light(inactive,other),null);
      assert(!session.execute(inactive,boundary,no).lastRepeat);
    }
    const duplicate={...due,saveTurns:{[other]:due.turnSerial}};
    assert.throws(()=>session.execute(duplicate,boundary,no),/Invalid spell save/);
    assert.equal(end(repeat).units[other].hp,100);
  });
  test(actor+' · actual death alone leaves ash, at opening or repeat, and does not destroy gear',()=>{
    const damageCase=(maxHp,ward=false)=>setup((s,t)=>{
      Object.assign(s.units[t],{hp:9,maxHp,gear:[{id:'cloak'}]});
      if(ward)s.effects.push({spell:'death-ward',target:t,instance:93,caster:'guardian',start:0,until:3600});
    });
    for(const [hp,ward] of [[100,false],[9,true]]){
      const {tap,other}=damageCase(hp,ward);
      tap('ability');const cast=tap('confirm',first());
      assert.equal(cast.units[other].hp,ward?1:0);
      assert(!cast.units[other].dead&&!cast.units[other].ash);
      assert.deepEqual(spell.light(cast,other),flames);
    }
    for(const later of [false,true]){
      const {tap,end,other}=damageCase(9);
      tap('ability');let dead=tap('confirm',first(14,later?1:3));
      if(later){
        assert.equal(dead.units[other].hp,1);
        end();dead=end(repeat);
      }
      assert(dead.units[other].dead&&dead.units[other].ash);
      assert.deepEqual(dead.units[other].gear,[{id:'cloak'}]);
      assert.equal(focus.current(dead,actor),null);
      assert.equal(spell.light(dead,other),null);
    }
  });
}
