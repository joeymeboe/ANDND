'use strict';
const assert = require('node:assert/strict');
const {review,digest} = require('../campaign/import63r/decisions/index.cjs');
const {inventory,inspect,claim} = require('../campaign/import63r/decisions/scopes.cjs');
const {compile} = require('../campaign/mapmaking/v2/unified/index.cjs');

const source = 'Room a: Landing\nPlayer: The wind blows.\nDoor to b.\nRoom b: Bay\nPlayer: Sunlight.\nDoor to a.';
const plan = {version:1,feet:5,entry:['a',0,0],floors:[{id:'a',layer:10,height:0,rows:['...','.#.','...']}],
  inventory:[{id:'cabinet',kind:'chest',floor:'a',zone:[1,1,1,1],alternatives:[[0,1],[2,1]]}]};
const input = {source,plan};
const pins = {source:digest(source),plan:digest(plan)};
const initial = inventory(input,pins);
assert.equal(initial.before.holds.length,2);
assert.equal(initial.result.holds.length,2);
assert.equal(initial.result.packets.length,1);
const [packet] = initial.result.packets;
assert.equal(packet.checks.length,2);
const west = packet.candidates.find(c=>c.cell[0]===0);
const answer = {key:packet.key,choice:west.id,reviewer:'fixture-author'};
const fixed = inventory(input,pins,{answers:[answer]});
assert.equal(fixed.result.counts.fresh,1);
assert.equal(fixed.result.accepted.length,2);
assert.deepEqual(fixed.after.holds,[]);
assert.deepEqual(fixed.after.plan.inventory[0].zone,[1,0,1,0]);
assert(compile(fixed.after.plan).ok);
assert.equal(plan.inventory[0].alternatives.length,2);
const ledger = JSON.parse(JSON.stringify(fixed.result.ledger));
const repeat = inventory(input,pins,{ledger});
assert.deepEqual(repeat.result.counts,{fresh:0,reused:1,resolved:1,held:0});
assert.deepEqual(repeat.after,fixed.after);
const edit = {...input,source:source.replace('Bay','Quay')};
assert.throws(()=>inventory(edit,pins,{ledger}),/stale text/);
const current = {...pins,source:digest(edit.source)};
assert.equal(inventory(edit,current,{ledger}).result.counts.reused,1);
const mapEdit = structuredClone(input);
mapEdit.plan.floors[0].rows[2]='..#';
assert.throws(()=>inventory(mapEdit,pins,{ledger}),/stale map/);
const currentMap = {...pins,plan:digest(mapEdit.plan)};
assert.equal(inventory(mapEdit,currentMap,{ledger}).result.counts.reused,0);
assert.throws(()=>inventory(mapEdit,currentMap,{answers:[answer]}),/stale answer/);
const damaged = structuredClone(ledger);
damaged[0].choice='wrong';
assert.throws(()=>inventory(input,pins,{ledger:damaged}),/invalid private ledger/);

const claims = text=>text.candidates.filter(c=>c.kind==='area').map(c=>
  claim(text,c.id,c.key,{authority:digest(c.key)}));
const questions = claims(inspect(input,pins).text);
assert.equal(questions.length,2);
const proposed = review({questions});
assert.equal(proposed.counts.held,2);
const answers = proposed.packets.map(p=>({key:p.key,choice:p.candidates[0].id,reviewer:'fixture-author'}));
const reviewed = review({questions,answers});
const reuse = qs=>review({questions:qs,ledger:reviewed.ledger});
assert.equal(reuse(questions).counts.reused,2);
const changed = reuse(claims(inspect(edit,current).text));
assert.equal(changed.counts.reused,1);
assert.equal(changed.holds.length,1);
for (const dependency of ['rules','authority']) {
  const revised = structuredClone(questions);
  revised[0].dependencies[dependency]=digest('changed');
  assert.equal(reuse(revised).counts.reused,1);
  assert.equal(reuse(revised).holds[0].id,questions[0].id);
}

const shared = {...questions[0],cause:'landing',id:'forward',candidates:[{id:'left'},{id:'right'}]};
const reverse = {...shared,id:'reverse',citations:questions[1].citations,checks:['return']};
const mixed = [shared,reverse,{...shared,floor:'b',id:'gate',protected:true},
  {...shared,cause:'contradiction',id:'contradiction',conflict:true}];
const open = review({questions:mixed});
assert.equal(open.packets.length,3);
assert.equal(open.packets[0].citations.length,2);
assert.equal(open.packets[0].checks.length,2);
const choose = index=>({key:open.packets[index].key,choice:'left',reviewer:'fixture-author'});
for(const index of [1,2]) assert.throws(()=>review({questions:mixed,answers:[choose(index)]}),/unavailable/);
const partial = review({questions:mixed,answers:[choose(0)]});
assert.deepEqual(partial.accepted.map(a=>a.id),['forward','reverse']);
assert.deepEqual(partial.holds.map(h=>h.reason),['protected','conflict']);
assert.throws(()=>review({questions:mixed,ledger:partial.ledger,
  answers:[{...choose(0),choice:'right'}]}),/conflicting/);
assert.equal(review({questions:[shared,{...reverse,candidates:[{id:'left'}]}]}).holds[0].reason,'conflict');
const swapped = structuredClone(mixed);
[swapped[0].citations,swapped[1].citations] = [swapped[1].citations,swapped[0].citations];
assert.equal(review({questions:swapped,ledger:partial.ledger}).accepted.length,0);
assert.equal(review({questions:mixed.slice().reverse(),ledger:partial.ledger}).counts.reused,1);
assert.equal(review({questions:[{...shared,citations:[]}]}).holds[0].reason,'missing-evidence');
console.log(JSON.stringify({open,partial,counts:{placement:fixed.result.counts,retry:repeat.result.counts,
  claims:reviewed.counts,edited:changed.counts,connection:partial.counts}}));
