'use strict';
// Disposable hosts exercise shared grants and replay independently of any campaign data.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const C = vm.runInNewContext(['spell-data','characters'].map(name =>
  fs.readFileSync(path.join(__dirname, '../game', name + '.js'), 'utf8')).join('\n') + '\nCharacters');
const M = require('../campaign/rules-expansion/modifiers.cjs').createModifiers(C);
const hash = text => createHash('sha256').update(text).digest('hex');
const check = {kind:'ability',ability:'wis',dc:14};
function fixture() {
  const personal = id => ({id,actor:'w',check:{...check},effects:{},grants:['light','song']});
  return {
    id:'pool', actors:[C.intro('wizard','w'), C.intro('fighter','f')],
    grants:[
      {id:'light',type:'guidance',actor:'w'}, {id:'other',type:'guidance',actor:'f'},
      {id:'song',type:'inspiration',sides:6,actor:'w'}, {id:'ward',type:'resistance',actor:'w'}
    ],
    decisions:[
      {...personal('blocked'),effects:{blinded:true,sense:'sight'}},
      personal('first'), personal('second'), personal('last'),
      {id:'partner',actor:'f',check:{...check},effects:{},grants:['other']},
      {id:'save',actor:'w',check:{...check,kind:'save'},effects:{},grants:['ward','song']}
    ]
  };
}
const command = (revision,decision,verb,extra={}) =>
  ({request:'op'+revision,revision,actor:decision === 'partner' ? 'f' : 'w',decision,verb,...extra});
const step = (s,state,decision,verb,extra) => s.send(state,command(state.revision,decision,verb,extra));
function rolled(s,state,id,faces=[10]) {
  return step(s,step(s,state,id,'prepare'),id,'roll',{faces});
}
const completed = (s,state,bonus) => step(s,state,state.pending.decision,'confirm',{bonus});

test('partial spending follows each grant across check types, actors and intervening failures', () => {
  const s = M.session(fixture());
  const blocked = rolled(s,s.start(),'blocked',[]);
  assert.throws(() => completed(s,blocked,{guidance:4}));
  const without = completed(s,blocked,{});
  assert.equal(without.entries.at(-1).result.autoFail,true);
  assert.deepEqual(without.spent,[]);

  const first = completed(s,rolled(s,without,'first'),{guidance:2});
  assert.deepEqual(first.spent,['light']);
  const partner = rolled(s,first,'partner');
  assert.throws(() => completed(s,partner,{inspiration:1}));
  const both = completed(s,partner,{guidance:3});
  assert.deepEqual(both.spent,['light','other']);
  const save = rolled(s,both,'save',[1]);
  const before = s.checkpoint(save);
  assert.throws(() => completed(s,save,{resistance:4,inspiration:7}));
  assert.deepEqual(s.checkpoint(save),before);
  const failed = completed(s,save,{inspiration:4});
  assert.equal(failed.entries.at(-1).result.success,false);
  assert.deepEqual(failed.spent,['light','other','song']);

  const checkpoint = s.checkpoint(failed);
  const fresh = M.session(fixture());
  const next = rolled(fresh,fresh.restore(checkpoint.text,checkpoint.head),'second');
  assert.deepEqual(next.pending.effects,{});
  for (const bonus of [{guidance:1},{inspiration:1},{resistance:1}])
    assert.throws(() => completed(fresh,next,bonus));
  const retried = fresh.send(next,first.entries.at(-1).command);
  assert.deepEqual(retried,next);
  const end = completed(fresh,retried,{});
  assert.deepEqual(end.spent,['light','other','song']);
  assert.equal(new Set(end.settled).size,5);
});

test('identical totals from different grants cannot substitute for the trusted receipt', () => {
  const s = M.session(fixture());
  const pending = rolled(s,s.start(),'first');
  const first = completed(s,pending,{inspiration:2});
  const second = completed(s,pending,{guidance:2});
  const a = s.checkpoint(first), b = s.checkpoint(second);
  assert.equal(first.entries.at(-1).result.total,second.entries.at(-1).result.total);
  assert.notEqual(a.head,b.head);
  assert.throws(() => s.restore(b.text,a.head));
  assert.throws(() => s.send(first,second.entries.at(-1).command));
  for (const change of [
    x => x.spent.splice(0,1,'light'),
    x => x.entries.at(-1).result.used.splice(0,1,'guidance'),
    x => x.entries.at(-1).command.bonus = {guidance:2},
    x => x.entries[1].command.faces[0]++,
    x => x.settled.push('second')
  ]) {
    const damaged = structuredClone(first);
    change(damaged);
    const text = JSON.stringify(damaged);
    assert.throws(() => s.restore(text,hash(text)));
    assert.throws(() => s.checkpoint(damaged));
    assert.throws(() => step(s,damaged,'second','prepare'));
  }
  const changed = fixture();
  changed.grants[2].sides = 8;
  assert.throws(() => M.session(changed).restore(a.text,a.head));
  assert.deepEqual(s.checkpoint(first),a);
});

test('mutable packets detach from committed commands and ambiguous JSON cannot be restored', () => {
  const s = M.session(fixture());
  const prepared = step(s,s.start(),'first','prepare');
  const cmd = command(1,'first','roll',{faces:[10]});
  const open = s.send(prepared,cmd);
  cmd.faces[0] = 1;
  const bonus = {guidance:2};
  const final = completed(s,open,bonus);
  bonus.guidance = 3;
  assert.equal(final.entries.at(-1).result.total,14);
  assert.deepEqual(final.entries[1].command.faces,[10]);
  assert.deepEqual(final.entries[2].command.bonus,{guidance:2});
  const cp = s.checkpoint(final);
  const prefix = s.checkpoint(open);
  for (const text of [cp.text.replace('"revision":3','"revision":0,"revision":3'),
    cp.text.replace('"guidance":2','"guidance":2.0'),cp.text+'\n']) {
    assert.notEqual(text,cp.text);
    assert.throws(() => s.restore(text,hash(text)));
  }
  const copy = s.restore(cp.text,cp.head);
  copy.spent.length = 0;
  assert.deepEqual(s.checkpoint(final),cp);
  assert.deepEqual(s.checkpoint(open),prefix);
});

test('nested accessors and hidden scope fields are refused before copying or reading them', () => {
  let reads = 0;
  const getter = {enumerable:true,get(){ reads++; return true; }};
  const source = fixture();
  Object.defineProperty(source.decisions[1].effects,'help',getter);
  assert.throws(() => M.session(source));
  for (const target of [x => x.decisions[1], x => x.grants[0], x => x.decisions[0].check]) {
    const cfg = fixture();
    Object.defineProperty(target(cfg),'extra',{value:1});
    assert.throws(() => M.session(cfg));
  }
  const cfg = fixture();
  const actor = cfg.actors[0];
  const effects = Object.defineProperty({},'help',getter);
  assert.throws(() => M.preview(actor,check,effects));
  const bad = Object.defineProperty([10],0,getter);
  assert.throws(() => M.resolve(actor,check,{},{faces:bad}));
  const s = M.session(cfg);
  const open = rolled(s,s.start(),'first');
  assert.throws(() => completed(s,open,Object.defineProperty({},'guidance',getter)));
  assert.equal(reads,0);
});

test('public roll and joint decisions reject arrays that disagree with their indexed data', () => {
  const [actor,ally] = fixture().actors;
  class NonstandardFaces extends Array {
    *[Symbol.iterator]() { yield 18; }
  }
  const roll = {faces:NonstandardFaces.of(0)};
  const left = {actor,check,roll};
  const right = {actor:ally,check,roll:{faces:[10]}};
  assert.throws(() => M.resolve(actor,check,{},roll));
  assert.throws(() => M.contest(left,right));
  assert.throws(() => M.group([left,right]));
  const s = M.session(fixture());
  const pending = step(s,s.start(),'first','prepare');
  const before = s.checkpoint(pending);
  assert.throws(() => step(s,pending,'first','roll',roll));
  assert.deepEqual(s.checkpoint(pending),before);
});

test('the 512-command boundary reserves a confirmation slot and still admits exact retries', () => {
  const s = M.session(fixture());
  // Build a legal cancellation transcript once. Restore recomputes every transition.
  function cancellations(count) {
    const state = s.start();
    for (let i=0; i<2*count; i++)
      state.entries.push({command:command(i,'first',i%2 ? 'cancel' : 'prepare'),result:null});
    state.revision = state.entries.length;
    const text = JSON.stringify(state);
    return s.restore(text,hash(text));
  }
  const lastStart = completed(s,rolled(s,cancellations(253),'first'),{});
  assert.equal(lastStart.revision,509);
  const full = completed(s,rolled(s,lastStart,'second'),{inspiration:2});
  assert.equal(full.revision,512);
  assert.equal(full.pending,null);
  assert.deepEqual(s.send(full,full.entries.at(-1).command),full);
  const oneLeft = completed(s,rolled(s,cancellations(254),'first'),{});
  assert.equal(oneLeft.revision,511);
  for (const state of [cancellations(255),oneLeft,full])
    assert.throws(() => step(s,state,'last','prepare'));
});
