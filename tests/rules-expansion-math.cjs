'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = ['spell-data', 'characters'].map(name =>
  fs.readFileSync(path.join(__dirname, '../game', name + '.js'), 'utf8')).join('\n');
const C = vm.runInNewContext(src + '\nCharacters');
const rules = require('../campaign/rules-expansion/index.cjs').createRules(C);

// Independent 2014 pairings and sheet expectations. No profile or skill lookup in the oracle.
const skills = {
  str: ['Athletics'],
  dex: ['Acrobatics', 'Sleight of Hand', 'Stealth'],
  con: [],
  int: ['Arcana', 'History', 'Investigation', 'Nature', 'Religion'],
  wis: ['Animal Handling', 'Insight', 'Medicine', 'Perception', 'Survival'],
  cha: ['Deception', 'Intimidation', 'Performance', 'Persuasion']
};
const abilities = Object.keys(skills);
const wizard = C.intro('wizard');
const fighter = C.intro('fighter', 'ally');
const perception = {kind:'skill', ability:'wis', skill:'Perception', dc:14};
const stealth = {kind:'skill', ability:'dex', skill:'Stealth', dc:12};

function check(actor, spec, faces, modifier, mode, selected, total) {
  const before = structuredClone([spec, faces]);
  const preview = rules.preview(actor, spec);
  const resolved = rules.resolve(actor, spec, faces);
  for (const result of [preview, resolved]) {
    assert.equal(result.modifier, modifier);
    assert.equal(result.mode, mode);
    assert.equal(result.dice, faces.length);
  }
  assert.equal(resolved.selected, selected);
  assert.equal(resolved.total, total);
  assert.equal(resolved.success, total >= spec.dc);
  assert.deepEqual([spec, faces], before);
}

test('all six checks, six saves and eighteen skills match independent sheets across levels and kits', () => {
  const wizardTraining = ['Insight', 'Investigation', 'Perception', 'Survival'];
  const fighterTraining = ['Athletics', 'Intimidation', 'Perception', 'Survival'];
  const w5 = C.create(C.defaults('wizard'));
  const f5 = C.create(C.defaults('fighter'), 'ally');
  const scholar = cls => C.create({...C.defaults(cls), background:'Scholar',
    scores:C.options(cls).scores[1],
    skills:cls === 'wizard' ? ['Medicine','Religion'] : ['Acrobatics','Animal Handling']});
  const sheets = [
    [wizard,  [-1,2,2,3,2,0], 2, wizardTraining, ['int','wis']],
    [fighter, [3,2,2,-1,1,0], 2, fighterTraining, ['str','con']]
  ];
  for (const [base, mods, trained] of [
    [w5, [-1,2,2,3,2,1], wizardTraining],
    [C.legacy(), [-1,2,2,3,2,1], wizardTraining],
    [scholar('wizard'), [-1,2,3,3,1,0], ['Arcana','History','Medicine','Religion']]
  ]) {
    for (const kit of ['focus','wand','cloak']) {
      const equipped = C.equip(base, kit);
      for (const actor of [equipped, C.levelUp(equipped)])
        sheets.push([actor, mods, 3, trained, ['int','wis'], kit === 'cloak' ? 1 : 0]);
    }
  }
  for (const [base, str, con, trained] of [
    [f5, 4, 2, fighterTraining],
    [scholar('fighter'), 3, 3, ['Arcana','History','Acrobatics','Animal Handling']]
  ]) {
    for (const kit of ['guard','great']) {
      const equipped = C.equip(base, kit);
      for (const [actor, s, c] of [[equipped,str,con],
        [C.levelUp(equipped,'str'),str+1,con], [C.levelUp(equipped,'con'),str,con+1]])
        sheets.push([actor, [s,2,c,-1,1,0], 3, trained, ['str','con']]);
    }
  }
  assert.equal(sheets.length, 32);
  assert.equal(new Set(Object.values(skills).flat()).size, 18);
  for (const [actor, mods, proficiency, trained, saves, cloak = 0] of sheets) {
    const before = structuredClone(actor);
    for (const [index, ability] of abilities.entries()) {
      const mod = mods[index];
      const save = mod + (saves.includes(ability) ? proficiency : 0) + cloak;
      check(actor, {kind:'ability',ability,dc:12}, [10], mod, 'normal', 10, 10 + mod);
      check(actor, {kind:'passive',ability,dc:12}, [], mod, 'normal', null, 10 + mod);
      check(actor, {kind:'save',ability,dc:12}, [10], save, 'normal', 10, 10 + save);
      for (const skill of skills[ability]) {
        const bonus = mod + (trained.includes(skill) ? proficiency : 0);
        const penalty = actor.cls === 'fighter' && skill === 'Stealth';
        const mode = penalty ? 'disadvantage' : 'normal';
        check(actor, {kind:'skill',ability,skill,dc:12}, penalty ? [17,10] : [10],
          bonus, mode, 10, 10 + bonus);
        check(actor, {kind:'passive',ability,skill,dc:12}, [], bonus, mode, null,
          (penalty ? 5 : 10) + bonus);
      }
    }
    assert.deepEqual(structuredClone(actor), before);
  }
});

test('all 441 source pairs reduce to presence or cancellation, including armor and passive shifts', () => {
  // Rows index advantage absent/present, columns index disadvantage absent/present.
  const modes = [['normal','disadvantage'], ['advantage','normal']];
  const rolls = {normal:[[11],11,0], advantage:[[4,18],18,5], disadvantage:[[18,4],4,-5]};
  for (const [actor, base, mod, armor] of [
    [wizard, {kind:'ability',ability:'wis',dc:13}, 2, false],
    [wizard, {kind:'save',ability:'wis',dc:15}, 4, false],
    [wizard, perception, 4, false],
    [wizard, {...perception,kind:'passive'}, 4, false],
    [fighter, stealth, 2, true],
    [fighter, {...stealth,kind:'passive'}, 2, true]
  ]) {
    for (let advantage = 0; advantage <= 20; advantage++) {
      for (let disadvantage = 0; disadvantage <= 20; disadvantage++) {
        const spec = {...base,advantage,disadvantage};
        const mode = modes[Number(advantage > 0)][Number(armor || disadvantage > 0)];
        const [faces, selected, shift] = rolls[mode];
        if (base.kind === 'passive') check(actor, spec, [], mod, mode, null, 10 + mod + shift);
        else check(actor, spec, faces, mod, mode, selected, selected + mod);
      }
    }
  }
});

test('ties pass, one below fails, and natural extremes use the total even on saves', () => {
  const save = {kind:'save', ability:'str', dc:6};
  check(fighter, save, [1], 5, 'normal', 1, 6);
  check(fighter, {...save,dc:7}, [1], 5, 'normal', 1, 6);
  check(wizard, {...save,dc:20}, [20], -1, 'normal', 20, 19);
  check(wizard, {kind:'ability',ability:'str',dc:1}, [1], -1, 'normal', 1, 0);
  check(wizard, {kind:'ability',ability:'str',dc:30}, [20], -1, 'normal', 20, 19);
  check(wizard, {...perception,dc:5}, [1], 4, 'normal', 1, 5);
  check(wizard, {...perception,dc:25}, [20], 4, 'normal', 20, 24);
  for (const faces of [[10,9],[9,10],[10,10]]) {
    check(wizard, {...perception,advantage:1}, faces, 4, 'advantage', 10, 14);
    const low = faces[0] === faces[1] ? 10 : 9;
    check(wizard, {...perception,disadvantage:1}, faces, 4, 'disadvantage', low, 4 + low);
  }
  for (const dc of [14,15]) {
    check(wizard, {...perception,dc}, [10], 4, 'normal', 10, 14);
    check(wizard, {...perception,kind:'passive',dc}, [], 4, 'normal', null, 14);
  }
});

test('unknown rules, extra fields, mismatches and out-of-range inputs fail before rolling', () => {
  const before = structuredClone(wizard);
  function refuse(spec) {
    const snapshot = structuredClone(spec);
    assert.throws(() => rules.preview(wizard, spec));
    assert.throws(() => rules.resolve(wizard, spec, spec?.kind === 'passive' ? [] : [10]));
    assert.deepEqual(spec, snapshot);
  }
  for (const bad of [null, undefined, [], true, 'skill', {}, {kind:'skill',ability:'wis',dc:10},
    {kind:'ability',dc:10}, {ability:'wis',dc:10}, {kind:'save',ability:'wis'},
    {kind:'passive',ability:'wis',skill:'Imaginary',dc:10}]) refuse(bad);
  for (const patch of [{kind:'ability'}, {kind:'save'}, {kind:'contest'}, {kind:'attack'},
    {kind:'constructor'}, {ability:'toString'}, {ability:'Wisdom'}, {skill:'perception'},
    {skill:'__proto__'}, {skill:'constructor'}, {skill:null}, {skill:['Perception']},
    {expertise:true}, {bonus:1}, {modifier:10}, {faces:[20]}, {['__proto__']:true}])
    refuse({...perception,...patch});
  for (const key of ['dc','advantage','disadvantage']) {
    for (const invalid of [-1,1.5,Infinity,NaN,'1',false,null,undefined,[],{}])
      refuse({...perception,[key]:invalid});
    refuse({...perception,[key]:key === 'dc' ? 31 : 21});
  }
  refuse({...perception,dc:0});
  for (const [standard, names] of Object.entries(skills)) {
    for (const skill of names) for (const ability of abilities) {
      if (standard === ability) continue;
      for (const kind of ['skill','passive']) refuse({kind,skill,ability,dc:10});
    }
  }
  assert.deepEqual(structuredClone(wizard), before);
});

test('profiles, malformed actors and altered inventory cannot substitute for validated characters', () => {
  for (const actor of [null, {}, C.profile(wizard), {...wizard,hp:0}, {...wizard,level:2}, {...wizard,hp:99},
    {...wizard,skills:['Insight','Insight']}, {...wizard,scores:{...wizard.scores,wis:20}},
    {...fighter,inventory:[]}, {...fighter,inventory:wizard.inventory}, {...fighter,kit:'great'}]) {
    const before = structuredClone(actor);
    assert.throws(() => rules.preview(actor, perception));
    assert.throws(() => rules.resolve(actor, perception, [10]));
    assert.deepEqual(structuredClone(actor), before);
  }
});

test('resolution rejects surplus, missing, sparse and invalid faces, including an unused second die', () => {
  const high = {...perception,advantage:1};
  for (const [spec, invalid] of [
    [perception, [null, '10', 10, [], [10,11], new Array(1)]],
    [high, [[], [10], [10,11,12], [10,,]]],
    [{...perception,advantage:2,disadvantage:1}, [[10,11]]],
    [{...perception,kind:'passive'}, [[1],[10,11]]]
  ]) {
    for (const faces of invalid) assert.throws(() => rules.resolve(wizard, spec, faces));
  }
  for (const bad of [0,21,-1,1.5,Infinity,NaN,'10',false,null,undefined,{},[10]]) {
    assert.throws(() => rules.resolve(wizard, perception, [bad]));
    assert.throws(() => rules.resolve(wizard, high, [20,bad]));
    assert.throws(() => rules.resolve(wizard, high, [bad,20]));
  }
  assert.throws(() => rules.resolve(wizard, perception));
  assert.throws(() => rules.resolve(fighter, stealth, [10]));
  assert.throws(() => rules.resolve(fighter, {...stealth,advantage:1}, [10,11]));
});
