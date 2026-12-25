'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {compile,scan}=require('../campaign/compiler64/index.cjs');
const {verify,pin}=require('../campaign/compiler64/verify.cjs');
const read=file=>fs.readFileSync(require.resolve('../campaign/compiler64/control.'+file),'utf8');
const notes=read('notes'),pack=compile(notes);
assert.equal(JSON.stringify(pack,null,2)+'\n',read('json'));
assert.deepEqual(compile(notes),pack);
assert.deepEqual(scan(notes),{pack,holds:[]});
assert.notEqual(compile(notes+'\n').revision,pack.revision);
assert.throws(()=>verify({...pack,title:'Different'}),/revision/);
const cases=[
  ['Goal 2,1','Goal 4,2',/blocked location for goal/],
  ['Goal 2,1','Goal 4,1',null],
  ['Door hatch 2,1 vault','Door hatch 2,1 nowhere',/destination/],
  ['| key','| missing',/unknown prerequisite/],
  ['| key','| wick',/unreachable/],
  ['1 10 0 1d4','1 10 0 1d3',/invalid foe/],
  ['Take key','Take constructor',/unsafe/],
  ['keeper 0','key 0',/duplicate/],
  ['....#','....',/rectangular/],
  ['Take key','Grant key',/unsupported/],
  ['| wick','| wick @999',/citation/]
];
for(const [before,after,error] of cases){
  const act=()=>compile(notes.replace(before,after),{source:'test'});
  if(error)assert.throws(act,error);else act();
}
const tamper=structuredClone(pack);
tamper.objective.at=[4,2];tamper.revision=pin(tamper);
assert.throws(()=>verify(tamper),/blocked location/);
const source='Floor shore\nRoom A: A chest. Take the chest.\n2. The tide has turned.';
const survey=JSON.stringify({version:1,feet:5,entry:['shore',0,0],floors:[{id:'shore',layer:1,height:0,
  rows:['...'],regions:[{id:'A',rect:[0,0,0,1]}]}],doors:[{id:'gate',a:['shore',0,1],b:['shore',0,2]}]});
const report=scan(source,survey);
assert.equal(report.counts.keys,2);
assert.equal(report.counts.recognized,2);
assert.equal(report.counts.crossings,2);
assert.equal(report.counts.linesNeedingReview,3);
const draft=report.draft.replace('<id>','tide').replace('<title>','Tide')
  .replaceAll('<name>','Dock').replaceAll('<player description>','A quay.').replaceAll('<destination>','Cross')
  .replace('..#','..#\nTake chest 1,0 | Chest @2')+'\nGoal 2,0 | Leave | chest @3';
const bound=compile(draft,{source,survey});
assert.equal(bound.items[0].source,'raw:2');
assert.equal(bound.sources.length,3);
assert.throws(()=>compile(draft.replace('..#','...'),{source,survey}),/grid or entry/);
assert.throws(()=>compile(draft.replace('Door pass-2 1,0','Door pass-2 0,0'),{source,survey}),/missing crossing/);
const {sources,revision,...json}=bound;
for(const row of [...json.areas,...json.links])if(row.source.startsWith('notes:'))row.source='notes:1';
assert.equal(compile(JSON.stringify(json),{source,survey}).objective.id,'goal');
const fork=`Adventure fork | Fork
Start fork
Room fork 0,0 | Fork | Two ways.
.
Door left 0,0 a 0,0 | Left
Door right 0,0 b 0,0 | Right
Room a 0,0 | A | Left.
.
Take token 0,0 | Token
Room b 0,0 | B | Right.
.
Goal 0,0 | Finish | token`;
assert.throws(()=>compile(fork),/unreachable.*goal/);
console.log('compiler64 passed — pinned control, validation, source citations, survey round trip, exclusive routes');
const altText=fs.readFileSync(require.resolve('../campaign/compiler64/alternate.notes'),'utf8');
const alt=compile(altText);
assert.deepEqual(alt,require('../campaign/compiler64/alternate.json'));
const rules=require('../campaign/consequences/core.cjs').compile(alt.rules);
const start=rules.create(),condition=alt.objective.when;
assert(!rules.test(start,condition));
for(const row of [alt.npcs[0],alt.events[0]]){
  const result=rules.apply(start,{id:row.id,effects:row.effects});
  assert(rules.test(result,condition));
}
assert.throws(()=>compile(altText.replace('"fact":"signal"','"fact":"awarded"')),/invalid consequence/);
console.log('compiler64 alternate — both consequence routes and reserved fact refusal passed');
const triage=scan('1. Gallery\nOptions:\n1. Turn\n2. Push\n\n2. Tower\n  7) Fog\nRoom 2: Again\nRoom B: End');
assert.deepEqual(triage.keys.map(k=>k.path),['raw:1','raw:6','raw:9']);
assert.equal(triage.records.length,8);
assert.equal(triage.draft.match(/^Room /gm).length,3);
assert.deepEqual(triage.records.filter(r=>r.review).map(r=>[r.path,r.candidate,r.key]),[
  ['raw:3','r-1','r-1'],['raw:4','r-2','r-1'],['raw:7','r-7','r-2'],['raw:8','r-2','r-2']]);
assert.match(triage.holds.find(h=>h.path==='raw:8').reason,/raw:6/);
