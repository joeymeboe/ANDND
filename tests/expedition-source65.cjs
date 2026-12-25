'use strict';
const assert=require('node:assert/strict');
const {scan,compile,mine,validate}=require('../campaign/compiler64/expedition/intake.cjs');
const data=require('../game/expedition65/data.js');
const snapshot=structuredClone(data);
const summary=validate(data);
for(const change of [
  p=>delete p.components.plans,
  p=>p.encounters.den[0]++,
  p=>p.components.brews.count--,
  p=>p.areas.den.props=p.areas.den.props.filter(o=>o.id!=='patrol'),
  p=>p.author=''
]){
  const copy=structuredClone(data);change(copy);assert.throws(()=>validate(copy));
}
const text='# Room A - Shore\n2 crabs guard the chest.\nRoll d2.\n1) Sand\n2) Coin\nUntranslated rune';
const draft=scan(text);
assert.equal(draft.rows[1].group,1);
assert.deepEqual(draft.rows[1].counts[0].range,[2,2]);
assert(draft.rows[1].hints.includes('guard'));
const sheet={sha256:draft.sha256,template:{
  id:'shore',start:'a',areas:{a:{name:'Shore',grid:['##.##','#...#','#...#','#####'],
    props:[{base:'chest',id:'chest',at:[2,3]}],spawn:[[1,1],[2,1]],positions:[[2,2],[3,2]]}},
  components:{stash:{kind:'cache',line:3,area:'a',base:'chest'}}},
  checks:{handlers:['chest']},bindings:[{from:1,area:'a'},{from:2,area:'a',encounter:'crabs'},
  {from:3,to:5,area:'a',component:'stash',table:2,cache:true}]};
assert.throws(()=>compile(text,sheet),/unresolved raw:6/);
sheet.bindings.push({from:6,exception:'Decorative mark, no action.'});
const original=structuredClone(sheet);
const {pack}=compile(text,sheet);
assert.deepEqual(sheet,original);
assert.deepEqual(pack.encounters.a,[2,2]);assert.equal(pack.components.stash.die,2);
assert.equal(pack.areas.a.line,1);
assert.throws(()=>compile(text+'!',sheet),/source changed/);
const broken=text.replace('2) Coin','1) Coin');
assert.throws(()=>compile(broken,{...sheet,sha256:scan(broken).sha256}),/table/);
if(process.argv[2]){
  const raw=require('node:fs').readFileSync(process.argv[2],'utf8');
  const result=mine(raw,data);
  assert.deepEqual(result.pack,snapshot);
  assert.deepEqual(scan(raw).rows.flatMap(r=>r.dice),[[2,10],[1,10],[3,4],[1,10],[1,12],[1,10]]);
  console.log(result.summary);
}
assert.deepEqual(data,snapshot);
console.log('PASS',summary.requirements,'bindings, five omissions/drift rejected, synthetic alternate and three holds');
