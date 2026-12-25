'use strict';
// N17D. Two synthetic characters in a new, disposable desktop session.
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {stage}=require('../campaign/mystic/powers-stage.cjs');
const h=stage({fixtureSeed:81}),K=h.C.house43.creator;
const play='a'.repeat(32),draft=K.party(K.defaults('mystic'),
  h.starter('Pip',{order:'faceless',discipline:'psychic-assault'}));
const labels=f=>Object.keys(K.options(h.starter()).fields.find(v=>v.id===f).options);
assert.deepEqual(labels('mystic-talents'),['energy-beam']);
assert.deepEqual(labels('mystic-order').sort(),['avatar','blade','faceless']);
assert.equal(require('../campaign/game-runtime.cjs').Characters.creator2.classes.mystic,undefined);
const dir=mkdtempSync(join(tmpdir(),'andnd-mystic-'));
let db,view,i=0;
function state(){
  const journal=h.get('session-journal40').open(dir);
  try{return journal.read(play).snapshot.state.play}finally{journal.close()}
}
function send(q){view=db.handle({play,width:320,...q})}
function choice(verb){
  const a=view.actions.find(c=>c.verb===verb&&(verb!=='ability'||c.label.startsWith('Exaltation')&&c.label.includes('1 psi')));
  assert(a,verb);
  return {op:'choose',choice:a.id,stamp:view.stamp,operation:(++i).toString(16).padStart(32,'0')};
}
const psi=()=>view.sheet.counters.find(c=>c.id==='psi').left;
try{
  db=h.open(dir);
  for(const forged of [{level:5},{source:'fixture'},{picks:{...draft.ally.picks,'mystic-talents':['mind-thrust']}},
      {picks:{...draft.ally.picks,'mystic-bonus':['exp-nomadic-guile']}}])
    assert.throws(()=>send({op:'new',draft:{...draft,ally:{...draft.ally,...forged}}}));
  send({op:'new',draft});
  const first=state();assert.equal(psi(),4);
  send(choice('ability'));assert.equal(psi(),4);
  send(choice('cancel'));assert.equal(psi(),4);
  send(choice('ability'));const commit=choice('confirm');send(commit);
  assert.equal(psi(),3);assert.throws(()=>send(commit));
  const stamp=view.stamp;
  db.close();db=stage().open(dir);send({op:'resume'});
  assert.equal(psi(),3);assert.equal(view.stamp,stamp);
  assert(!view.actions.some(c=>c.label.startsWith('Exaltation')));
  const s=state();
  assert.equal(s.clock,first.clock+6);assert.equal(s.dice,first.dice);
  assert.equal(s.sheets.ally.resources.psi,4);
  assert.deepEqual(s.buffs,[{target:'hero',caster:'hero',spell:'exp-exaltation',hp:6,psi:1}]);
  const rested=structuredClone(s),rest=h.get("session-rest43").forTests(h.get("dm-house-events43"),()=>true);
  rest.perform(rested,{op:"rest",key:{kind:"long",id:"begin",at:s.clock,owner:s.actor}},[]);
  assert(!rested.buffs);assert.equal(rested.sheets.hero.resources.psi,4);
  const cast=h.runtime.CreatorCasting43;
  const b={units:{hero:{id:'hero',profile:h.C.profile(s.sheets.hero)}},result:'victory',recoveryHours:0};
  const data={members:['hero'],actors:s.sheets,buffs:s.buffs};
  assert.throws(()=>cast.resume(structuredClone(b),{...data,buffs:[{...s.buffs[0],hp:7}]}));
  cast.resume(b,data);cast.tick(b);
  assert.equal(cast.absorb(b.units.hero,2),2);
  s.buffs=cast.buffs(b);assert.equal(s.buffs[0].hp,4);
  assert.equal(h.get('session-powers43').absorb(s,'hero',5),1);
  assert(!s.buffs);
  console.log('N17D · creator filters, forged starts, cancel, single debit, SQLite reopen, ward absorption and board return passed');
}finally{db?.close();rmSync(dir,{recursive:true,force:true})}
