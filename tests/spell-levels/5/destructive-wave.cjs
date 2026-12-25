'use strict';
const {assert,setup,point:p,cold,paid,run}=require('../../dm-spell-instant.cjs');
const wave=require('../../../campaign/spell-levels/5/destructive-wave.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {view}=require('../../dm-spell-instant.cjs');
const {list}=require('../../../campaign/spell-engine/conditions.cjs');
function build({s,q,other,actor}){
  s.casters[actor].components.freeHands=0;
  s.units[other].position=p(6);
  s.units.guardian.position=p(3);
  s.units.guardian.saves.con=20;
  q.targets=[other,'guardian'];q.decision='radiant';
}
function verify({s,other,actor},out){
  assert.equal(out.turn.actions,0);
  assert.equal(out.last.rolls.length,12);
  const [a,b]=out.last.events;
  assert.deepEqual(a.parts.map(d=>[d.type,d.values.length,d.sum]),[['thunder',5,15],['radiant',5,15]]);
  assert.deepEqual(a.parts,b.parts);
  assert.equal(a.delta.damage,30);
  assert.equal(b.delta.damage,14);
  assert(list(out,other).some(c=>c.kind==='prone'));
  assert(!list(out,'guardian').some(c=>c.kind==='prone'));
  assert.deepEqual(out.units[actor],s.units[actor]);
}
function edges(){
  const f=setup(wave),{s,q,other,engine}=f;build(f);
  const before=engine.quote(s,q);
  q.decision='necrotic';
  assert.throws(()=>engine.commit(s,q,before,null,()=>1));
  s.units[other].conditionImmunities=['prone'];s.units[other].resist=['necrotic'];
  q.targets=[other];
  const out=paid(f);
  assert.equal(out.last.events[0].delta.damage,22);
  assert.deepEqual(out.units.guardian,s.units.guardian);
  assert.deepEqual(list(out,other),[]);
  const combined=cold(s);
  delete combined.units[other].resist;
  const withScene=create(library,s=>({...view(s),revision:s.revision}),[wave]);
  combined.effects.push({spell:'aura-of-life',caster:other,target:other,rank:4,instance:1,
    concentration:true,start:0,until:600});
  const protectedHit=paid({...f,s:combined,engine:withScene},n=>n===20?1:3);
  assert.equal(protectedHit.last.events[0].delta.damage,22);
  combined.effects[0].spell='circle-of-power';
  const noHit=paid({...f,s:combined,engine:withScene},n=>n===20?20:3);
  assert(noHit.last.events[0].negated);assert.equal(noHit.units[other].hp,120);
  for(const diff of [{decision:'cold'},{targets:[other,other]},{targets:[]}]){
    assert.throws(()=>engine.quote(s,{...q,...diff}));
  }
  for(const change of [t=>t.casters.hero.components.canSpeak=false,t=>t.units[other].position=p(7),
    t=>t.units[other].hidden=true,t=>t.blocked=true]){
    const bad=cold(s);change(bad);assert.throws(()=>engine.quote(bad,q));
  }
}
run(wave,build,verify,edges);
