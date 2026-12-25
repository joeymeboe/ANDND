'use strict';
// Package private evidence after grading. No reference input enters the reconciler.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {reverse}=require('../campaign/reconciliation69/index.cjs');
const read=file=>JSON.parse(fs.readFileSync(file));
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const base='private/priority-pipeline/69',input=base+'/measure69/execution';
const issues=[],attempt=read(input+'/pair/attempt.json');
assert.deepEqual(attempt,read(input+'/unseen/attempt.json'));
function issue(id,revision,location,reason,file,check){
  const key=hash([id,revision,location,reason]);
  issues.push({key,stage:'69',revision,location:{id,...location},reason,
    reproduction:{command:['node','tests/reconciliation69-benchmark.cjs','check','execution'],file,check},
    dependencies:[attempt.reader,...Object.values(attempt.core),attempt.adapter,attempt.grader,attempt.lock],
    remedy:['Review measured source and verify under changed evidence'],before:'held',after:'Regrade source centers and crossings, verify graph before promotion',status:'open'});
}
const pair=read(input+'/pair/score.json');
assert(pair.passed);
for(const {id,after} of pair.scores){
  const file=input+'/pair/'+id+'.json',{output:r}=read(file);
  const source=read('private/mapmaking/atlas63/outlines-v2/'+id+'/first/observations.json');
  assert.deepEqual(reverse(r),source.plan);
  const revision=hash([source.sheets[0].source.sha256,r.before,attempt]);
  for(const [i,h] of r.holds.entries()){
    const location={sheet:h.floor,cells:h.cells??[]};
    issue(id,revision,location,h.reason,file,'output.holds['+i+']');
  }
  if(after.falseFloor||after.missed)issue(id,revision,{sheet:source.sheets[0].id},
    'reference disagreement on floor and exclusion centers',input+'/pair/score.json',id+'.after');
}
const file=input+'/unseen/trace/result.json',trace=read(file);
const summary=read(input+'/unseen/score.json');
assert.equal(summary.promotion,false);
for(const [i,reason] of trace.holds.entries())
  issue('unseen',trace.sources[0],{sheet:trace.sheets[0].id},reason,file,'holds['+i+']');
if(summary.missingCritical.length)issue('unseen',trace.sources[0],{sheet:trace.sheets[0].id},
  'critical crossings unavailable',input+'/unseen/score.json','missingCritical');
assert.equal(new Set(issues.map(r=>r.key)).size,issues.length);
const destination=base+'/geometry69/issues.json';
const json=JSON.stringify(issues,null,2)+'\n';
if(fs.existsSync(destination))assert.equal(fs.readFileSync(destination,'utf8'),json);
else fs.writeFileSync(destination,json,{flag:'wx',mode:0o600});
console.log(issues.length,'open observations',destination);
