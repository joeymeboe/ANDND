'use strict';
// Check a combined release on disposable saves, before updating the service.
const assert=require('node:assert/strict'),path=require('node:path');
const C=require('./catalog.cjs'),M=require('./manage.cjs');
const {isolate}=require('./rehearse.cjs'),{visit}=require('./visit.cjs');
const P=require('../review/reconcile/proof.cjs'),B=require('../index.cjs');

function presentation(frame){
  // visit() checks every available marker against that session's current
  // action ID and label. A fresh campaign has its own choice tokens.
  const tokens=new Map();
  return {...frame,portals:frame.portals.map(p=>{
    if(!p.available)return p;
    assert.match(p.choice,/^[a-f0-9]{64}$/);
    if(!tokens.has(p.choice))tokens.set(p.choice,tokens.size);
    return {...p,choice:tokens.get(p.choice)};
  })};
}
function compare(file,dir){
  const {expected,approvals}=C.read(file),data=C.read(path.join(dir,'input.json'));
  assert.equal(data.decisionSha256,P.sum(file));
  assert.equal(data.stage,M.liveName());
  const original=M.release(data.stage),host=P.host(original);
  const records=B.changeSet(dir,approvals);
  return compareBundle({expected,approvals,records,host,original,resolutions:data.resolutions,
    workspace:C.current().head},dir);
}
// The manager can supply a verified bundle without changing the workspace
// first. The original CLI still requires an identical workspace trial.
function compareBundle({expected,approvals,records,host,original,resolutions,workspace},dir){
  assert.equal(P.host(original),host);
  assert.deepEqual(Object.keys(records).sort(),Object.keys(approvals).sort());
  assert.deepEqual(resolutions.map(r=>r.id).sort(),Object.keys(approvals).sort());
  return isolate(original,(snapshot,store)=>{
    const staged=C.publish(store,records,approvals,expected);
    if(workspace!==undefined)assert.equal(staged.head,workspace);
    const checks=resolutions.map(r=>{
      assert.equal(r.digest,approvals[r.id]);
      const receipt=P.verify(r.visit,r,host);
      const frames=C.read(path.join(P.base,receipt.capture,'frames.json'));
      const journey=receipt.approach&&require('../batch/journey.cjs');
      const {entry,after,metrics}=journey?
        journey.withSeed(original,receipt.approach.journey,seed=>journey.visitFrom(r.id,{snapshot,previous:original,seed})):
        visit(r.id,{snapshot,previous:original});
      assert.equal(metrics.inspections,receipt.inspections);
      const digest=C.hash([entry,after].map(presentation));
      assert.equal(digest,C.hash(frames.map(presentation)));
      return {id:r.id,presentation:digest,metrics};
    });
    const result={head:staged.head,previous:expected,host,checks};
    C.atomic(path.join(dir,'comparison.json'),result);
    return result;
  });
}
module.exports={compare,compareBundle,presentation};
if(require.main===module){
  process.umask(0o077);
  console.log(JSON.stringify(compare(...process.argv.slice(2))));
}
