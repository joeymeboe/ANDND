'use strict';
// Turn explicit decisions on previously reviewed studies into a separate
// compiler input. Never edit the frozen register, earlier decisions or holds.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const C=require('../release/catalog.cjs'),M=require('../release/manage.cjs');
const P=require('./reconcile/proof.cjs'),B=require('../index.cjs');
const root=path.join(P.base,'review');

function confirmSight(record,survey,reason){
  // The open-room reader needs a room-level sight decision. Check that
  // every excluded tile is accounted for by furniture, never an inner wall.
  const {registered:r,scene,review}=record;
  const step=require('../../../room-build/placement/coordinates.cjs').unitsPerSquare;
  const pos=survey.visibility.positions,solids=r.samples.filter(s=>s.solid);
  assert(typeof reason==='string'&&reason.trim()&&review.sight==='open-room');
  assert(r.outline.loops.length===1&&!r.outline.internal.length&&solids.length>0);
  assert(pos.length===r.samples.length-solids.length&&pos.every(p=>p.legacy==='full'));
  assert(scene.placements.every(p=>p.visibility==='when-visible'&&!p.hidden&&!p.secret));
  const overlaps=solids.map(({point:[x,y],neighbors})=>{
    const props=scene.placements.filter(({rect:[u,v,w,h]})=>
      u<x+step/2&&u+w>x-step/2&&v<y+step/2&&v+h>y-step/2);
    assert(!neighbors.length&&props.length);
    return {point:[x,y],props:props.map(p=>p.id),actions:props.filter(p=>p.action).map(p=>p.action)};
  });
  return {reason,positions:pos.length,overlaps};
}

async function accept(file){
  const {expected,approvals,decisions}=C.read(file),stage=M.liveName();
  assert(expected===M.main('status','live').head&&Object.keys(approvals).length);
  const src=path.resolve(P.base,'../v1/root/inputs.json');
  const {inputs,register}=C.read(src);
  const assessment=path.join(B.output,'assessment.json'),a=C.read(assessment);
  const tech=require('./reconcile/index.cjs').collect(stage);
  const visual=C.read(path.join(root,'visual/index.json'));
  assert(tech.inventorySha256===P.sum(src)&&tech.inputSha256===P.sum(assessment));
  assert(visual.inputSha256===tech.inputSha256&&!visual.error);
  const visits=P.available(a.rows,M.release(stage)).accepted;
  const selected=[],resolutions=[];
  for(const [id,digest] of Object.entries(approvals)){
    const i=inputs.findIndex(x=>x.id===id),input=inputs[i],row=a.rows[i];
    const t=tech.rows.find(x=>x.id===id),v=visual.rows.find(x=>x.id===id);
    const d=decisions[id],visit=visits.get(id);
    assert(row.id===id&&row.authority==='reviewed-study'&&row.kind==='study'&&row.digest===digest);
    assert.deepEqual(row.holds,['author-review']);
    assert(d.source===t.decision&&t.digest===digest&&t.notes.length&&t.notes.every(n=>n.status==='covered'));
    assert(v.status==='clear'&&v.review.status==='clear'&&v.scope.kind==='runtime-webgl'&&
      v.candidateSha256===digest&&v.review.scopeSha256===d.scope&&v.scopeSha256===d.scope);
    assert(visit?.render&&visit.capture===t.receipt&&visit.capture===d.capture);
    assert.deepEqual(visit.frame.widths,[320,390]);
    assert.deepEqual(Object.fromEntries(v.scope.images.map(p=>[path.basename(p.path),p.sha256])),visit.render.files);
    const record=C.read(path.join(B.output,'candidates',digest+'.json'));
    assert(C.describe(record).digest===digest&&record.review.sight===d.sight);
    assert.deepEqual(t.open,d.sightReason?['confirm-actor-sight']:[]);
    const sight=d.sightReason?confirmSight(record,a.survey.rows[i],d.sightReason):null;
    resolutions.push({id,digest,prior:input.prior,notes:t.notes,sight,visit,scope:d.scope});
    selected.push({id,entry:input.entry,scene:input.scene,review:record.review});
  }
  const dir=fs.mkdtempSync(path.join(P.base,'accepted-'));
  const source=path.join(dir,'input.json');
  C.atomic(source,{inputs:selected,register,resolutions,stage,decisionSha256:P.sum(file)});
  await B.prepare(source,dir);
  const changes=B.changeSet(dir,approvals);
  for(const [id,digest] of Object.entries(approvals))assert.equal(C.hash(changes[id]),digest);
  return dir;
}
module.exports={accept,confirmSight};
if(require.main===module){
  process.umask(0o077);
  accept(process.argv[2]).then(console.log).catch(e=>{console.error(e);process.exitCode=1});
}
