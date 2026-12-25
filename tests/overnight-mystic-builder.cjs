'use strict';
// N17B. Real desktop rules with only the two proposed opt-in inserts.
// Fictional opportunities, no save files or real campaign events.
const assert=require('node:assert/strict');
const {stage}=require('../campaign/mystic/builder-stage.cjs');
const M=require('../campaign/character-build/mystic/index.cjs');
const Awards=require('../campaign/dm-house-awards43.cjs');
const plain=x=>JSON.parse(JSON.stringify(x));
const seats=['hero','ally'];
const host=stage({fixtures:true});
const {C}=host,K=C.house43.creator;
const seed=K.defaults('mystic');
function draft(name,order,changes={}){
  return K.adjust({...seed,name,picks:{...seed.picks,'mystic-order':[order],...changes}});
}
const options=K.options(seed).fields;
assert.deepEqual(Object.keys(options.find(x=>x.id==='mystic-order').options),M.orderIds);
assert(options.find(x=>x.id==='mystic-disciplines').options['nomadic-mind'].includes('held'));
const ally=draft('Ember','faceless',{'mystic-bonus':['exp-nomadic-guile'],'mystic-disciplines':['psionic-restoration']});
const party=K.party(seed,ally);
const roster=K.members(plain(party));
assert.equal(C.profile(roster.ally).skills.Performance,5);
assert.throws(()=>K.actor({...seed,picks:{...seed.picks,psi:[99]}}));
assert.throws(()=>K.actor({...seed,picks:{...seed.picks,'mystic-bonus':['nomadic-mind','psychic-assault']}}));
const draftOnly=K.actor(draft('Star','unbound'));
assert(C.profile(draftOnly).mystic.learning.disciplines.includes('exp-mastery-of-time'));
assert(!C.profile(draftOnly).actions.includes('exp-borrowed-time'));
let awards=Awards.initial();
const milestones=[2,3].map(level=>({level,when:'search',at:'room',proof:'proof-'+level,prior:['prior-'+level]}));
roster.hero.hp-=2;roster.hero.hitDice=0;roster.hero.resources.psi-=2;
const initial=plain(roster);
const limits=[2,2,3,3,5],pools=[4,6,14,17,27];
function inspect(h,seat,s){
  const a=plain(s),p=h.C.profile(a),sheet=M.rebuild(h.context(a)),n=a.level;
  assert.equal(a.id,seat);
  assert.equal(p.maxHp,sheet.profile.maxHp);
  assert.deepEqual(p.mystic.learning,sheet.learning);
  assert.equal(p.mystic.limit,limits[n-1]);
  assert.equal(p.mystic.maxPsi,pools[n-1]);
  assert.equal(p.mystic.dc,sheet.profile.dc);
  assert.equal(p.ac,sheet.profile.ac);
  assert.deepEqual(p.saves,sheet.profile.saves);
  assert.deepEqual(p.skills,sheet.profile.skillBonuses);
  assert.equal(a.resources.psi,pools[n-1]-(seat==='hero'?2:0));
  assert.equal(a.hp,p.maxHp-(seat==='hero'?2:0));
  assert.equal(a.hitDice,n-(seat==='hero'?1:0));
  assert.deepEqual(a.slots,[0,0,0]);
  assert.deepEqual(a.inventory,initial[seat].inventory);
}
for(const seat of seats)inspect(host,seat,roster[seat]);
for(const level of [2,3,4,5]){
  if(level<=3){
    const m=milestones[level-2];
    const rows=Awards.qualify({milestones},awards,{phase:'commit',when:m.when,at:m.at,proof:m.proof,
      blocked:false,actor:'hero',facts:m.prior,searched:true,roster:{hero:{status:'alive',place:'room'},ally:{status:'alive',place:'room'}}});
    assert.equal(rows.length,2);
  }
  for(const seat of seats){
    const a=roster[seat],other=plain(roster[seat==='hero'?'ally':'hero']);
    const selected=level===2&&seat==='hero'?{'mystic-from':['exp-crown-of-regret'],'mystic-to':['exp-nomadic-guile']}:
      level===4?{'mystic-asi-1':['con'],'mystic-asi-2':['int']}:{};
    const step={level,picks:C.house43.level(a,level,selected).picks};
    assert.throws(()=>C.growth.apply(a,step));
    const source=level<=3?awards:{kind:'fixture',level,actor:seat,id:'example-'+seat+'-'+level};
    if(level===2){
      assert.throws(()=>host.claim(a,step,Awards.initial()));
      assert.throws(()=>host.claim(a,{...step,picks:{...step.picks,psi:[99]}},source));
    }
    if(level===4)assert.throws(()=>host.claim(a,step,awards));
    const out=host.claim(a,step,source);
    if(level<=3){
      awards=out.awards;
      assert.equal(out.events[0].target,seat);assert.equal(awards.members[seat].level,level);
    }
    assert.throws(()=>host.claim(a,step,source));
    roster[seat]=plain(out.actor);
    assert.deepEqual(roster[seat==='hero'?'ally':'hero'],other);
    inspect(host,seat,out.actor);
  }
}
assert.equal(awards.stage,2);
const receipts=plain(host.receipts());
const fresh=stage({fixtures:true,receipts});
const house=stage({receipts:receipts.filter(r=>r.level<=3)});
for(const seat of seats){
  const a=roster[seat];
  inspect(fresh,seat,a);
  assert.throws(()=>house.C.profile(a));
  assert.throws(()=>fresh.C.growth.options(a,6));
  assert.equal(fresh.C.shortRest(a).resources.psi,a.resources.psi);
  const rested=fresh.C.longRest(a);
  assert.equal(rested.resources.psi,27);
  assert.equal(rested.hp,fresh.C.profile(rested).maxHp);
  const bad=plain(a);bad.advances.at(-1).picks['mystic-talents']=['mind-thrust'];
  assert.throws(()=>fresh.C.profile(bad));
}
assert.equal(require('../campaign/game-runtime.cjs').Characters.creator2.classes.mystic,undefined);
console.log('N17B · native party and two Orders through 5 · 4 House claims + 4 fixture claims · replay, deficits and holds');
