'use strict';
const assert=require('node:assert/strict');
const {fixture,commit,follow,denied,release,p,cold,each,turn,walk,ray}=require('./wall-of-sand.cjs');
const h=require('../../../campaign/spell-levels/3/wall-of-water.cjs');
const Z=require('../../../campaign/spell-world/zones.cjs');
function run(actor,rank){
  const a={shape:'line',ground:true,clearance:true,axis:'r',feet:25,start:p(2,0)};
  const f=fixture(h,actor,rank,a),{other,s}=f;
  a.start=p(13,0);denied(f);a.start=p(2,0);
  s.blocked=2;denied(f);delete s.blocked;
  const {next,report}=commit(f),n=turn(next,other);
  const path=[p(1,0),p(2,0),p(3,0)];
  assert.equal(walk(n,other,p(2,0)).world.units[other].remaining,20);
  assert.deepEqual(h.ray(n,'room',path,{rangedWeapon:true,fire:13}),{disadvantage:true,fire:6});
  assert.deepEqual(h.ray(n,'room',path,{fire:13}),{disadvantage:false,fire:6});
  assert.deepEqual(h.ray(n,'room',path.slice(0,2),{rangedWeapon:true,fire:13}),{disadvantage:true,fire:13});
  const freeze=follow(n,other,{paid:true,spellDamage:'cold',clear:true,path,safe:true});
  assert.throws(()=>h.freeze(n,{...freeze,spellDamage:'fire'}));
  const frozen=h.freeze(cold(n),freeze);
  assert.throws(()=>h.freeze(frozen,freeze));assert.throws(()=>walk(frozen,other,p(2,0)));
  assert.equal(Z.sight(frozen,'room',path,ray).clear,false);
  const hit=(state,total,resolvedDamage)=>h.strike(state,follow(state,other,
    {paid:true,section:0,total,natural:total,resolvedDamage}));
  const miss=hit(frozen,4,15),chip=hit(miss,5,14),hole=hit(cold(chip),5,1);
  assert.equal(miss.effects.at(-1).surface.panes[0].hp,15);
  assert.equal(chip.effects.at(-1).surface.panes[0].hp,1);
  assert.equal(hole.effects.at(-1).surface.panes[0].hp,0);
  assert.equal(hole.effects.at(-1).surface.panes[1].hp,null);
  assert.throws(()=>hit(hole,5,10));
  assert.throws(()=>h.freeze(hole,{...freeze,revision:hole.revision}));
  for(const off of [hole,release(frozen,actor),{...frozen,clock:700}]){
    assert.equal(walk(off,other,p(2,0)).world.units[other].remaining,25);
    assert.deepEqual(h.ray(off,'room',path,{rangedWeapon:true,fire:13}),{disadvantage:false,fire:13});
  }
  const result={...report,cost:[10,5],fire:[13,6,13],hp:[15,15,1,0]};
  if(rank===3){
    const ring={shape:'ring',ground:true,diameter:20,gridApproved:true,clearance:true,center:p(8,2)};
    const b=fixture(h,actor,rank,ring);ring.diameter=30;denied(b);ring.diameter=20;
    const r=commit(b);result.ring=r.report.journal;
    assert.equal(r.next.effects.at(-1).surface.height,20);
    assert.deepEqual(h.ray(r.next,'room',[5,6,7,8,9,10].map(q=>p(q,1)),{fire:13}),
      {fire:6,disadvantage:false});
  }
  return result;
}
if(require.main===module)each(run);
