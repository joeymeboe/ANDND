'use strict';
// One earned Wizard cast and cold journal recovery on the measured room.
const assert=require('node:assert/strict');
const {setup}=require('../../spell-world/bursts-paid.cjs');
const {p,cold}=require('../../spell-world/travel.cjs');
const h=require('../../../campaign/spell-levels/1/frost-fingers.cjs');
const {s,q,a,other,engine,journal}=setup(h,'hero',2);
assert.equal(s.casters.hero.cls,'wizard');
s.units[other].position=p(1,0);
s.units.watcher.position=p(3,0);
a.liquidsReviewed=true;
const pool={place:'room',position:p(2,0),kind:'object',occupies:false,
  liquid:true,magical:false,wornBy:null,carriedBy:null,heldBy:null};
Object.assign(s.units,{pool,magic:{...pool,magical:true},flask:{...pool,carriedBy:other},
  pendant:{...pool,wornBy:other},outside:{...pool,position:p(4,0)}});
const before=cold(s),quote=engine.quote(s,q),reader=journal();
assert.doesNotMatch(JSON.stringify(quote),/watcher|flask|liquid|direction|pendant/);
const tape=[[8,2],[8,3],[8,4],[20,20],[20,1]];
const saved=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},(sides,i)=>{
  assert.equal(sides,tape[i][0]);return tape[i][1];
});
const out=reader.restore(cold(saved));
assert.deepEqual(s,before);
assert.deepEqual(out,saved.state);
assert.equal(out.turn.actions,0);
assert.equal(out.casters.hero.pools['slot-2'].remaining,s.casters.hero.pools['slot-2'].remaining-1);
assert.deepEqual(out.last.rolls,tape.map(([sides,value])=>({sides,value})));
assert.deepEqual(out.last.local.report.events.map(e=>[e.id,e.test.passes,e.part.type,e.delta.damage]),
  [[other,true,'cold',4],['watcher',false,'cold',9]]);
assert.deepEqual(out.last.local.report.frozen,['pool']);
assert.equal(out.units.pool.liquid,false);
assert.deepEqual(out.units.pool.frozenBy,{spell:h.id,instance:2});
for(const k of ['magic','flask','pendant','outside'])assert.deepEqual(out.units[k],s.units[k]);
console.log('PASS Frost Fingers · one rank-2 Wizard cast and replay, 9 cold, 4 saved, one liquid frozen');
