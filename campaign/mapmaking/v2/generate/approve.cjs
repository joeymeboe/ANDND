'use strict';
// Narrow path for new interiors on an already reviewed, unchanged survey.
// A trial can never give itself a release decision. Keep its draft intact.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const C=require('../release/catalog.cjs'),M=require('../release/manage.cjs');
const G=require('./index.cjs'),T=require('./trial.cjs'),P=require('../review/reconcile/proof.cjs');
const {presentation}=require('../release/compare.cjs'),{isolate}=require('../release/rehearse.cjs');
const {commit}=require('../manager/transaction.cjs');
const present=value=>typeof value==='string'&&!!value.trim();
const directory=path.join(P.base,'generated');
function reviewed(record){
  assert(record.review?.preview===true&&!record.review.kernel&&record.review.sight==='open-room');
  assert(!Object.hasOwn(record.registered.outline,'preview'));
  const {preview,...review}=record.review;
  return C.describe({...record,review});
}
function checkTrial(row){
  assert.equal(row.stage,'passed');
  const {population:p,geometry:g,metrics:m}=row;
  assert(g.basis==='registered'&&g.authorityUnchanged&&!g.preview&&g.pins.frozen===g.pins.generated);
  assert(row.holds.every(h=>['author-review','population-review','review-needed','review-required'].includes(h)));
  assert(p.source==='inventory'&&p.requested===row.placements&&row.placements>0&&
    !p.missing&&!p.structural&&!p.unbound&&!p.diagnostics.length&&p.actions===p.bound);
  assert(m.source==='fresh'&&m.pieces===row.placements&&m.inspections===p.actions&&
    m.returnVerified&&m.restoreVerified&&m.reentryVerified);
}
function evidence(dir,approval){
  const {id,study}=approval;
  assert(/^[a-z0-9][a-z0-9-]{0,63}$/.test(study));
  const {cohort,changes}=T.inputs(dir,study),row=T.results(dir,study).find(r=>r.id===id);
  assert(cohort.kind==='unbuilt'&&row?.stage==='passed'&&cohort.head===approval.expected);
  assert.equal(C.hash(row),approval.evidence);
  assert.equal(row.digest,approval.draft);
  checkTrial(row);
  const g=row.geometry;
  assert(present(approval.reviewer)&&present(approval.visual)&&approval.decision==='approve');
  assert.deepEqual(approval.resolutions.map(n=>n.note),g.priorHolds);
  assert(approval.resolutions.every(n=>present(n.evidence)));
  const checked=reviewed(changes[id]);
  assert.equal(checked.digest,approval.digest);
  assert.equal(checked.id,id);
  return {row,cohort,checked};
}
async function run(command,file){
  assert(['stage','publish'].includes(command));
  const dir=path.dirname(file),approval=C.read(file),{id,digest}=approval;
  const {row,cohort,checked}=evidence(dir,approval);
  const {inputs,register}=C.read(path.join(P.base,'../v1/root/inputs.json'));
  const input=inputs.find(r=>r.id===id);
  assert.deepEqual(checked.record.registered,register.rooms[id]);
  assert.deepEqual(input.prior?.holds??[],row.geometry.priorHolds);
  const rebuilt=await G.session().generate(input,register);
  assert.equal(rebuilt.row.digest,row.digest,'Regenerated draft changed');
  assert.deepEqual(reviewed(rebuilt.record).record,checked.record);
  const original=M.release(cohort.stage);
  const batch={expected:cohort.head,records:{[id]:checked.record},approvals:{[id]:digest}};
  // Use the original released runtime, no preview renderer or draft-specific overrides.
  const head=isolate(original,(snapshot,store)=>{
    const next=C.publish(store,batch.records,batch.approvals,batch.expected);
    const v=require('../batch/explore.cjs').visit(id,{previous:original,snapshot,pin:null});
    assert(v.ok&&v.metrics.digest===digest&&v.metrics.inspections===row.metrics.inspections&&
      v.metrics.returnVerified&&v.metrics.restoreVerified&&v.metrics.reentryVerified);
    const frames=C.read(path.join(P.base,row.capture,'frames.json'));
    assert.equal(C.hash([v.entry,v.after].map(presentation)),C.hash(frames.map(presentation)),
      'Current released presentation differs from reviewed views');
    return next.head;
  });
  assert.deepEqual(C.read(file),approval);
  evidence(dir,approval);
  if(command==='stage')return {head,published:false};
  fs.mkdirSync(directory,{recursive:true,mode:0o700});
  const receipt={...approval,head,source:cohort.source,assessment:cohort.assessment,
    stage:cohort.stage,host:cohort.host,capture:row.capture};
  const result=commit(batch,head,[C.home,M.catalog(original)]);
  C.atomic(path.join(directory,digest+'.json'),receipt);
  return {...result,published:true};
}
module.exports={run,reviewed,checkTrial};
if(require.main===module){
  process.umask(0o077);
  run(...process.argv.slice(2)).then(console.log).catch(e=>{
    console.error(e.message.slice(0,220),e.stack.split('\n').find(s=>s.includes('approve.cjs:')));
    process.exitCode=1;
  });
}
