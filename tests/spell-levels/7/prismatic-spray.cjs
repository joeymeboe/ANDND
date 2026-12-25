'use strict';
// One earned Wizard cast, one recorded roll stream, two continuing rays.
const assert=require('node:assert/strict');
const {setup}=require('../../spell-world/bursts-paid.cjs');
const {turn,follow,p,cold,none}=require('../3/wall-of-sand.cjs');
const h=require('../../../campaign/spell-levels/7/prismatic-spray.cjs');
const Conditions=require('../../../campaign/spell-engine/conditions.cjs');
const {current}=require('../../../campaign/spell-focus.cjs');
const {s,q,a,other,engine,journal}=setup(h,'hero',7);
assert.equal(s.casters.hero.cls,'wizard');
s.places.hall.plane='remote';
for(const u of Object.values(s.units))u.saves.wis=0;
for(const [k,x] of [['pair',6],['edge',12],['beyond',13]])
  s.units[k]={...cold(s.units[other]),position:p(x,0)};
s.effects.push({spell:'guidance',instance:1,caster:other,target:other,rank:0,concentration:true,start:100,until:160});
const before=cold(s),quote=engine.quote(s,q);
assert.doesNotMatch(JSON.stringify(quote),/watcher|pair|edge|direction|indigo|violet/);
a.direction={q:-1,r:0};
assert.throws(()=>engine.commit(s,q,quote,null,none));
a.direction={q:1,r:0};
const tape=[[8,6],[20,1],[8,7],[20,2],[8,8],[8,8],[8,1],[8,2],[20,3],[8,1],[20,20],
  ...Array(10).fill([6,3]),...Array(10).fill([6,4])];
const reader=journal(),rec=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},(d,i)=>{
  assert.equal(d,tape[i][0]);return tape[i][1];
});
const out=reader.restore(cold(rec));
assert.deepEqual(out,rec.state);
assert.deepEqual(before,s);
assert.equal(out.turn.actions,0);
assert.equal(out.casters.hero.pools['slot-7'].remaining,s.casters.hero.pools['slot-7'].remaining-1);
assert.deepEqual(out.last.rolls,tape.map(([sides,value])=>({sides,value})));
assert.deepEqual(out.last.local.report.events.map(e=>[e.id,e.rays,e.save.passes]),
  [[other,[6],false],['watcher',[7],false],['pair',[1,2],false],['edge',[1],true]]);
assert.equal(out.units.pair.hp,30);
assert.equal(out.units.edge.hp,85);
assert.equal(out.units.beyond.hp,100);
assert(!Conditions.traits(out,other).canMove);
assert(Conditions.traits(out,'watcher').blinded);
const roll=value=>d=>{assert.equal(d,20);return value};
const indigo=n=>follow(n,other,{kind:'end-turn',caster:'hero'});
const end=(n,value)=>{const t=turn(n,other);return h.endTurn(t,indigo(t),roll(value))};
const first=end(out,1);
assert.equal(first.failures,1);
assert.throws(()=>h.endTurn(first.world,indigo(first.world),none));
const next=turn(first.world,'hero');
const start=(n,place)=>follow(n,'hero',{kind:'start',firstAfterCast:true,contactFree:true,
  destinations:{watcher:{reviewed:true,place,position:p(2,0)}}});
assert.throws(()=>h.start(next,start(next,'room'),none));
const violet=h.start(next,start(next,'hall'),roll(1));
assert(violet.events[0].moved);
assert.equal(violet.world.units.watcher.place,'hall');
assert(!Conditions.traits(violet.world,'watcher').blinded);
assert.throws(()=>h.start(violet.world,start(violet.world,'hall'),none));
const good=end(violet.world,20),second=end(good.world,2),third=end(second.world,3);
assert.deepEqual([third.successes,third.failures],[1,3]);
assert.deepEqual(Conditions.list(third.world,other).map(c=>c.kind),['petrified']);
assert(!Conditions.traits(third.world,other).canAct);
assert.equal(current(third.world,other),null);
console.log('Prismatic Spray · Wizard replay, 8 rerolled, fire and acid 70, edge 15, violet transfer, indigo 1/3 petrification');
