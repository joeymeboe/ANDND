// Active benefits on synthetic actors. Spell authorization, payment and meal
// attendance have their own checks. No campaign clock or storage is used.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const C=require('../../campaign/spell-engine/conditions.cjs');
const F=require('../../campaign/spell-focus.cjs');
const {setup,cold}=require('../spell-world/knowledge.cjs');
const feast=require('../../campaign/spell-levels/6/heroes-feast.cjs');
const Saves=require('../../campaign/spell-engine/saves.cjs');
const Attacks=require('../../campaign/spell-engine/attacks.cjs');
const never=()=>assert.fail('unexpected roll');
const link=(spell,caster,target,instance)=>({spell,caster,target,instance,concentration:true,start:90,until:150});
function meal(actor){
  const {s,event,other}=setup(actor);
  const u=s.units[actor];
  Object.assign(u,{place:'room',immune:['cold'],conditionImmunities:['charmed'],
    conditions:[{id:'fear',kind:'frightened'},{id:'ill',kind:'disease'},{id:'charm',kind:'charmed'}]});
  s.clock=700;
  const e=event(feast.id,6,[]);
  const started=feast.apply(s,e,{stamp:s.sceneStamp,revision:s.revision,place:u.place,clear:true,
    startedAt:100,bowlConsumed:true,position:u.position});
  started.clock=4300;
  const out=feast.eat(started,{...e,revision:started.revision},
    {confirmed:true,stamp:s.sceneStamp,instance:e.instance,start:700,fullHour:[actor]},()=>6);
  out.effects.push({target:actor,condition:'poisoned',conditionId:'venom',start:4300,until:90701});
  return {s:out,other,source:e.instance+'-'+actor};
}
function checkFocus(s,actor,tape,spendResistance=false){
  const before=structuredClone(s),source=F.current(s,actor);
  const event={revision:s.revision,actor,instance:source.instance,reason:'damage',damage:9,spendResistance};
  const after=F.resolve(s,event,(sides,i)=>{
    assert.equal(sides,tape[i]?.[0]);return tape[i][1];
  });
  assert.deepEqual(after.lastFocus.rolls,tape.map(([sides,value])=>({sides,value})));
  assert.deepEqual(s,before);
  assert.throws(()=>F.resolve(after,event,never),/concentration event/);
  return after;
}
for(const actor of ['hero','ally']){
  test(actor+' · one meal, suppression, recovery and exact expiry',()=>{
    const {s,source,other}=meal(actor),before=cold(s);
    const check=(state,active)=>{
      const immune=active?['charmed','poison','poisoned','frightened']:['charmed'];
      assert.deepEqual(C.immunities(state,actor),new Set(immune));
      assert.deepEqual(C.damageImmunities(state,actor),active?['cold','poison']:['cold']);
      assert.equal(C.saveAdvantage(state,actor,'wis'),Number(active));
      assert.equal(C.saveAdvantage(state,actor,'con'),0);
      assert.deepEqual(C.list(state,actor).map(r=>r.id),active?[]:['fear','venom']);
      assert.equal(C.traits(state,actor).frightened,!active);
      assert.equal(C.traits(state,actor).poisoned,!active);
      assert.deepEqual(C.damageImmunities(state,other),[]);
      assert.equal(C.saveAdvantage(state,other,'wis'),0);
    };
    check(s,true);assert.deepEqual(cold(s),before);
    s.feastBenefits[source].suppressed=true;check(s,false);
    delete s.feastBenefits[source].suppressed;check(s,true);
    // Overlap is a read-only projection. No second HP gain or meal is created.
    const overlap=cold(s);
    overlap.feastBenefits.second={target:actor,gain:7,start:4301,until:90701};
    overlap.clock=4301;check(overlap,true);
    overlap.feastBenefits[source].suppressed=true;check(overlap,true);
    delete overlap.feastBenefits.second;check(overlap,false);
    s.clock=90699;check(s,true);
    s.clock=90700;check(s,false);check(feast.expire(s),false);
  });
  test(actor+' · Wisdom advantage and poison immunity reach the shared resolvers',()=>{
    const {s,source}=meal(actor),u=s.units[actor];
    const score=values=>{
      const save=Saves.save(s,actor,'wis',12,0,n=>{assert.equal(n,20);return values.shift()});
      assert.deepEqual(values,[]);return save.total;
    };
    assert.equal(score([2,15]),15);
    u.saveModifiers={wis:{advantage:1}};
    assert.equal(score([15,2]),15);
    u.saveModifiers.wis.disadvantage=1;
    assert.equal(score([7]),7);
    const hit=()=>{
      const e={id:actor},hp=u.hp;
      Attacks.damage(s,e,{type:'poison',sum:7,values:[7]}, {},never);
      return hp-u.hp;
    };
    assert.equal(hit(),0);
    s.feastBenefits[source].suppressed=true;
    assert.equal(hit(),7);
    assert.deepEqual(u.immune,['cold']);
  });
  test(actor+' · removing an overlapping link preserves the other owner in either order',()=>{
    for(const reverse of [true,false]){
      const {s,other}=setup(actor);
      const links=[actor,other].map((k,i)=>({...link('hold-person',k,'guardian',i+1),
        condition:'paralyzed',conditionId:'hold-'+k}));
      s.effects=links.slice();
      const [a,b]=reverse?links.reverse():links;
      a.suppressed=true;
      assert.equal(C.traits(s,'guardian').paralyzed,true);
      assert.equal(F.current(s,a.caster).instance,a.instance);
      C.remove(s,'guardian',b.conditionId);
      assert.equal(C.traits(s,'guardian').paralyzed,false);
      assert.equal(F.current(s,b.caster),null);
      assert.throws(()=>C.remove(s,'guardian',b.conditionId),/identity/);
      a.suppressed=false;
      assert.equal(C.traits(s,'guardian').paralyzed,true);
      s.clock=a.until;
      assert.equal(C.traits(s,'guardian').paralyzed,false);
      assert.equal(F.current(s,a.caster),null);
    }
  });
  test(actor+' · indefinite links, a missing end and condition-driven focus loss',()=>{
    const {s,other}=setup(actor);
    const live={...link('hold-person',other,actor,2),condition:'paralyzed',conditionId:'held',until:null};
    s.effects=[link('guidance',actor,other,1),live];
    const noEnd=structuredClone(s);
    delete noEnd.effects[1].until;
    assert.equal(F.current(noEnd,other),null);
    assert(C.traits(noEnd,actor).canAct);
    const event={id:actor};
    Attacks.damage(s,event,{type:'cold',sum:1},{},never);
    assert.equal(event.focus.reason,'incapacitated');
    assert.deepEqual(event.focus.rolls,[]);
    assert.equal(F.current(s,actor),null);
    s.clock=100000;
    assert.equal(F.current(s,other).instance,2);
    assert(C.traits(s,actor).paralyzed);
    C.remove(s,actor,'held');
    assert(C.traits(s,actor).canAct);
    assert.equal(F.current(s,other),null);
  });
  test(actor+' · one Bless die, independent owners, suppression, expiry and advantage cancellation',()=>{
    const {s,other}=setup(actor);
    const mine=link('bless',actor,actor,1),theirs=link('bless',other,actor,2);
    s.effects=[mine,{...mine,target:other},theirs];
    const mod=s.units[actor].saveModifiers={con:{advantage:2}};
    assert.equal(checkFocus(s,actor,[[20,2],[20,6],[4,2]]).lastFocus.total,10);
    mod.con.disadvantage=1;
    assert.equal(checkFocus(s,actor,[[20,4],[4,4]]).lastFocus.total,10);
    mod.con.advantage=0;
    mine.suppressed=true;theirs.suppressed=true;
    const lost=checkFocus(s,actor,[[20,12],[20,7]]);
    assert.equal(lost.lastFocus.total,9);
    assert.deepEqual(lost.effects,[theirs]);
    assert.equal(F.current(lost,other).instance,2);
    theirs.suppressed=false;
    assert.equal(checkFocus(s,actor,[[20,12],[20,7],[4,1]]).lastFocus.ended,false);
    theirs.until=s.clock;
    assert.equal(checkFocus(s,actor,[[20,12],[20,7]]).lastFocus.ended,true);
  });
  test(actor+' · suppressed Resistance cannot be spent and condition loss ends only the active caster',()=>{
    const {s,other}=setup(actor),a=link('guidance',actor,actor,1),b=link('resistance',other,actor,2);
    s.effects=[a,b];
    const event={revision:s.revision,actor,instance:1};
    for(const patch of [{suppressed:true},{until:s.clock},{start:s.clock+1}]){
      const bad=structuredClone(s);Object.assign(bad.effects[1],patch);
      assert.throws(()=>F.resolve(bad,{...event,reason:'damage',damage:4,spendResistance:true},never),/concentration/);
    }
    const spent=checkFocus(s,actor,[[20,5],[4,3]],true);
    assert.deepEqual(spent.effects,[a]);
    assert.equal(F.current(spent,other),null);
    const stop={...event,reason:'incapacitated'};
    for(const kind of ['incapacitated','paralyzed','stunned','unconscious','petrified']){
      const copy=structuredClone(s);
      copy.units[actor].conditions=[{id:'disabled',kind}];
      assert.throws(()=>F.resolve(copy,{...event,reason:'damage',damage:3},never),/concentration/);
      const out=F.resolve(copy,stop,never);
      assert.deepEqual(out.effects,[b]);
      assert.deepEqual(out.lastFocus.rolls,[]);
      copy.units[actor].conditions[0].suppressed=true;
      assert.throws(()=>F.resolve(copy,stop,never),/concentration/);
    }
  });
}
