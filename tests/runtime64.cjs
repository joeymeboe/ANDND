'use strict';
// Public compiled controls only. No desktop account, device, service or save files.
const assert=require('node:assert/strict');
const R=require('../campaign/runtime64/index.cjs');
const {compile}=require('../campaign/compiler64/index.cjs');
const p=require('../campaign/compiler64/control.json');
const json=x=>JSON.parse(JSON.stringify(x));
const find=(v,id)=>v.actions.find(a=>a.id===id);
const go=(g,id)=>g.commit(find(g.view(),id));
function roundTrip(g,pack=p){
  const restored=R.restore(pack,json(g.save()));
  assert.deepEqual(restored.view(),g.view());
  return restored;
}
const g=R.open(p,4),v=g.view();
const key=find(v,'key');
assert(!find(v,'hatch'));
v.party[0].hp=0;
assert.equal(g.view().party[0].hp,12);
assert.throws(()=>g.commit({...key,at:[3,1]}),/Illegal/);
assert.throws(()=>g.commit({...key,hp:500}),/Illegal/);
assert.equal(g.view().clock,0);
assert(go(g,'keeper').log.at(-1).includes(p.npcs[0].text));
assert.throws(()=>g.commit(key),/Stale/);
go(g,'key');
const walked=go(g,'walk:1,1');
assert.deepEqual(walked.at,[1,1]);
assert.equal(walked.clock,3);
const arrival=go(g,'hatch');
assert.deepEqual(arrival.at,[0,1]);
assert(!find(arrival,'walk:4,2')&&!find(arrival,'wick'));
assert.equal(arrival.area.id,'vault');
const start=go(g,'rat');
assert.equal(start.mode,'combat');
assert(!find(start,'back'));
assert.deepEqual(start.inventory,[{id:'key',name:'Brass key'}]);
assert.equal(start.order.length,3);
// Let the opponent act until the control has nontrivial damage to preserve.
let damaged=start;
for(let i=0;i<40&&damaged.party[0].hp===12;i++)damaged=go(g,'end');
assert(damaged.party[0].hp>0&&damaged.party[0].hp<12);
assert(damaged.feedback.some(x=>x.roll.includes('d20')&&x.damage));
const resumed=roundTrip(g);
const stale=find(damaged,'attack');
let next=resumed.commit(stale);
assert.deepEqual(next,g.commit(stale));
assert.throws(()=>resumed.commit(stale),/Stale/);
assert(next.feedback.some(x=>x.roll.includes('d20')));
for(let i=0;next.mode==='combat'&&i<20;i++)next=go(resumed,find(next,'attack')?'attack':'end');
assert.equal(next.mode,'explore');
assert(!find(next,'rat'));
assert.deepEqual(next.at,arrival.at);
assert.deepEqual(next.inventory,start.inventory);
assert.equal(next.party[0].hp,damaged.party[0].hp);
assert(next.clock>arrival.clock);
assert(!next.objective.complete);
const after=roundTrip(resumed);
go(after,'walk:1,1');go(after,'wick');
const claim=find(after.view(),'goal'),won=after.commit(claim);
assert(won.objective.complete);
assert.throws(()=>after.commit(claim),/Stale/);
assert(!find(won,'goal'));
go(after,'back');go(after,'hatch');go(after,'walk:1,1');
const final=roundTrip(after).view();
assert(final.objective.complete&&!find(final,'goal')&&!find(final,'rat')&&!find(final,'wick'));
assert.equal(final.log.filter(l=>l.startsWith('Complete ')).length,1);
const save=after.save();
for(const patch of [{seed:2},{version:9},{pack:''},{head:''},{history:['attack']},{history:save.history.slice(1)},{hp:99}])
  assert.throws(()=>R.restore(p,{...save,...patch}));
assert.throws(()=>R.open({...p,title:'Swapped'}));
console.log('PASS public control, movement, HP',damaged.party[0].hp,'of 12, combat replay, objective once, refusal checks,',save.history.length,'commands');
// Test a changed area, obstacle detour, a custom stat line and terminal defeat.
const other=compile(`Adventure storm | Storm
Start field
Room field 0,0 | Field | The air is cold.
.#.
...
Fight hail 2,0 500 40 40 5d8+20 | Hail | A hail storm.
Goal 2,0 | Survive | hail`);
assert.throws(()=>R.restore(other,save));
const h=R.open(other);
assert.equal(go(h,'walk:2,0').clock,4);
let loss=go(h,'hail');
for(let i=0;i<10&&loss.mode==='combat';i++)loss=go(h,'end');
assert.equal(loss.mode,'defeat');
assert(!loss.actions.length&&!loss.objective.complete);
roundTrip(h,other);
console.log('PASS independent detour, alternate stat line, terminal defeat and replay');
const alternate=require('../campaign/compiler64/alternate.json');
const {pin}=require('../campaign/compiler64/verify.cjs');
const {Characters:{creator2:K}}=require('../campaign/game-runtime.cjs');
const build=K.party(K.defaults('rogue'),K.defaults('barbarian'));
const talk=R.open(alternate,9,build);
const supplied=talk.view().party;
assert.deepEqual(supplied.map(m=>m.hp),[10,14]);
build.name='Changed outside';
talk.save().partyBuild.name='Changed snapshot';
assert.equal(talk.view().party[0].name,supplied[0].name);
for(const id of ['keeper','key','walk:1,1','hatch','walk:1,1','goal'])go(talk,id);
assert(roundTrip(talk,alternate).view().objective.complete);
assert.throws(()=>R.restore(alternate,{...talk.save(),partyBuild:build}));
assert.throws(()=>R.open(p,1,{...build,hp:999}));
const fight=R.open(alternate,9,talk.save().partyBuild);
for(const id of ['key','walk:1,1','hatch','walk:1,1'])go(fight,id);
assert(!find(fight.view(),'goal'));
let status=go(fight,'rat');
assert.deepEqual(Object.keys(status.foe).sort(),['condition','id','name','percent']);
for(let i=0;i<20&&status.mode==='combat';i++)status=go(fight,find(status,'attack')?'attack':'end');
assert(!find(status,'goal'));
go(fight,'wick');
assert(go(roundTrip(fight,alternate),'goal').objective.complete);
// The first conversation schedules a delayed change. A reverse trip cannot
// undo it, and the public view does not contain the event or effect payload.
const delayed=json(alternate);
delayed.rules.events={reply:{once:true,effects:delayed.npcs[0].effects}};
delayed.npcs[0].effects=[{event:'reply',delay:5}];
delayed.revision=pin(delayed);
const wait=R.open(delayed);
for(const id of ['keeper','key','walk:1,1','hatch','walk:1,1'])go(wait,id);
assert(!find(wait.view(),'goal'));
const waited=roundTrip(wait,delayed);
assert(find(go(waited,'walk:2,1'),'goal'));
assert(!JSON.stringify(waited.view()).includes('reply'));
const altered=json(p);
altered.sources[0].sha256='0'.repeat(64);
assert.throws(()=>R.open(altered));
altered.revision=pin(altered);
assert.throws(()=>R.restore(altered,save));
const fakeWalk={...find(v,'walk:1,1'),id:'walk:99,1',at:[99,1]};
assert.throws(()=>R.open(p,4).commit(fakeWalk),/Illegal/);
console.log('PASS custom party replay, dialogue and battle objective routes, timed event, hidden stats, source and bounds checks');
