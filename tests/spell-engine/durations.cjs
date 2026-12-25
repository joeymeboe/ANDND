// Shared host time and source cleanup on synthetic board and field snapshots.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setup,cold}=require('../spell-world/knowledge.cjs');
const {grid,rail,p}=require('../spell-world/geometry.cjs');
const S=require('../../campaign/spell-support.cjs');
const F=require('../../campaign/spell-focus.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const A=require('../../campaign/spell-engine/attacks.cjs');
const spell=require('../../campaign/spell-levels/3/spirit-guardians.cjs');
const {run,commitContact}=require('../../campaign/spell-world/path.cjs');
const never=()=>assert.fail('unexpected die');
const traces=[];
for(const actor of ['hero','ally']){
  test(actor+' · split, suspended and single-jump clocks agree through simultaneous endings',()=>{
    const {s,other}=setup(actor),target=actor;
    const source={caster:other,target,start:100,until:118};
    s.effects.push({...source,spell:'regenerate',instance:1},
      // A pre-existing trap must support the later restraint. Both expire
      // together, so the host reports one expiry for each target.
      {...source,spell:'snare',target:other,instance:2,until:112,rank:1,concentration:false,
        surface:{place:'room',cells:[s.units[target].position],center:s.units[target].position,
          created:0,end:{},seen:[other],caught:target}},
      {...source,spell:'snare',rank:1,concentration:false,condition:'restrained',conditionId:'bound',instance:2,start:105,until:112},
      {...source,spell:'toxin',condition:'poisoned',conditionId:'poison',instance:3,until:null},
      {...source,spell:'bless',instance:4,start:112});
    s.feastBenefits={meal:{target,gain:10,start:100,until:112}};
    Object.assign(s.units[actor],{hp:25,maxHp:28});
    const initial=cold(s),jump=cold(s),all=S.advance(jump,18);
    let next=cold(s);
    const events=[],samples=[];
    for(const when of [104,105,106,111,112,117,118]){
      events.push(...S.advance(next,when-next.clock));
      const {hp,maxHp}=next.units[actor],state=C.traits(next,actor);
      assert.equal(hp,when>=112?18:when>=106?26:25);
      assert.equal(maxHp,when>=112?18:28);
      assert.equal(state.poisoned,when>=112);
      assert.equal(state.canMove,when<105||when>=112);
      const bonuses=S.benefits(next,actor,'attack');
      assert.deepEqual(bonuses,when>=112&&when<118?['bless']:[]);
      samples.push({when,hp,maxHp,canMove:state.canMove,poisoned:state.poisoned,bonuses});
      const restored=cold(next);
      assert.deepEqual(S.advance(restored,0),[]);
      assert.deepEqual(restored,next);
      next=restored;
    }
    assert.deepEqual(all,events);
    assert.deepEqual(all.map(e=>[e.when,e.kind,e.id]),[[105,'start',2],[112,'expire','meal'],
      [112,'expire',2],[112,'expire',2],[112,'start',4],[118,'expire',1],[118,'expire',4]]);
    assert.deepEqual(jump,next);
    assert.deepEqual(next.effects,[s.effects[3]]);
    assert.deepEqual(s,initial);
    assert.throws(()=>S.advance(next,-1));
    assert.throws(()=>S.advance(next,Number.MAX_SAFE_INTEGER));
    assert.deepEqual(next,jump);
    traces.push({actor,events,samples});
  });
  test(actor+' · suppressed effects give no benefit, spend or retroactive ticks',()=>{
    const {s}=setup(actor);
    s.effects=['regenerate','death-ward','detect-magic'].map((spell,i)=>({
      spell,instance:i,caster:actor,target:actor,start:s.clock,until:130,suppressed:true
    }));
    assert.throws(()=>S.detect(s,actor,[]));
    assert.equal(S.preventDeath(s,actor,'zero-from-damage'),false);
    S.advance(s,12);
    assert.equal(s.units[actor].hp,15);
    for(const e of s.effects)e.suppressed=false;
    assert.deepEqual(S.detect(s,actor,[]),{present:false,auras:[]});
    S.advance(s,6);
    assert.equal(s.units[actor].hp,16);
    assert.equal(S.preventDeath(s,actor,'zero-from-damage'),true);
    assert.equal(S.preventDeath(s,actor,'zero-from-damage'),false);
    S.advance(s,12);
    assert.deepEqual(s.effects,[]);
    assert.equal(s.units[actor].hp,3);
  });
  test(actor+' · one chosen Guidance, fear sight and poison, one AC bonus, baseline restored',()=>{
    const {s,other}=setup(actor);
    const snapshot=()=>({state:C.traits(s,actor),checks:S.benefits(s,actor,'check'),
      armor:S.benefits(s,'guardian','ac')});
    const baseline=snapshot();
    const link=(instance,spell,caster,target)=>({instance,spell,caster,target,start:100,until:106});
    s.effects=[link(1,'guidance',actor,actor),link(2,'guidance',other,actor),
      link(3,'shield-of-faith',actor,'guardian'),link(4,'shield-of-faith',other,'guardian'),
      {...link(5,'dread',other,actor),conditionId:'fear',condition:'frightened'}];
    const check={dc:12,mod:1};
    const score=(options,tape)=>{
      const result=S.abilityCheck(s,actor,{...check,...options},sides=>{
        const [expected,value]=tape.shift();assert.equal(sides,expected);return value;
      });
      assert.equal(tape.length,0);
      return result;
    };
    const boosted=snapshot();
    assert.deepEqual(boosted.checks,['guidance']);
    assert.deepEqual(boosted.armor,['shield-of-faith']);
    assert.equal(score({fearInSight:false},[[20,11]]).total,12);
    const low=score({fearInSight:true,guidance:2},[[20,19],[20,7],[4,3]]);
    assert.equal(low.total,11);
    assert.equal(low.passes,false);
    assert.deepEqual(s.effects.filter(e=>e.spell==='guidance').map(e=>e.instance),[1]);
    assert.throws(()=>S.abilityCheck(s,actor,{...check,guidance:2},never),/Invalid spell effect/);
    s.effects[0].suppressed=true;
    assert.throws(()=>S.abilityCheck(s,actor,{...check,guidance:1},never),/Invalid spell effect/);
    s.effects[0].suppressed=false;
    s.units[actor].conditions.push({id:'venom',kind:'poisoned'});
    assert.equal(score({advantage:1,guidance:1},[[20,10],[4,2]]).total,13);
    const tape=[18,10];
    const [event]=A.apply(s,{actor,id:'fire-bolt'},{attack:5,hit:{type:'fire',count:1,sides:10}},
      {ids:['guardian'],cover:[0]},n=>{assert.equal(n,20);return tape.shift()});
    assert.equal(event.attack.dc,16);
    assert.equal(event.attack.total,15);
    assert(!event.attack.passes);
    assert.deepEqual(tape,[]);
    assert.equal(s.units.guardian.hp,15);
    C.remove(s,actor,'venom');
    C.remove(s,actor,'fear');
    S.advance(s,6);
    assert.deepEqual(snapshot(),baseline);
    traces.push({actor,baseline,boosted,low,attack:event.attack,restored:snapshot()});
  });
  test(actor+' · pending Spirit Guardians contact cannot hit after loss, release or expiry',()=>{
    const {s,other}=setup(actor);
    const cells=grid([rail(9)]);
    const src={caster:actor,rank:3,spell:spell.id,instance:1,dc:14,concentration:true,start:100,
      until:106,alignment:'good',target:actor};
    Object.assign(s,{effects:[src],turnNo:1,areas:{},sceneStamp:'rail'});
    Object.assign(s.units.guardian,{position:p(5,0),remaining:30});
    s.units[other].position=p(8,0);
    const scene={revision:s.revision,cells:cells.cells,known:()=>true,ray:()=>({clear:true,visible:true})};
    const bound=spell.register(s,scene,'spirits',src,[actor,other]);
    const pending=run(bound,cells,{kind:'forced',subject:'guardian',revision:bound.revision,
      path:[p(4,0),p(3,0),p(2,0)],feet:15}).world;
    assert.equal(pending.units.guardian.position.q,3);
    const second={...src,caster:other,target:other,until:200};
    pending.effects.push(second);
    const pair=spell.register(pending,{...scene,revision:pending.revision},'other',second,[actor,other]);
    for(const reason of ['release','damage','incapacitated','expiry']){
      let state=cold(pair),draws=0;
      if(reason==='expiry')S.advance(state,6);
      else if(reason==='release')state=F.resolve(state,{revision:state.revision,actor,instance:1,reason},never);
      else A.damage(state,{id:actor},{type:'force',sum:reason==='damage'?1:15},{},n=>{
        assert.equal(n,20);draws++;return 1;
      });
      assert.equal(draws,Number(reason==='damage'));
      assert(!state.areas.spirits);
      assert.deepEqual(state.areas.other,pair.areas.other);
      assert.equal(F.current(state,actor),null);
      assert.equal(F.current(state,other).instance,1);
      assert.equal(spell.speed(state,'guardian',30),30);
      const {world,result}=commitContact(cold(state),state.revision,spell.contact,never);
      assert.deepEqual(result,[]);
      assert.equal(world.units.guardian.hp,15);
      assert.throws(()=>commitContact(world,world.revision,spell.contact,never));
      traces.push({actor,reason,draws,remaining:world.effects,areas:Object.keys(world.areas),result});
    }
  });
}
test('checked duration samples',()=>{
  assert.equal(traces.length,12);
  if(process.argv.includes('--trace'))console.log(JSON.stringify(traces));
});
