'use strict';
// Join reviewed comparison receipts in handoff order. Never open a campaign,
// run a fixture or infer a comparison from a cold-confirmation check.
const fs=require('node:fs'),a=require('node:assert/strict'),path=require('node:path');
const base=path.resolve(__dirname,'../evidence/production/spells/overnight');
const read=f=>fs.readFileSync(path.join(base,f),'utf8');
const get=f=>JSON.parse(read(f+'.json'));
const census=get('common/index'),prior=get('common-recovery/coverage'),old=get('common-restoration/coverage');
a.equal(census.edition,prior.edition);a.deepEqual(old.missing,[]);
const alternate=prior.exceptionsToFlag;
const keys=new Set(),rows=Object.create(null),retry={},summary={};
const group=(o,k)=>o[k]=(o[k]??0)+1;
for(const {id,level,cases} of census.inventory.entries){
 const p=prior.rows[id];a.equal(p.level,level);a.equal(p.total,Object.keys(cases).length);
 const trace={};
 for(const [k,ref] of Object.entries(cases)){
  const key=id+'/'+k;a(ref&&!keys.has(key));keys.add(key);
  const type=alternate[key]??'flag',detail=old.evidence[key];
  a.equal(type==='runner',!!detail,key);
  if(detail)a(Number.isSafeInteger(detail.mapRow)&&detail.mapRow>0&&['commit','confirm','advance'].includes(detail.archive));
  const source=detail?'archive-'+detail.archive:type;
  group(trace,source);group(retry,source);
 }
 rows[id]={level,retry:trace,comparison:p.evidence.comparison?'common-recovery':null};
}
a.equal(keys.size,12378);a.equal(Object.keys(rows).length,479);
for(const k of [...Object.keys(alternate),...Object.keys(old.evidence)])a(keys.has(k));
a.equal(Object.keys(old.evidence).length,222);
const remaining=()=>Object.keys(rows).filter(id=>!rows[id].comparison);
for(const unit of ['common-compare',...process.argv.slice(2)]){
 a(/^common-compare(?:-[a-z0-9-]+)?$/.test(unit));
 const {covered,counts,remaining:expected}=get(unit+'/coverage');
 const results=read(unit+'/results.jsonl').trim().split('\n').map(JSON.parse);
 a.equal(counts.prior,479-remaining().length);
 a.equal(counts.new,results.length);a.equal(counts.new,Object.keys(covered).length);
 let checkpoints=0;
 for(const [id,{key,line}] of Object.entries(covered)){
  a(rows[id]&&!rows[id].comparison&&keys.has(key)&&key.startsWith(id+'/'),id);
  const trace=results[line-1];
  a.equal(trace.id,id);a.equal(trace.key,key);a.deepEqual(trace.differences,[]);
  a.equal(trace.checkpoints[0].step,'start');a.equal(trace.checkpoints.at(-1).step,'paid');
  checkpoints+=trace.checkpoints.length;
  rows[id].comparison=unit;rows[id].line=line;
 }
 a.equal(counts.checkpoints,checkpoints);a.deepEqual(remaining().sort(),expected.slice().sort());
 summary[unit]={examples:counts.new,checkpoints};
}
const open=remaining();
console.log(JSON.stringify({edition:census.edition,receiptKeys:keys.size,retry,summary,
 compared:479-open.length,remaining:open,rows},null,1));
