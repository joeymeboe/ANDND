'use strict';
// One payment per previously quoted ID/rank, one book ritual counterexample.
// Use --resume for explicitly retained results from the same fixture run.
const assert=require('node:assert/strict');
const {execute,ids}=require('../../campaign/engine-batch/overnight-debit.cjs');
const prior=require('../../evidence/production/spells/overnight/quotes/report.json');
const cases=prior.rows.flatMap(r=>r.quoted.map(rank=>({id:r.id,rank,mode:rank?'slot':'cantrip'})));
assert.equal(cases.length,prior.quotedRanks);
assert.equal(new Set(cases.map(r=>r.id)).size,ids.length);
cases.push({id:'detect-magic',rank:1,mode:'ritual'});
const key=r=>r.id+'/'+r.rank+'/'+r.mode;
const byKey=new Map(cases.map(r=>[key(r),r]));
assert.equal(byKey.size,cases.length);
function report(rows){
  const seen=new Set(),summary={ids:0,checked:0,castPairs:0,slotDebits:0,cantrips:0,rituals:0,
    components:0,elapsed:0,withdrawn:0,coldRetries:0,receipts:0,draws:0};
  const holds=[];
  for(const r of rows){
    const k=key(r);
    assert(byKey.has(k)&&!seen.has(k));
    seen.add(k);
    if(r.stage){holds.push(r);continue}
    const origin=prior.rows.find(o=>o.id===r.id);
    assert.equal(r.cls,origin.cls);assert.equal(r.level,origin.characterLevel);
    assert.equal(r.slots,Number(r.mode==='slot'));
    assert(r.withdrawn&&r.coldRetry&&/^[a-f0-9]{64}$/.test(r.seal));
    assert.equal(r.receipts,r.seconds?3:2);
    if(r.material?.required)assert(r.material.label&&r.consumed===1);
    if(r.mode==='ritual'){assert.equal(r.seconds,606);summary.rituals++}
    else summary.castPairs++;
    if(r.mode==='cantrip')summary.cantrips++;
    summary.slotDebits+=r.slots;
    summary.components+=r.consumed;
    summary.elapsed+=Number(r.seconds>0);
    summary.receipts+=r.receipts;
    summary.draws+=r.draws;
    summary.withdrawn++;
    summary.coldRetries++;
    summary.checked++;
  }
  summary.ids=new Set(rows.filter(r=>!r.stage).map(r=>r.id)).size;
  const missing=cases.filter(c=>!seen.has(key(c)));
  return {task:'N3.5',scope:'Isolated field decisions for independent synthetic careers only.',
    summary,holds,missing,rows};
}
function run(keys,priorRows=[]){
  const saved=new Map(priorRows.filter(r=>!r.stage).map(r=>[key(r),r]));
  for(const k of keys)assert(byKey.has(k),k);
  return report(cases.filter(r=>!keys.length||keys.includes(key(r))).map(r=>{
    if(saved.has(key(r)))return saved.get(key(r));
    try{return execute(r.id,r.rank,r.mode==='ritual')}
    catch(error){
      console.error(key(r),error.checkpoint?.stage,error.stack.split('\n').slice(0,6).join('\n').slice(0,410));
      return {...r,stage:error.checkpoint?.stage??'setup'};
    }
  }));
}
if(require.main===module){
  const args=process.argv.slice(2),resume=args[0]==='--resume'&&args.shift();
  const saved=resume?require('../../evidence/production/spells/overnight/debit/checkpoint.json'):[];
  const result=run(args,saved);
  console.log(JSON.stringify(result,null,2));
  if(result.holds.length)process.exitCode=1;
}
module.exports={cases,report,run};
