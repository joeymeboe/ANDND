'use strict';
// First-pass results stay immutable. A subsequent earned approach is
// reconciled by identity, never counted as additional rooms or used to
// silently turn a navigation stop into a first-pass success.
const path=require('node:path'),assert=require('node:assert/strict');
const C=require('../release/catalog.cjs'),M=require('../release/manage.cjs');
const P=require('../review/reconcile/proof.cjs'),B=require('./index.cjs');
const read=(dir,name)=>C.read(path.join(dir,name+'.json'));
function load(dir){
  const q=read(dir,'queue'),r=read(dir,'index');
  assert(r.queueSha256===C.hash(q)&&r.liveHead===q.liveHead&&r.host===q.host&&q.rows.length);
  assert.equal(r.rows.length,q.rows.length);
  assert.equal(new Set(q.rows.map(x=>x.id)).size,q.rows.length);
  for(const [i,row] of r.rows.entries()){
    assert(row.id===q.rows[i].id&&row.digest===q.rows[i].digest);
    assert(['blocked','passed'].includes(row.status)&&row.stage!=='in progress');
    if(row.status==='passed'){
      const receipt=read(path.join(P.base,'review/visits'),row.capture);
      const proof=P.verify(receipt,row,q.host);
      assert(proof.render&&proof.capture===row.capture&&proof.approach?.journey===q.pin);
      assert.equal(row.metrics.inspections,proof.inspections);
    }
  }
  return r;
}
function score(first,extra,events){
  const initial=load(first),current=extra?load(extra):null;
  const review=read(path.join(P.base,'manager'),'index');
  assert.equal(review.expected,initial.liveHead);
  assert.equal(review.host,initial.host);
  assert.equal(M.main('status','live').head,initial.liveHead);
  const again=new Map();
  if(current){
    assert.equal(current.liveHead,initial.liveHead);assert.equal(current.host,initial.host);
    for(const r of current.rows){
      assert(initial.rows.some(row=>row.id===r.id&&row.digest===r.digest&&row.stage==='entry'&&row.status==='blocked'));
      again.set(r.id,r);
    }
  }
  const rows=initial.rows.map(original=>{
    const r=again.get(original.id)??original;
    const decision=review.rows.find(x=>x.id===r.id&&x.digest===r.digest);
    assert(decision&&!decision.published);
    if(r.status==='passed')assert(decision.runtime&&decision.capture===r.capture);
    return {...r,first:original.stage,assisted:again.has(r.id),
      reviewed:decision.clear,open:decision.open,eligible:decision.eligible};
  });
  assert(Array.isArray(events));
  for(const e of events){
    assert(e.kind&&typeof e.description==='string'&&e.description.trim());
    if(e.id)assert(rows.some(r=>r.id===e.id));
  }
  const count=predicate=>rows.filter(predicate).length;
  const summary={
    original:B.summarize(initial.rows,rows.length),followup:again.size,
    combined:B.summarize(rows,rows.length),
    fullyAutomatic:count(r=>r.status==='passed'&&!r.assisted&&!events.some(e=>e.id===r.id&&e.kind==='repair')),
    recovered:count(r=>r.status==='passed'&&r.assisted),inspections:rows.reduce((s,r)=>s+(r.metrics?.inspections??0),0),
    clearVisual:count(r=>r.reviewed),readyForDecision:count(r=>r.eligible),
    sharedInterventions:events.filter(e=>!e.id).length,
    roomRepairs:events.filter(e=>e.kind==='repair'&&e.id).length,visualJudgments:events.filter(e=>e.kind==='visual').length
  };
  return {version:1,host:initial.host,head:initial.liveHead,summary,events,rows};
}
module.exports={score};
if(require.main===module){
  const [extra,ledger]=process.argv.slice(2);
  const result=score(path.join(P.base,'batch'),extra==='-'?null:extra,C.read(ledger));
  C.atomic(path.join(path.dirname(ledger),'score.json'),result);
  console.log(JSON.stringify(result.summary));
}
