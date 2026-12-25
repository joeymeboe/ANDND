'use strict';
// Summarize a completed trial even after a publication. This never writes
// approvals. The original cohort is immutable and signatures stay study-specific.
const path=require('node:path'),assert=require('node:assert/strict');
const G=require('./index.cjs'),T=require('./trial.cjs'),A=require('./approve.cjs');
const C=require('../release/catalog.cjs'),M=require('../release/manage.cjs');
const P=require('../review/reconcile/proof.cjs');
const safe=name=>typeof name==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(name);
function queue(name){
  assert(safe(name));
  const dir=path.join(P.base,name),cohort=G.read(dir,'cohort'),score=G.read(dir,'score');
  const stage=M.liveName(),folder=M.catalog(M.release(stage)),active=C.current(folder),lookup=C.lookup(folder);
  assert.deepEqual(score.rows.map(r=>r.id),cohort.names);
  assert(score.studies.length&&score.studies.every(safe));
  const latest=new Map(),groups={},summary={};
  for(const study of score.studies){
    for(const row of T.results(dir,study))latest.set(row.id,{study,row});
  }
  let current=false;
  if(active.head===cohort.head&&stage===cohort.stage){G.verify(dir);current=true}
  const rows=score.rows.map((r,i)=>{
    const {study,row}=latest.get(r.id);
    assert.deepEqual(row,r);
    const {id,geometry:g,population:p,metrics:m}=r,ordinal=i+1;
    const work=[];
    let draft=null;
    if(Object.hasOwn(active.rooms,id)){
      assert(lookup(id));
      work.push('live');
    }else{
      if(!r.digest)work.push('build');
      if(g?.basis!=='registered'||g.preview)work.push('measure-outline');
      if(r.stage!=='passed')work.push(r.stage==='entry'?'encounter-or-entry':r.stage);
      if(!r.placements)work.push('check-empty');
      if(p?.structural)work.push('structure');
      if(p?.missing)work.push('missing-objects');
      if(p?.unbound)work.push('map-actions');
      if(r.stage==='passed'&&m.pieces<r.placements)work.push('observer-view');
      if(!work.length&&current&&cohort.kind==='unbuilt'){
        try{
          A.checkTrial(r);
          const clean=A.reviewed(G.read(path.join(dir,study),r.digest));
          draft={id,study,expected:active.head,draft:r.digest,digest:clean.digest,
            evidence:C.hash(r),reviewer:'',visual:'',decision:'pending',
            resolutions:g.priorHolds.map(note=>({note,evidence:''}))};
        }catch(e){if(e.code!=='ERR_ASSERTION')throw e}
      }
      if(!work.length)work.push(draft?'review':current?'review-holds':'refresh-trial');
    }
    for(const key of new Set(work))(groups[key]??=[]).push(ordinal);
    summary[work[0]]=(summary[work[0]]??0)+1;
    return {ordinal,id,study,work,holds:r.holds,reason:r.reason,draft,
      capture:r.capture,placements:r.placements,seen:m?.pieces,unbound:p?.unbound,
      evidence:C.hash(r),sourceNotes:g?.priorHolds};
  });
  assert.equal(C.current(folder).head,active.head);
  G.save(dir,'queue',{head:active.head,current,summary,groups,rows});
  return {current,summary};
}
module.exports={queue};
if(require.main===module)console.log(queue(process.argv[2]));
