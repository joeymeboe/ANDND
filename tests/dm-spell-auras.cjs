'use strict';
const {assert,setup,paid,point,view}=require('./dm-spell-instant.cjs');
const flood=require('../campaign/spell-levels/5/negative-energy-flood.cjs');
const staticSpell=require('../campaign/spell-levels/5/synaptic-static.cjs');
const sink=require('../campaign/spell-levels/4/gravity-sinkhole.cjs');
const lance=require('../campaign/spell-levels/4/raulothims-psychic-lance.cjs');
function ward(f,spell='circle-of-power'){
  f.s.effects=[{spell,rank:spell==='circle-of-power'?5:4,caster:f.other,target:f.other,
    concentration:true,start:0,until:60,instance:1}];
  return f;
}
for(const h of [flood,staticSpell,sink,lance]){
  const f=ward(setup(h)),{s,q,other,actor,engine}=f;
  if(h===lance)q.decision='visible';
  if(h===staticSpell||h===sink){q.targets=[];q.point=point(8)}
  if(h===sink)s.gravity={verified:true,actor,revision:s.revision,stamp:s.sceneStamp,
    grounded:true,contactFree:true,order:['guardian',other]};
  const out=paid(f,n=>n===20?20:3);
  const e=out.last.events.find(t=>t.id===other);
  assert.equal(out.units[other].hp,120);
  assert(e.negated&&e.save.passes&&e.save.die.length===2);
  assert(!out.effects.some(t=>t.spell===h.id&&t.target===other));
  if(!q.targets.length){
    assert(out.units.guardian.hp<120);
    const foe=out.last.events.find(t=>t.id==='guardian');
    assert(foe.save.passes&&foe.save.die.length===1&&!foe.negated);
  }
  const quote=engine.quote(s,q);
  s.effects=[];
  let rolls=0;
  assert.throws(()=>engine.commit(s,q,quote,null,()=>{rolls++;return 1}));
  assert.equal(rolls,0);
}
const f=ward(setup(flood,'ally'),'aura-of-life');
const life=paid(f);
assert.equal(life.units[f.other].hp,113);
assert.equal(life.last.rolls.length,7);
const g=setup(staticSpell);
g.q.targets=[];g.q.point=point(8);
g.s=paid(g);g.s.turn.active=g.other;
g.s.effects.push(ward(setup(flood)).s.effects[0]);
const repeat={turn:g.s.turnSerial,actor:g.other,endVerified:true,revision:g.s.revision,attempt:true,instance:2};
const result=staticSpell.endTurn(g.s,repeat,(_,i)=>i?20:1,view(g.s));
assert.deepEqual(result.result.die,[1,20]);
assert(!result.state.effects.some(r=>r.spell===staticSpell.id&&r.target===g.other));
console.log('PASS four Circle defenses and stale quotes before rolls, two opponents outside protection, necrotic resistance with concentration, voluntary repeat with advantage');
