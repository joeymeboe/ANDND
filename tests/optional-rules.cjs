'use strict';
// Public disposable data only. This tests selection handling, not gameplay.
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const Rules=require('../game/optional-rules.js');

const expected=['carry','fastRun','racialFeat','quickAttune','fiveFootDiagonals',
  'countercharm','tripleMoxie','triplePsi','houseLevels','increasedXp','quickRitual','extendedBuffs','showEnemyHp'];
assert.deepEqual(Rules.catalog.map(x=>x.key),expected);
assert(Rules.catalog.every(x=>x.enabled===false&&x.label&&x.description));
assert.deepEqual(Rules.catalog[0].choices.map(x=>x.value),['standard','increased','unlimited']);
assert.deepEqual(Rules.defaults(),{v:1,values:{}});
assert.notStrictEqual(Rules.defaults().values,Rules.defaults().values);

// Every combination is independent and normalizes to one order.
for(const carry of ['standard','increased','unlimited']){
  for(let mask=0;mask<2**(expected.length-1);mask++){
    const vals={carry};
    for(let i=1;i<expected.length;i++)vals[expected[i]]=Boolean(mask&(1<<(i-1)));
    const input={v:1,values:vals};
    const before=JSON.stringify(input);
    const normalized=Rules.normalize(input);
    assert.equal(JSON.stringify(input),before);
    assert.notStrictEqual(normalized,input);
    assert.notStrictEqual(normalized.values,input.values);
    assert.deepEqual(Rules.normalize(normalized),normalized);
    const inverted=Object.fromEntries(Object.entries(vals).reverse());
    assert(Rules.equal(input,{v:1,values:inverted}));
    const active=Object.keys(normalized.values);
    assert.deepEqual(active,expected.filter(k=>k==='carry'?carry!=='standard':vals[k]));
  }
}
const original={v:1,values:{quickRitual:true}};
const copy=Rules.normalize(original);
copy.values.quickRitual=false;
assert.equal(original.values.quickRitual,true);
assert(!Rules.equal(original,Rules.defaults()));
assert.deepEqual(Rules.normalize({v:1,values:{carry:'standard',fastRun:false}}),Rules.defaults());

const polluted=JSON.parse('{"v":1,"values":{"__proto__":true}}');
const getter={};Object.defineProperty(getter,'fastRun',{enumerable:true,get(){throw Error('must not call')}});
const symbol={};symbol[Symbol('hidden')]=true;
const bad=[
  null,[],{}, {v:2,values:{}}, {v:1}, {v:1,values:null},
  {v:1,values:[]}, {v:1,values:{fastRun:1}}, {v:1,values:{fastRun:'true'}},
  {v:1,values:{carry:'heavy'}}, {v:1,values:{mystery:true}},
  {v:1,values:{constructor:true}}, {v:1,values:getter}, {v:1,values:symbol}, polluted,
  {v:1,values:{},unexpected:true}
];
for(const value of bad)assert.throws(()=>Rules.normalize(value),TypeError);
assert.throws(()=>Rules.equal(Rules.defaults(),{v:2,values:{}}),TypeError);

// The same dependency-free script is available to the browser build.
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../game/optional-rules.js'),'utf8')+
  '\nthis.browserResult=OptionalRules.normalize({v:1,values:{quickRitual:true}});',context);
assert.equal(JSON.stringify(context.browserResult),'{"v":1,"values":{"quickRitual":true}}');
console.log('PASS',expected.length,'preferences,',3*2**(expected.length-1),'combinations, strict invalid inputs, canonical order, isolated defaults and browser export');
