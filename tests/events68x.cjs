'use strict';
const assert=require('node:assert/strict');
const {recognize}=require('../campaign/interpretation68/rules.cjs');
const {apply}=require('../campaign/interpretation68/events.cjs');
const read=body=>apply(recognize('Room A: Dock\n'+body));
const events=d=>d.facts.filter(f=>f.kind==='event');
for(const [cue,negative] of [['If you',false],['Unless you',true],['If you do not',true]]){
  const d=read(cue+' touch the lever,\nthe door opens.');
  const [e]=events(d);
  const fact=id=>d.facts.find(f=>f.id===id);
  assert.equal(e.actor,'you');
  assert.equal(e.negative,negative);
  assert(!e.effectNegative);
  assert.equal(fact(e.trigger).verb,'touch');
  assert.equal(fact(e.target).name,'lever');
  assert.equal(fact(e.effect).text,'the door opens.');
  assert.equal(e.refs.length,2);
  assert(!e.candidate);
}
console.log('2.1 wrapped triggers, actor, target and polarity');
const intro='You search the deck with a DC 12 Wisdom check.';
const win='On a success, you find four rounds of ammunition.';
const miss='On failure, nothing happens.';
const event=[intro,win,miss].join(' ');
const disputed=read(intro+' '+win+' '+win+' On success, you find a gem. '+miss);
const [start,one,two,other,loss]=events(disputed);
assert.equal(one.outcome,'success');
assert.equal(loss.outcome,'failure');
for(const e of [one,two,other,loss]){
  assert.equal(e.prerequisite,start.id);
  assert.deepEqual(e.checks,start.checks);
}
const group=e=>disputed.issues.find(i=>i.clause===e.clause).group;
assert.equal(group(one),group(two));
assert.notEqual(group(one),group(other));
assert(!disputed.candidates.some(c=>c.kind==='action'));
for(const body of [intro+'\nRoom B: Hull\n'+win,intro+' '+intro+' '+win,
  intro+' On success, you find a gem or a ring.',intro+' On success, it opens.',
  intro+' On success, the door in room B opens.']){
  const d=read(body);
  assert(!events(d).at(-1).prerequisite,body);
  assert(d.issues.length&&!d.candidates.some(c=>c.kind==='action'));
}
console.log('2.2 explicit outcomes, shared question, isolated checks and disputed references');
const separate=read(intro+" "+win+"\n"+intro.replace("12","18")+" "+win);
assert.equal(new Set(separate.issues.map(i=>i.group)).size,4);
const table=recognize("Room A: Dock\n"+event);
table.spans.at(-1).schema="fixture";
assert(!apply(table).candidates.some(c=>c.kind==="action"));
const {interpret}=require('../campaign/interpretation68/index.cjs');
const {create}=require('../game/pack-adventure66.js');
const sheet={id:'dock',title:'The dock',start:'a',rooms:{a:{grid:['....','....'],spawn:[0,0]}},points:{3:[1,0],4:[2,0],5:[2,0]}};
function load(body){
  const input='Room A: Dock\nRead aloud: Waves rise.\n'+body+'\nGoal: Go home.';
  const pending=interpret(input,{sheet});
  assert(!pending.loadable);
  return interpret(input,{sheet,review:{revision:pending.revision,approve:true}});
}
for(const dc of [1,40]){
  const r=load(event.replace('12',dc).replace('four rounds','four\nrounds'));
  assert(r.loadable,JSON.stringify(r.questions));
  const action=r.candidates.find(c=>c.kind==='action');
  assert.equal(action.refs.length,2);
  const g=create(r.pack),before=g.start({seed:57});
  assert.doesNotMatch(JSON.stringify(g.view(before)),/ammunition|on success|four rounds|nothing happens/i);
  const after=g.act(before,action.action);
  const ammo=s=>s.actors.find(a=>a.id===s.active).ammo;
  assert.equal(ammo(after)-ammo(before),dc===1?4:0);
  const saved=g.restore(g.save(after));
  assert.deepEqual(saved,after);
  assert.throws(()=>g.act(saved,action.action));
}
for(const bad of ['GM: '+event,'Secret:\n'+event,event.replace('four','several'),
  event.replace('find','lose'),event.replace(miss,''),event.replace('nothing happens','you gain 1 ammo'),
  event.replace('Wisdom','Wisdom (Perception)'),event.replace('ammunition','ammunition or a key')]){
  const r=load(bad);
  assert(!r.loadable&&r.questions.some(q=>q.refs.length)&&!r.candidates.some(c=>c.kind==='action'),bad);
}
console.log('2.3 guarded reader, both branches, restore, repeat refusal and unsupported controls');
