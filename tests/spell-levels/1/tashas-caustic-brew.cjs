'use strict';
// One earned slot and one cold restore. Alternate host actions use that
// same recovered source, without a second cast or repeated damage rolls.
const assert=require('node:assert/strict');
const {setup}=require('../../spell-world/bursts-paid.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const {follow,turn,p,cold,none}=require('../3/wall-of-sand.cjs');
const h=require('../../../campaign/spell-levels/1/tashas-caustic-brew.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const {s,q,a,other,engine,journal}=setup(h,'hero',2);
assert.equal(s.casters.hero.cls,'wizard');
s.casters.hero.components.items[0].type='rotten-food';
s.units[other].position=p(1,0);
s.units.edge={...cold(s.units[other]),position:p(6,0)};
s.units.beyond={...cold(s.units[other]),position:p(7,0)};
const before=cold(s),quote=engine.quote(s,q);
assert.doesNotMatch(JSON.stringify(quote),/watcher|edge|beyond|direction/);
a.direction={q:-1,r:0};
assert.throws(()=>engine.commit(s,q,quote,null,none));
a.direction={q:1,r:0};
const reader=journal(),rec=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},(d,i)=>{
  assert.equal(d,20);return [1,2,20][i];
});
const out=reader.restore(cold(rec));
assert.deepEqual(out,rec.state);
assert.deepEqual(s,before);
assert.equal(out.turn.actions,0);
assert.deepEqual(out.casters.hero.components,s.casters.hero.components);
assert.equal(out.casters.hero.pools['slot-2'].remaining,s.casters.hero.pools['slot-2'].remaining-1);
assert.deepEqual(out.last.events.map(e=>[e.id,e.save.passes]),[[other,false],['watcher',false],['edge',true]]);
assert.deepEqual(out.effects.map(r=>r.target),[other,'watcher']);
assert.deepEqual(out.units,s.units);
const atStart=turn(out,other),event=(n,details)=>follow(n,other,{caster:'hero',...details});
const scrape=n=>h.clean(n,event(n,{kind:'scrape',target:other,reachable:true}),scene(n,other));
assert.throws(()=>scrape(atStart));
const hit=h.start(atStart,event(atStart,{kind:'start'}),(d,i)=>{
  assert.equal(d,4);return [1,2,3,4][i];
});
assert.deepEqual(hit.events[0].part,{type:'acid',values:[1,2,3,4],sum:10});
assert.equal(hit.world.units[other].hp,90);
assert.throws(()=>h.start(hit.world,event(hit.world,{kind:'start'}),none));
const self=scrape(hit.world);
assert.equal(self.turn.actions,0);
assert.deepEqual(self.effects.map(r=>r.target),['watcher']);
const help=turn(hit.world,'hero');
const wash=(n,waterAvailable)=>h.clean(n,follow(n,'hero',{kind:'wash',caster:'hero',
  target:other,reachable:true,waterAvailable}),scene(n,'hero'));
assert.throws(()=>wash(help,false));
const far=cold(help);far.units[other].position=p(8,0);
assert.throws(()=>wash(far,true));
const clean=wash(help,true);
assert.equal(clean.turn.actions,0);
assert.deepEqual(clean.effects.map(r=>r.target),['watcher']);
const source={spell:h.id,caster:'hero',rank:2,target:other,instance:2};
const masked=Links.event(atStart,{kind:'suppress',source,reviewed:true,revision:atStart.revision,
  by:'zone',until:atStart.clock+6},none);
const skipped=h.start(masked,event(masked,{kind:'start'}),none);
assert.deepEqual(skipped.events,[]);
const resumed=Links.advance(skipped.world,6);
assert.throws(()=>h.start(resumed,event(resumed,{kind:'start'}),none));
assert.deepEqual(Links.advance(resumed,54).effects,[]);
console.log('Tasha’s Caustic Brew · rank 2 Wizard, paid replay, two failures and one save, 10 acid, scrape, wash, suppression and expiry');
