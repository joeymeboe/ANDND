'use strict';
// Public build evidence only. Never infer a cast from a policy, a historical
// grant or a registration. Keep missing review distinct from explicit refusal.
const assert=require('node:assert/strict');
const {build}=require('./spells.cjs');
const {ids}=require('../spell-build/integration/overnight-world.cjs');

const focused=require('../spell-build/integration/overnight-world-focused.cjs');
function report(batch=build(), policies=[...ids,...focused.ids]){
  const measured=new Set(policies),seen=new Set(),groups={},levels={};
  const counts=()=>({registered:0,ordinary:0,held:0,unreviewed:0});
  const totals=counts();
  const rows=batch.rows.map(({id,group,data:d})=>{
    assert(!seen.has(id)&&d.route!=='held','Duplicate or unregistered spell '+id);
    seen.add(id);
    const ordinary=d.reader.filter(r=>r.status==='playable');
    const held=d.reader.filter(r=>r.status==='held');
    const state=ordinary.length?'ordinary':held.length?'held':'unreviewed';
    assert.equal(d.live,!!ordinary.length,id);
    for(const bucket of [totals,groups[group]??=counts(),levels[d.level]??=counts()]){
      bucket.registered++;
      bucket[state]++;
    }
    // A missing editor/filtered row is not proof the creator supports a spell.
    const reader=d.reader.map(r=>[r.status,r.source,r.mode]);
    const gaps=[];
    if(!ordinary.length){
      if(d.level>2)gaps.push('above-current-house-slots');
      if(!d.sources.candidates)gaps.push('no-source-candidate');
      if(held.some(r=>r.mode==='editor/filtered'))gaps.push('editor-filtered');
      gaps.push('ordinary-choice-and-resolution');
    }
    return {id,level:d.level,group,state,reader,measured:measured.has(id)||d.reader.some(r=>r.mode==='adapter/measured'),
      sceneReview:d.world.unresolved,gaps};
  });
  for(const id of measured)assert(seen.has(id),'Unknown measured policy '+id);
  assert.equal(totals.registered,batch.summary.registered);
  assert.equal(totals.ordinary,batch.summary.withReader);
  const shortlist=rows.filter(r=>r.measured&&r.state!=='ordinary'&&
    r.gaps.includes('editor-filtered')&&r.level<=2&&!r.gaps.includes('no-source-candidate'))
    .sort((a,b)=>a.sceneReview.length-b.sceneReview.length||a.level-b.level)
    .map(r=>r.id);
  return {totals,levels,groups,shortlist,rows};
}
module.exports={report};
if(require.main===module)console.log(JSON.stringify(report(),null,2));
