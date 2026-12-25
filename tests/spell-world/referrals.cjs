// Append-only supplements to the historical world matrices and r3 rollup.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{decisions}=require('../spell-levels.cjs');
const root=path.resolve(__dirname,'../../evidence/production/spells');
const read=file=>fs.readFileSync(path.join(root,file)),load=file=>JSON.parse(read(file));
const sha=file=>createHash('sha256').update(read(file)).digest('hex');
const base=load('5.7/world-r12/matrix.json'),raw=load('1.8/r3/worklist.json');
assert.equal(base.inventory,sha('1.8/r3/worklist.json'));
const old=new Set(base.records.map(r=>r.id));
const extra={
  'unseen-servant':['bounded domestic command','servant.log'],
  'skywrite':['weather, observer and message limits','senses.log'],
  'beast-sense':['source-bound hearing and sight','senses.log'],
  'tongues':['heard speech in both directions','tongues.json'],
  'arcane-eye':['movement and vision only','senses.log'],
  'create-homunculus':['material bundle, damage and loan only','create-homunculus.json'],
  'heroes-feast':['attendance and benefit duration','heroes-feast.json'],
  'true-seeing':['willing observer and obstruction','true-seeing.json']
};
const additions={
  'sending':'5.4/world-r14/dialogue.json','speak-with-dead':'5.4/world-r14/dialogue.json',
  'erupting-earth':'5.5/world-r13/earth.json','circle-of-death':'5.5/world-r13/circle.json',
  'contingency':'6.7/world-r15/activation.json',
  ...Object.fromEntries(['transport-via-plants','word-of-recall','scatter'].map(id=>[id,'5.6/world-r14/'+id+'.json'])),
  ...Object.fromEntries(['leomunds-tiny-hut','create-food-and-water'].map(id=>[id,'5.5/world-r15/'+id+'.json'])),
  ...Object.fromEntries(Object.entries(extra).map(([id,[,name]])=>[id,'5.7/world-r17/'+name]))
};
const seen=new Set(),records=[];
for(const r of raw.spells){
  if(!old.has(r.id)&&!Object.hasOwn(extra,r.id))continue;
  const d=decisions(r.id);
  assert.equal(d.id,r.id);assert(!seen.has(r.id));seen.add(r.id);
  const file=additions[r.id];
  const info=extra[r.id];
  if(info)assert(!old.has(r.id));
  records.push({id:r.id,owner:r.owner,review:info?'supplemental':'original',decisions:d,
    ...(file?{laterPartial:{file,sha256:sha(file),scope:info?.[0]??'see referenced case'}}:{}),qualified:false});
}
assert.equal(old.size,440);assert.equal(records.length,448);
for(const id of Object.keys(additions))assert(seen.has(id));
const totals={};
for(const task of ['6.4','6.7']){
  const previous=load(task+'/world-r12/matrix.json').records;
  const covered=previous.filter(r=>r.evidence||Object.hasOwn(additions,r.id));
  totals[task]={ids:previous.length,partial:covered.length,open:previous.length,qualified:0};
}
const data={edition:base.edition,inventory:base.inventory,prior:sha('5.7/world-r12/matrix.json'),
  source:sha('1.4/r3/referrals.md'),original:440,supplemental:8,totals,records};
const out='5.7/world-r17/referrals.json';
const json=JSON.stringify(data,null,2)+'\n';
if(process.argv[2]==='--write')fs.writeFileSync(path.join(root,out),json,{flag:'wx'});
else assert.equal(read(out).toString(),json);
console.log(sha(out),totals);
