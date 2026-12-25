'use strict';
const assert=require('node:assert/strict');
const {interpret}=require('../campaign/interpretation68/index.cjs');
const {create}=require('../game/pack-adventure66.js');
const sheet={id:'jetty',title:'The lost jetty',start:'a',rooms:{a:{grid:['....','....'],spawn:[0,0]}},points:{3:[1,0],4:[2,0],5:[2,0]}};
const rule='If the active character succeeds on a DC 1 Wisdom check while searching the deck, they find four rounds of ammunition.';
const story=body=>'Room A: Jetty\nRead aloud: The wet planks sway.\n'+body+'\nGoal: Reach the shore.';
function load(body){
  const input=story(body);
  const proposed=interpret(input,{sheet});
  return interpret(input,{sheet,review:{revision:proposed.revision,approve:true}});
}
const r=load(rule);
assert(r.loadable,JSON.stringify(r.questions));
const g=create(r.pack),s=g.start({seed:57}),before=g.view(s);
assert.doesNotMatch(JSON.stringify(before),/four rounds|find four|hidden cache|treasure|they find/);
const id=r.pack.gameplay.actions[0].id;
assert(before.actions.some(a=>a.id===id));
const actor=x=>x.actors.find(a=>a.id===x.active);
const success=g.act(s,id);
assert.equal(actor(success).ammo,actor(s).ammo+4);
const restored=g.restore(g.save(success));
assert.deepEqual(restored,success);
assert(!g.view(restored).actions.some(a=>a.id===id));
assert.throws(()=>g.act(restored,id));
const failed=load(rule.replace('DC 1','DC 40'));
const game=create(failed.pack),initial=game.start(),miss=game.act(initial,failed.pack.gameplay.actions[0].id);
assert.equal(actor(miss).ammo,actor(initial).ammo);
assert.deepEqual(game.restore(game.save(miss)),miss);
for(const bad of [rule.replace('four','several'),rule.replace('four','zero'),rule.replace('four','101'),
  rule.replace('find','do not find'),rule.replace('find','find either'),rule.replace('ammunition','ammunition or a gem'),
  rule.replace('Wisdom','Wisdom (Perception)'),rule.replace('find','lose'),rule+' It also sets off a trap.',
  'A key opens the western gate.','Never take the copper key.','Three or four rats attack.']){
  const held=load(bad);assert(!held.loadable&&held.questions.some(q=>q.refs.length),bad);
}
const next=load('Searching the deck with a successful DC 12 Intelligence check yields 6 ammo.');
assert(next.loadable,JSON.stringify(next.questions));
const partial=load(rule+' A brass key lies under a stool. It opens either gate.');
assert(!partial.loadable&&partial.candidates.some(c=>c.kind==='action'));
assert(partial.facts.some(f=>f.kind==='entity'&&f.name==='key'));
assert(partial.questions.every(q=>q.refs.length));
assert(r.facts.some(f=>f.status==='validated'));
assert(r.placement.labels.some(c=>c.kind==='area'));
console.log('68r verified reader, conditional success and failure, restore, unsupported outcomes and partial evidence');
for(const note of ['GM: Take black key.','Secret: Take gold key.','Take hidden key.','Take a key.']){
  const held=load(note);
  assert(!held.pack&&!held.candidates.some(c=>c.kind==='action'),note);
}
const equivalent=['Room A: Gate\nTake brass key.','Room A: Gate. Take brass key.','Room A: Gate\nTake brass\nkey.'];
for(const input of equivalent){
  const result=interpret(input);
  const c=result.candidates.find(c=>c.kind==='action');
  assert.equal(c.action,'brass-key');
  assert.equal(c.area,'a');
  assert.equal(c.refs.length,input.endsWith('\nkey.')?2:1);
}
const wrapped=load(rule.replace('they find four','they find\nfour'));
assert(wrapped.pack&&wrapped.candidates.find(c=>c.kind==='action').refs.length===2);
console.log('68r private directives and equivalent action layouts');
