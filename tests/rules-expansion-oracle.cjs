'use strict';
// Synthetic sheets and fixed expectations. Only the fixture setup uses the game factory.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const src = ['spell-data', 'characters'].map(name =>
  fs.readFileSync(path.join(__dirname, '../game', name + '.js'), 'utf8')).join('\n');
const C = vm.runInNewContext(src + '\nCharacters');
const M = require('../campaign/rules-expansion/modifiers.cjs').createModifiers(C);
const w1 = C.intro('wizard', 'first');
const w = C.create(C.defaults('wizard'), 'wiz');
const f = C.create(C.defaults('fighter'), 'guard');
const f6 = C.levelUp(C.equip(f, 'great'), 'str');
const cloak = C.equip(w, 'cloak');
const check = (ability, dc=14) => ({kind:'ability', ability, dc});
const save = (ability, dc=14) => ({kind:'save', ability, dc});
const skill = (ability, skill, dc=14) => ({kind:'skill', ability, skill, dc});
const passive = spec => ({...spec, kind:'passive'});
const perception = skill('wis','Perception');
const stealth = skill('dex','Stealth');
const dexSave = save('dex');
const wisSave = save('wis');
const roll = (...faces) => ({faces});

// Keep the expected selected die and final total independent of the resolver.
function expect(actor, spec, effects, packet, mod, mode, selected, total) {
  const before = structuredClone([actor, spec, effects, packet]);
  const plan = M.preview(actor, spec, effects);
  const outcome = M.resolve(actor, spec, effects, packet);
  for (const item of [plan, outcome]) {
    assert.equal(item.autoFail, false);
    assert.equal(item.dice, packet.faces.length);
    assert.equal(item.modifier, mod);
    assert.equal(item.mode, mode);
  }
  assert.equal(outcome.selected, selected);
  assert.equal(outcome.total, total);
  assert.equal(outcome.success, total >= spec.dc);
  assert.deepEqual(structuredClone([actor, spec, effects, packet]), before);
}

test('skill variants use the chosen ability, double training once, and round half proficiency down', () => {
  // Each row checks both a 10 on the d20 and a passive base of ten.
  for (const [actor, spec, effects, bonus] of [
    [w1, perception, {expertise:true}, 6],
    [w, perception, {expertise:true}, 8],
    [w, perception, {jack:true}, 5],
    [w1, check('str'), {jack:true}, 0],
    [w, check('str'), {jack:true}, 0],
    [w, skill('int','Arcana'), {jack:true}, 4],
    [w, skill('con','Investigation'), {alternate:true}, 5],
    [w, skill('str','Investigation'), {alternate:true,expertise:true}, 5],
    [f, skill('str','Intimidation'), {alternate:true}, 7],
    [f6, skill('str','Intimidation'), {alternate:true,expertise:true}, 11],
    [f6, skill('wis','Athletics'), {alternate:true,jack:true}, 4],
    [f6, skill('str','Deception'), {alternate:true,jack:true}, 6],
    [f, skill('int','Stealth'), {alternate:true}, -1]
  ]) {
    expect(actor, spec, effects, roll(10), bonus, 'normal', 10, 10 + bonus);
    expect(actor, passive(spec), effects, roll(), bonus, 'normal', null, 10 + bonus);
  }
  expect(cloak, wisSave, {}, roll(8), 6, 'normal', 8, 14);
  expect(cloak, perception, {}, roll(8), 5, 'normal', 8, 13);
});

test('situational sources apply by roll type and do not turn cancellation into a count comparison', () => {
  for (const exhaustion of [1,2,3,4,5]) {
    expect(w, perception, {exhaustion}, roll(17,8), 5, 'disadvantage', 8, 13);
    expect(w, passive(perception), {exhaustion}, roll(), 5, 'disadvantage', null, 10);
    if (exhaustion < 3) expect(w, wisSave, {exhaustion}, roll(9), 5, 'normal', 9, 14);
    else expect(w, wisSave, {exhaustion}, roll(9,16), 5, 'disadvantage', 9, 14);
  }
  for (const effects of [{poisoned:true}, {frightened:true}]) {
    expect(w, perception, effects, roll(10,8), 5, 'disadvantage', 8, 13);
    expect(w, wisSave, effects, roll(10), 5, 'normal', 10, 15);
  }
  expect(w, perception, {help:true}, roll(9,3), 5, 'advantage', 9, 14);
  expect(w, dexSave, {dodge:true}, roll(11,12), 2, 'advantage', 12, 14);
  expect(w, dexSave, {restrained:true}, roll(11,12), 2, 'disadvantage', 11, 13);
  for (const effects of [{dodge:true}, {restrained:true}]) {
    expect(w, wisSave, effects, roll(9), 5, 'normal', 9, 14);
    expect(w, check('dex'), effects, roll(12), 2, 'normal', 12, 14);
  }
  expect(w, {...dexSave,advantage:1}, {restrained:true,exhaustion:3}, roll(12), 2, 'normal', 12, 14);
  expect(f, stealth, {help:true,poisoned:true,frightened:true}, roll(12), 2, 'normal', 12, 14);
  expect(f6, passive(stealth), {poisoned:true}, roll(), 2, 'disadvantage', null, 7);
  expect(w, passive({...perception,advantage:20}), {frightened:true}, roll(), 5, 'normal', null, 15);
});

test('required senses and specific physical saves can fail without consuming any die', () => {
  function auto(spec, effects) {
    const plan = M.preview(w, spec, effects);
    const result = M.resolve(w, spec, effects, roll());
    for (const p of [plan,result]) {
      assert.equal(p.autoFail, true);
      assert.equal(p.dice, 0);
    }
    assert.equal(result.selected, null);
    assert.equal(result.total, null);
    assert.equal(result.success, false);
    assert.throws(() => M.resolve(w, spec, effects, roll(20)));
    assert.throws(() => M.resolve(w, spec, effects, {faces:[],inspiration:6}));
  }
  for (const effects of [{paralyzed:true},{stunned:true}]) {
    for (const ability of ['str','dex']) auto({...save(ability,1),advantage:1}, effects);
    for (const ability of ['con','int','wis','cha'])
      assert.equal(M.preview(w, save(ability), effects).autoFail, false);
  }
  for (const effects of [{blinded:true,sense:'sight'}, {deafened:true,sense:'hearing'}]) {
    auto(perception, effects);
    auto(passive(perception), effects);
  }
  expect(w, perception, {blinded:true,sense:'hearing'}, roll(9), 5, 'normal', 9, 14);
  expect(w, perception, {deafened:true,sense:'sight'}, roll(9), 5, 'normal', 9, 14);
});

test('Dodge must remain available, and automatic failure leaves every offered die unused', () => {
  for (const blocked of [{restrained:true},{paralyzed:true},{stunned:true},{exhaustion:5}])
    assert.throws(() => M.preview(w, dexSave, {dodge:true,...blocked}));
  expect(w, dexSave, {dodge:true,exhaustion:4}, roll(12), 2, 'normal', 12, 14);
  for (const [spec,effects] of [
    [dexSave,{stunned:true,bane:true,bless:true,resistance:true,inspiration:6,lucky:true}],
    [perception,{blinded:true,sense:'sight',guidance:true,inspiration:6,lucky:true}]
  ]) {
    const outcome = M.resolve(w, spec, effects, roll());
    assert.deepEqual(outcome.used, []);
    assert.equal(outcome.autoFail, true);
    assert.equal(outcome.success, false);
    for (const key of ['guidance','bless','resistance','bane','inspiration'])
      assert.throws(() => M.resolve(w, spec, effects, {faces:[],[key]:1}));
  }
});

test('d4 choices, mandatory subtraction and independent Bardic Inspiration die sizes', () => {
  const effects = {resistance:true,bless:true,bane:true};
  expect(w, perception, {guidance:true}, roll(8), 5, 'normal', 8, 13);
  expect(w, perception, {guidance:true}, {faces:[8],guidance:1}, 5, 'normal', 8, 14);
  expect(w, wisSave, effects, {faces:[11],bane:3}, 5, 'normal', 11, 13);
  expect(w, wisSave, effects, {faces:[11],bane:3,bless:1}, 5, 'normal', 11, 14);
  expect(w, wisSave, effects, {faces:[11],bane:3,resistance:4}, 5, 'normal', 11, 17);
  expect(cloak, wisSave, effects, {faces:[6],bane:4,bless:2,resistance:4}, 6, 'normal', 6, 14);
  expect(w, save('str',1), {bane:true}, {faces:[1],bane:4}, -1, 'normal', 1, -4);
  for (const inspiration of [6,8,10,12]) {
    const bonus = {inspiration};
    expect(w, check('str'), bonus, roll(14), -1, 'normal', 14, 13);
    expect(w, check('str'), bonus, {faces:[14],inspiration:1}, -1, 'normal', 14, 14);
    expect(w, wisSave, bonus, {faces:[4],inspiration}, 5, 'normal', 4, 9 + inspiration);
    assert.throws(() => M.resolve(w, wisSave, bonus, {faces:[4],inspiration:inspiration+1}));
  }
  expect(w, perception, {guidance:true,inspiration:8,poisoned:true},
    {faces:[1,16],guidance:3,inspiration:5}, 5, 'disadvantage', 1, 14);
});

test('a single chosen natural one is replaced before selecting from the d20 pair', () => {
  for (const [faces,index,face,mode,selected] of [
    [[1],0,1,'normal',1], [[1],0,17,'normal',17],
    [[1,11],0,4,'advantage',11], [[19,1],1,20,'advantage',20],
    [[1,11],0,17,'disadvantage',11], [[19,1],1,8,'disadvantage',8],
    [[1,1],0,20,'disadvantage',1], [[1,1],1,20,'advantage',20]
  ]) {
    const spec = mode === 'normal' ? wisSave : {...wisSave,[mode]:1};
    expect(w, spec, {lucky:true}, {faces,reroll:{index,face}}, 5, mode, selected, selected + 5);
  }
  expect(w, perception, {lucky:true}, roll(1), 5, 'normal', 1, 6);
  const spec = {...perception,advantage:1};
  for (const reroll of [{index:1,face:11}, {index:2,face:11}, {index:0,face:21},
    {index:0,face:0}, {index:0,face:3.5}, {index:'0',face:11}, {index:0,face:4,extra:3},
    [{index:0,face:8},{index:1,face:7}]])
    assert.throws(() => M.resolve(w, spec, {lucky:true}, {faces:[1,8],reroll}));
  assert.throws(() => M.resolve(w, perception, {lucky:true}, {faces:[1],reroll:{index:1,face:9}}));
  assert.throws(() => M.resolve(w, perception, {}, {faces:[1],reroll:{index:0,face:9}}));
});

test('invalid offers and unmatched bonus dice fail before an outcome is returned', () => {
  function refuse(spec, effects) {
    assert.throws(() => M.preview(w, spec, effects));
    assert.throws(() => M.resolve(w, spec, effects, roll(10)));
  }
  for (const effects of [{expertise:true}, {jack:true}, {help:true}, {guidance:true}, {alternate:true}])
    refuse(wisSave, effects);
  for (const effects of [{resistance:true}, {bless:true}, {bane:true}]) refuse(perception, effects);
  for (const effects of [{guidance:true}, {lucky:true}, {inspiration:6}]) refuse(passive(perception), effects);
  for (const effects of [{unknown:true}, {poisoned:1}, {exhaustion:0}, {exhaustion:6},
    {exhaustion:1.5}, {inspiration:4}, {inspiration:7}, {inspiration:'6'}, {sense:'touch'}])
    refuse(perception, effects);
  refuse(skill('con','Perception'), {});
  refuse(skill('con','Imaginary'), {alternate:true});
  refuse(skill('int','Arcana'), {expertise:true});
  refuse(check('wis'), {expertise:true});
  assert.throws(() => M.resolve(w, dexSave, {bane:true}, roll(10)));
  for (const [key,spec] of [['guidance',perception],['resistance',dexSave],['bless',dexSave],
    ['bane',dexSave],['inspiration',perception]]) {
    assert.throws(() => M.resolve(w, spec, {}, {faces:[10],[key]:1}));
    const effects = {[key]:key === 'inspiration' ? 6 : true};
    for (const bad of [0,-1,1.5,'1',true,null,NaN,Infinity,[1],key === 'inspiration' ? 7 : 5])
      assert.throws(() => M.resolve(w, spec, effects, {faces:[10],[key]:bad}));
  }
});

const entry = (actor,check,roll,effects={}) => ({actor,check,effects,roll});
test('contests compare final totals directly and retain a tie across unlike checks and DCs', () => {
  const left = entry(f, skill('str','Athletics',30), roll(7)); // 14
  const right = entry(w, skill('dex','Acrobatics',1), roll(12)); // 14
  const tied = M.contest(left, right);
  assert.equal(tied.winner, 'tie');
  assert.deepEqual(tied.results.map(r => r.total), [14,14]);
  assert.ok(tied.results.every(r => !Object.hasOwn(r,'dc') && !Object.hasOwn(r,'success')));
  assert.equal(M.contest({...left,roll:roll(8)}, right).winner, 'left');
  assert.equal(M.contest(left, {...right,roll:roll(13)}).winner, 'right');
  const helped = entry(w, check('dex'), {faces:[3,11],guidance:2}, {help:true,guidance:true});
  assert.equal(M.contest(left, helped).winner, 'right');
  assert.equal(M.contest(helped, left).winner, 'left');
  assert.throws(() => M.contest(left, left));
  assert.throws(() => M.contest(left, entry(w, wisSave, roll(9))));
  assert.throws(() => M.contest(entry(f, passive(perception), roll()), right));
  assert.throws(() => M.contest(left, entry(w, perception, roll(), {sense:'sight',blinded:true})));
});

test('group checks require at least half, distinct actors and the same active task', () => {
  const group = Array.from({length:8}, (_,i) => C.intro('wizard', 'member' + i));
  for (const [size, needed] of [[2,1],[3,2],[4,2],[5,3],[6,3],[7,4],[8,4]]) {
    for (let passes = 0; passes <= size; passes++) {
      const entries = group.slice(0,size).map((actor,i) =>
        entry(actor, perception, roll(i < passes ? 10 : 9)));
      const before = structuredClone(entries);
      const outcome = M.group(entries);
      assert.equal(outcome.passed, passes);
      assert.equal(outcome.success, passes >= needed);
      assert.deepEqual(structuredClone(entries), before);
      assert.equal(M.group(entries.reverse()).success, passes >= needed);
    }
  }
  const one = entry(w, perception, roll(9));
  const two = entry(f, perception, roll(17,9), {poisoned:true});
  const three = entry(w1, perception, roll(2,10), {help:true});
  assert.equal(M.group([one,two,three]).success, true);
  assert.equal(M.group([{...one,roll:roll(8)},two,three]).success, false);
  assert.equal(M.group([entry(w, check('wis'), roll(12)),entry(f, check('wis'), roll(10))]).success, true);
  for (const pair of [[], [one], [one,structuredClone(one)],
    [one,entry(f, {...perception,dc:13}, roll(10))], [one,entry(f, check('wis'), roll(10))],
    [one,entry(f, skill('wis','Insight'), roll(10))],
    [entry(w, check('wis'), roll(10)),entry(f, check('str'), roll(10))],
    [entry(w, wisSave, roll(9)),entry(f, wisSave, roll(9))],
    [entry(w, passive(perception), roll()),entry(f, passive(perception), roll())]])
    assert.throws(() => M.group(pair));
});
