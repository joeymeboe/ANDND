'use strict';
const assert=require('node:assert/strict');
const {each,start,cold,confirm,noRoll,advance,focus}=require('./protection-from-energy.cjs');
const id='water-breathing';
const n=each(id,86400,({other,rule,q},s)=>{
  assert(rule.canBreathe(s,other,'water',false));
  assert(rule.canBreathe(s,other,'air',true));
  assert(!rule.canBreathe(s,other,'vacuum',false));
  assert(!rule.canBreathe(s,q.actor,'water',false));
  s.effects[0].suppressed=true;
  assert(!rule.canBreathe(s,other,'water',false));
  assert(rule.canBreathe(s,other,'water',true));
  assert.equal(focus.current(s,q.actor),null);
});
for(const actor of ['hero','ally']){
  const f=start(id,actor),{q,other,state:s,engine,rule}=f;
  const c=s.casters[actor].components;
  c.items[1].type='reed-or-straw';
  const all=[actor,other,'guardian'];
  for(let i=0;i<8;i++){
    const key='swimmer-'+i;
    s.units[key]={...s.units[other],position:{q:i%5,r:1+Math.floor(i/5),z:0}};all.push(key);
  }
  assert.throws(()=>engine.quote(s,{...q,targets:all}));
  const targets=all.slice(0,10);
  s.effects.push({spell:'bless',caster:actor,target:other,concentration:true,instance:1,start:0,until:60});
  const instant=confirm({...f,q:{...q,targets}});
  assert.equal(focus.current(instant,actor).spell,'bless');
  assert.deepEqual(instant.effects.slice(1).map(e=>e.target),targets);
  for(const diff of [{unseen:true},{willing:false}]){
    const changed=cold(s);Object.assign(changed.units[other],diff);
    assert.throws(()=>engine.quote(changed,q));
  }
  const ritual={...q,targets,mode:'ritual'};
  for(const change of [s=>s.context='board',s=>s.casters[actor].components.items.shift(),
    s=>s.casters[actor].components.items.pop()]){
    const changed=cold(s);change(changed);assert.throws(()=>engine.quote(changed,ritual));
  }
  const approval=engine.quote(s,ritual);
  assert.equal(approval.seconds,606);assert.equal(approval.pool,null);
  assert.equal(approval.replace,1);
  assert.throws(()=>engine.commit(s,ritual,approval,null,noRoll));
  const pending=engine.commit(s,ritual,approval,1,noRoll);
  assert.deepEqual(pending.effects,[]);assert(focus.current(pending,actor).pending);
  const step=(before,t,interrupt=false)=>engine.progress(before,before.revision,t,interrupt,noRoll);
  const mid=step(pending,605);
  assert.deepEqual(mid.effects,[]);
  const aborted=step(mid,0,true);
  assert.equal(aborted.pending,null);assert.deepEqual(aborted.effects,[]);
  assert.deepEqual(aborted.casters,s.casters);
  const stale=cold(mid);stale.units[other].willing=false;
  assert.throws(()=>step(stale,1));
  const done=step(cold(mid),1);
  assert.deepEqual(done,step(mid,1));
  assert.throws(()=>step(done,1));
  assert.equal(done.pending,null);assert.equal(done.clock,606);
  assert.deepEqual(done.casters,s.casters);
  assert.deepEqual(done.effects.map(e=>e.target),targets);
  assert(done.effects.every(e=>e.start===606&&e.until===87006&&!e.concentration));
  advance(done,86400);
  assert(!rule.canBreathe(done,other,'water',false));
}
console.log('PASS',id,n,'slot cases, ten willing subjects, two field rituals, interruptions, restart and expiry.');
