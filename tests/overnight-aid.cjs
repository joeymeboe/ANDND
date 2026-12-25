'use strict';
const assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),H=C.house43,K=H.creator;
const E=require('../campaign/dm-house-events43.cjs');
const aid=require('../campaign/session-aid43.cjs');
const play='a'.repeat(32),seed=1;
const builds=()=>K.party(K.defaults('cleric'),{...K.defaults('cleric'),name:'Pip'});
function prepare(s,k,rest=true){
  for(const level of [2,3]){
    const a=s.sheets[k],picks=H.level(a,level).picks;
    if(level===3)picks['growth-spell-prepared'][0]='aid';
    H.checkAdvance(a,{level,picks});
    s.sheets[k]=C.growth.apply(a,{level,picks});
  }
  if(rest)s.sheets[k]=C.longRest(s.sheets[k]);
}
function scene(k,rest=true){
  const s=E.start({inventory:{entry:'yard'}},{play,seed,partyBuild:builds()});
  s.actor=k;
  s.members.hero.position=['floor',0,0];s.members.ally.position=['floor',1,0];
  prepare(s,k,rest);
  return s;
}
function menu(s,proof=true){
  const out=[];
  aid.collect(E,s,(op,key,label,verb,h)=>out.push({op,key,label,verb,run:h.run}),()=>proof);
  return out;
}
function cast(s,target,rows=[]){
  const cmd=menu(s).find(m=>m.key.target===target);
  assert(cmd);
  cmd.run(rows);return rows;
}
function tick(s,n,rows=[]){
  return E.tick(s,n,rows);
}
for(const k of ['hero','ally']){
  const t=k==='hero'?'ally':'hero',s=scene(k,false);
  assert.equal(menu(s).length,0);
  const a=s.sheets[k]=C.longRest(s.sheets[k]);
  s.world.smoke=['yard'];assert.equal(E.canSee(s,k),false);
  const before=structuredClone(s);
  assert.deepEqual(menu(s).map(m=>m.key.target),['hero','ally','both']);
  assert.deepEqual(menu(s,false).map(m=>m.key.target),[k]);
  assert.deepEqual(structuredClone(s),before);
  for(const f of [q=>q.members[t].position[1]=8,q=>q.members[t].position[0]='other',
    q=>q.members[t].status='lost',q=>q.members[t].place='away',q=>q.members[t].fallen=true]){
    const q=structuredClone(s);f(q);
    assert.deepEqual(menu(q).map(m=>m.key.target),[k]);
  }
  for(const f of [q=>q.sheets[k].hp=0,q=>q.sheets[k].slots[1]=0,q=>q.fight={},q=>q.pending={},
    q=>q.members[k].spentGrant=q.sheets[k].inventory.find(i=>i.type==='amulet').id]){
    const q=structuredClone(s);f(q);assert.equal(menu(q).length,0);
  }
  const base=a.hp;
  assert.throws(()=>C.profile({...a,hp:base+1}));
  s.checkAids=[{id:'guidance',caster:k,target:k,until:60}];
  s.sheets[t].hp=0;
  const rows=cast(s,'both');
  assert.equal(s.checkAids.length,1);assert.equal(s.dice,0);assert.equal(s.clock,6);
  assert.equal(rows[0].data.until,28800);assert.equal(a.slots[1],1);
  assert.deepEqual(aid.read(s,k),{hp:base+5,maxHp:base+5,bonus:5,until:28800});
  assert.equal(aid.read(s,t).hp,5);
  C.profile(a);
  const absorb=require('../campaign/session-powers43.cjs').absorb;
  s.buffs=[{target:k,spell:'false-life',hp:4,left:600}];
  aid.damage(s,k,absorb(s,k,7));
  assert.equal(aid.read(s,k).hp,base+2);assert.equal(s.buffs,undefined);
  aid.damage(s,k,6);assert.equal(a.hp,base-4);
  assert.equal(aid.heal(s,k,40),9);assert.equal(aid.read(s,k).hp,base+5);
  aid.damage(s,k,3);
  s.members[t].place='away';
  const repeat=cast(s,k);
  assert.equal(repeat[0].data.changes[0].delta,0);
  assert.equal(aid.read(s,k).hp,base+2);
  assert.equal(a.slots[1],0);assert.equal(menu(s).length,0);
  tick(s,28800-s.clock-1);
  assert.equal(aid.read(s,t).bonus,5);
  s.senses=[{caster:t,id:'detect-magic',until:s.clock+100}];
  const expired=[];
  assert.deepEqual(tick(s,1,expired),[t]);assert.equal(s.senses,undefined);
  assert.deepEqual(expired.at(-1).audience,[t]);assert.equal(aid.read(s,t).hp,0);
  assert.equal(s.members[t].status,'alive');
  assert.equal(aid.read(s,k).hp,base+2);
  assert.deepEqual(tick(s,6),[]);assert.equal(s.aid,undefined);assert.equal(a.hp,base-3);
}
{
  const s=scene('hero');s.members.hero.drain=2;
  const a=s.sheets.hero;a.hp-=2;const base=a.hp;
  cast(s,'hero');
  const full=base+5;
  assert.deepEqual(aid.read(s,'hero'),{hp:full,maxHp:full,bonus:5,until:28800});
  const massive=structuredClone(s);
  aid.damage(massive,'hero',full*2);
  assert.equal(massive.members.hero.status,'lost');assert.equal(aid.heal(massive,'hero',4),0);
  aid.damage(s,'hero',full*2-1);
  assert.equal(s.members.hero.status,'alive');assert.equal(a.hp,0);
  s.fight={effects:{hero:{pass:1,fail:2}}};
  assert.equal(aid.heal(s,'hero',3),3);
  assert.deepEqual(s.fight.effects.hero,{pass:0,fail:0});
}
{
  const s=scene('hero');
  cast(s,'hero');
  s.members.hero.drain=C.profile(s.sheets.hero).maxHp;
  aid.write(s,'hero',3);
  assert.deepEqual(tick(s,28800-s.clock),['hero']);
  assert.equal(s.members.hero.status,'lost');
  assert.deepEqual(s.aidRecovery,{hero:true});
}
{
  // No 3rd-level slot is available in the House. Seed a prior stronger
  // source solely to check the existing overlap and fallback semantics.
  const s=scene('hero'),base=s.sheets.hero.hp;
  s.aid={sources:[{caster:'ally',target:'hero',rank:3,until:20}],extra:{hero:10}};
  cast(s,'hero');assert.equal(aid.read(s,'hero').hp,base+10);
  aid.damage(s,'hero',3);
  const rows=[];
  tick(s,28800-s.clock,rows);
  assert.deepEqual(rows.map(r=>r.data.drop),[5,5]);assert.equal(s.sheets.hero.hp,base-3);
  assert.equal(s.aid,undefined);
}
// Ordinary choices and clock in the real writer, with the public test yard.
const {yard}=require('./spell-house-return.cjs');
const powers=require('../campaign/session-powers43.cjs');
const dm=yard(s=>prepare(s,'hero'));
const start=dm.start({play,seed,partyBuild:builds()});
const choose=(s,filter)=>dm.choose(s,{head:dm.head(s),id:dm.scene(s).actions.find(filter).id});
const review=choose(start,x=>x.target?.id==='aid'&&x.target.target==='both');
assert.match(dm.view(review).actions[0].label,/8 hours · Action · Slot 2/);
const kept=choose(review,x=>x.op==='cancel');
assert.equal(kept.play.clock,0);assert.equal(kept.play.sheets.hero.slots[1],2);
assert.equal(kept.play.aid,undefined);
const cold=s=>dm.restore(JSON.parse(JSON.stringify(s)),dm.head(s));
const done=choose(cold(review),x=>x.op==='confirm');
assert.equal(done.play.clock,6);assert.equal(done.play.dice,0);
assert.equal(done.play.sheets.hero.slots[1],1);
assert.deepEqual(cold(done),done);
const changed=structuredClone(done);changed.play.aid.sources[0].until++;
assert.throws(()=>dm.restore(changed,dm.head(done)));
// Also replay a deadline crossed during an unrelated caster's action.
const near=yard(s=>{
  prepare(s,'hero');
  s.aid={sources:[{caster:'ally',target:'ally',rank:2,until:6}],extra:{ally:5}};
});
const boundary=near.start({play,seed,partyBuild:builds()});
const click=(s,filter)=>near.choose(s,{head:near.head(s),id:near.scene(s).actions.find(filter).id});
const final=click(click(boundary,x=>x.target?.id==='aid'&&x.target.target==='hero'),x=>x.op==='confirm');
assert.equal(aid.read(final.play,'ally').bonus,0);
assert.equal(aid.read(final.play,'hero').bonus,5);
assert.deepEqual(near.restore(structuredClone(final),near.head(final)),final);
const stale=scene('hero'),{run,...offer}=menu(stale)[2];
stale.sheets.hero.slots[1]=0;
assert.throws(()=>powers.create(E,{adjacent:()=>true}).perform(stale,offer,[]));
assert.equal(stale.clock,0);assert.equal(stale.aid,undefined);
console.log('PASS native Aid adapter · both seats, bounded targeting, real slots, HP arithmetic, timed overlap, expiry, ordinary confirmation, cancel, replay and tamper refusal.');
