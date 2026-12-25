'use strict';
// Desktop authoring only. Decisions are revision-specific. The queue is
// advisory and a review packet can never authorize a release on its own.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const C=require('../release/catalog.cjs'),M=require('../release/manage.cjs');
const P=require('../review/reconcile/proof.cjs'),B=require('../index.cjs');
const root=path.join(P.base,'manager');
const read=name=>C.read(path.join(P.base,name+'.json'));
const unique=xs=>[...new Set(xs)].sort();
function index(rows){
  const byId=new Map(rows.map(r=>[r.id,r]));
  assert.equal(rows.length,byId.size,'Ambiguous room identity');
  return byId;
}
const technical=new Set(['unmeasured-width','unverified-aperture','visibility-held',
  'separate-approach','supplement-review']);

// Only close a narrowly identified request, never a general author objection.
function noteProof(text,record,runtime,clear){
  if(!record)return null;
  // A finish tag alone does not establish the orbit viewer's materials.
  if(!runtime)return null;
  if(text==='Current reader controls pending')return 'Both widths passed current control checks';
  if(clear&&text==='Independent review must pin this revised registered row and scene. Integration owns live observer eligibility, controls and restore checks.')
    return 'Pinned registration and scene, eligible observer, both control checks and verified restore';
  return null;
}

function classify(row,t,a,v,record,visit){
  assert(t.id===row.id&&a.id===row.id&&v.id===row.id);
  assert(t.digest===row.digest&&v.candidateSha256===row.digest);
  assert.deepEqual(t.original,row.holds);
  const reasons=new Set(),proofs={},add=code=>reasons.add(code);
  const runtime=!!(visit?.render&&visit.capture===t.receipt&&visit.id===row.id&&visit.digest===row.digest&&
    visit.restoreVerified&&visit.returnVerified&&visit.frame.widths.join(',')==='320,390');
  const clear=!!(runtime&&v.status==='clear'&&v.scope?.kind==='runtime-webgl'&&
    v.scope.candidateSha256===row.digest&&v.scopeSha256===v.review?.scopeSha256&&
    v.review?.status==='clear'&&v.scope.images.length===4&&v.scope.images.every(p=>
      p.path==='private/mapmaking/v2/'+visit.capture+'/'+path.basename(p.path)&&
      visit.render.files[path.basename(p.path)]===p.sha256)&&
    new Set(v.scope.images.map(p=>p.path)).size===4);
  if(!record||row.authority!=='reviewed-study'||row.kind!=='study')add('reviewed-study-required');
  if(!runtime)add('runtime-proof');
  if(!clear)add(v.status==='escalate'?'visual-exception':'current-view-review');
  if(t.status==='stale')add('refresh-source');
  const blocked=new Set(a.open);
  // No uncertainty about an existing cut can be hidden by a marker-only offer.
  const landing=new Set(a.landingOnly??[]);
  if(record?.review.sight==='open-room'&&record.registered.contacts.some(c=>
     landing.has(c.token)&&c.measure.kind==='cardinal'&&c.measure.aperture))
    add('landing-would-cut');
  for(const code of unique([...row.holds,...t.open,...a.open])){
    if(code==='author-review')continue;
    if(technical.has(code)&&!blocked.has(code)&&a.covered.includes(code)){
      proofs[code]='architecture';continue;
    }
    const proven=t.checks.find(q=>q.code===code&&q.status==='covered');
    if(proven&&technical.has(code)&&!blocked.has(code)){
      proofs[code]=proven.proof;continue;
    }
    add(code);
  }
  const notes=t.notes.map(n=>{
    const proof=n.status==='covered'?n.proof:noteProof(n.text,record,runtime,clear);
    return {...n,proof,status:proof?'covered':'open'};
  });
  if(notes.some(n=>n.status==='open')||(!notes.length&&row.holds.includes('author-review')))add('author-review');
  const open=unique([...reasons]);
  return {id:row.id,digest:row.digest,source:t.decision,scope:v.scopeSha256??null,
    capture:visit?.capture??null,sight:record?.review.sight??null,original:row.holds,
    proofs,notes,open,runtime,clear,eligible:!open.length,architecture:C.hash(a)};
}

function load(stage=M.liveName()){
  const src=path.resolve(P.base,'../v1/root/inputs.json'),a=read('build/assessment');
  const {inputs,register}=C.read(src),head=M.main('status',stage);
  const review=read('review/index'),tech=read('review/reconcile/index'),visual=read('review/visual/index');
  const pin=P.sum(path.join(B.output,'assessment.json'));
  assert.equal(review.catalogHead,head.head,'Refresh review after changing catalog');
  assert(review.branches.reconcile===C.hash(tech)&&review.branches.visual===C.hash(visual));
  assert([review,tech,visual].every(k=>!k.error&&k.inputSha256===pin));
  assert.equal(tech.inventorySha256,P.sum(src));
  const survey=require('../architecture/index.cjs').resolve({inputs,register,assessment:a});
  const maps=[a,tech,survey,visual].map(p=>index(p.rows)),[orig,technical,geometry,pictures]=maps;
  assert.equal(geometry.size,orig.size);
  const host=M.release(stage),visits=P.available(a.rows,host).accepted;
  const records=new Map();
  const rows=review.rows.map(r=>{
    const row=orig.get(r.id);
    let record=null;
    if(row.authority==='reviewed-study'&&row.digest){
      record=C.read(path.join(B.output,'candidates',row.digest+'.json'));
      assert.equal(C.describe(record).digest,row.digest);
      assert.equal(record.scene.room,r.id);
      records.set(r.id,record);
    }
    const item=classify(row,technical.get(r.id),geometry.get(r.id),pictures.get(r.id),record,visits.get(r.id));
    return {...item,published:r.published};
  });
  const eligible=rows.filter(r=>r.eligible&&!r.published);
  const report={version:21,stage,expected:head.head,host:P.host(host),assessment:pin,inventory:tech.inventorySha256,
    summary:{remaining:rows.filter(r=>!r.published).length,readyForDecision:eligible.length,
      architecture:survey.summary},rows};
  const decisions=eligible.map(r=>({id:r.id,digest:r.digest,proof:C.hash(r),approve:false}));
  const draft={version:21,expected:head.head,stage,host:report.host,assessment:pin,inventory:report.inventory,decisions};
  return {report,draft,visits,inputs,register,records,geometry};
}
function report(){
  require('../review/index.cjs').run();
  const result=load(),folder=path.join(root,C.hash(result.draft));
  fs.mkdirSync(folder,{recursive:true,mode:0o700});
  C.atomic(path.join(root,'index.json'),result.report);
  const file=path.join(folder,'draft.json');
  C.atomic(file,result.draft);
  return {...result.report.summary,draft:path.relative(process.cwd(),file)};
}

function select(file,draft){
  const {decisions,...pins}=file,{decisions:allowed,...expected}=draft;
  assert.deepEqual(pins,expected,'Wrong release or changed evidence');
  const consent=index(decisions),current=index(allowed);
  const ids=[];
  for(const [id,d] of consent){
    assert.equal(typeof d.approve,'boolean');
    if(!d.approve)continue;
    assert.deepEqual({...d,approve:false},current.get(id),'Missing or stale review decision');
    ids.push(id);
  }
  assert(ids.length,'No explicit approvals');
  return ids;
}

module.exports={noteProof,classify,load,report,select,root};
if(require.main===module){
  process.umask(0o077);
  const [cmd,...rest]=process.argv.slice(2);
  const go=async()=>{
    if(cmd==='report')return report();
    if(['stage','publish'].includes(cmd))return require('./transaction.cjs').run(cmd,...rest);
    throw Error('Use report, stage DECISIONS.json or publish DECISIONS.json');
  };
  go().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message.slice(0,300));process.exitCode=1});
}
