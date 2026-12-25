'use strict';
// Local producer for the next review actions. No publication, session, model
// or in-game authority interface. Stale reports never stand in for a failed run.
const path=require('node:path'),fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const C=require('../release/catalog.cjs'),P=require('./reconcile/proof.cjs');
const M=require('../release/manage.cjs');
const out=path.join(P.base,'review'),assessment=path.join(P.base,'build/assessment.json');
const check=x=>{if(!x)throw Error('Review inputs changed or incomplete. Refresh private evidence.')};
const count=(rows,key)=>Object.fromEntries([...new Set(rows.map(r=>r[key]))].sort().map(k=>[k,rows.filter(r=>r[key]===k).length]));
const reasons={
  'refresh-source':'Refresh the changed source and prepare a new assessment.',
  'confirm-actor-sight':'Compare the whole-room review with the partial positions before granting sight.',
  'missing-inventory':'Identify the scenery and relationships from the reference material.',
  'shell-only':'Check whether the reference calls for furnishings or intentionally bare space.',
  'entrance':'Resolve the blocked entrance without changing the travel clearance.',
  'separate-approach':'Check the distinct transfer or stair landing.',
  'unmeasured-landing':'Verify the missing landing on a separate source.',
  'conflicting-aperture':'Reconcile the conflicting opening measurements.',
  'unverified-aperture':'Review suggested widths against an independent measurement.',
  'unmeasured-width':'Find the unmeasured opening widths.',
  'visibility-held':'Establish a usable perimeter before computing personal views.',
  'independent-outline':'Check the private plan overlay and resolve any uncertain edges.',
  'supplement-review':'Verify the revised measurements against the source.',
  'review-needed':'Review the exact placement and control bindings.',
  'isolated-visit':'Rehearse the approved study on a disposable journal.',
  'author-review':'Address the remaining author notes.',
};
function index(branch,expected,statuses,hash){
  check(branch?.version===1&&branch.inputSha256===hash&&!branch.error&&Array.isArray(branch.rows));
  const map=new Map(branch.rows.map(r=>[r.id,r]));
  check(map.size===branch.rows.length&&map.size===expected.size);
  for(const id of expected)check(map.has(id)&&statuses.includes(map.get(id).status));
  return map;
}
function merge(bytes,source,technical,visual,followups={},stage=M.liveName()){
  const data=JSON.parse(bytes),sha=P.sha(bytes);
  const ids=new Set(data.rows.filter(r=>r.authority!=='existing-release').map(r=>r.id));
  const proposals=new Set(data.survey.corrections.filter(c=>c.type==='outline').map(c=>c.target));
  check(ids.size===64&&[...proposals].every(id=>ids.has(id)));
  const sources=index(source,proposals,['flagged','unknown','matched'],sha);
  const records=index(technical,ids,['review-decision','remaining','stale'],sha);
  const pictures=index(visual,ids,['clear','missing','queued','escalate'],sha);
  const dir=M.catalog(M.release(stage)),catalog=C.current(dir),lookup=C.lookup(dir);
  const rows=[...ids].map(id=>{
    const rec=records.get(id),compare=sources.get(id),picture=pictures.get(id);
    const candidate=data.rows.find(r=>r.id===id);
    check(candidate.digest===picture.candidateSha256&&candidate.digest===rec.digest&&candidate.kind===rec.kind&&
      rec.original.length===candidate.holds.length&&rec.original.every(k=>candidate.holds.includes(k)));
    // Each item has one immediate destination. Other findings remain on its
    // record, so a reviewer can see the context behind the recommendation.
    const tasks=[...rec.open];
    const exception=picture.status==='escalate'&&picture.scopeSha256?followups[picture.scopeSha256]:null;
    const followup=exception?.id===id&&exception?.evidence===C.hash([picture.issues,picture.review??null])?
      exception:null;
    const flagged=picture.status==='escalate'&&!(followup?.action==='check-inventory'&&rec.kind==='shell');
    const first=tasks.find(x=>x==='refresh-source')||
      (flagged?'visual-exception':null)||
      (compare?'independent-outline':null)||
      ['confirm-actor-sight','conflicting-aperture','unmeasured-landing','entrance',
        'missing-inventory','shell-only','review-needed','isolated-visit'].find(x=>tasks.includes(x))||
      tasks[0]||(picture.status==='queued'?'visual-job':picture.status==='missing'?'capture':'decision');
    const advice={
      'visual-exception':'Inspect the flagged views and findings.',
      'visual-job':'Assign current images to a lightweight visual reviewer.',
      'capture':'Obtain the missing current visual evidence.',
      'decision':'Give the owner the matched evidence for a release decision.'
    };
    const reason=first==='visual-exception'&&followup?.action==='inspect-changed-view'?followup.note:
      advice[first]??reasons[first]??'Inspect the original source finding.';
    const group=first==='decision'?0:first==='refresh-source'?1:flagged?2:compare?4:3;
    const live=catalog.rooms[id];
    let generated=false;
    if(live&&live!==candidate.digest){
      const file=path.join(P.base,'generated',live+'.json');
      if(fs.existsSync(file)){
        const receipt=C.read(file);
        generated=receipt.id===id&&receipt.decision==='approve'&&receipt.digest===live&&
          receipt.assessment===sha&&receipt.source===technical.inventorySha256;
      }
    }
    const published=!!live&&(live===candidate.digest||generated)&&!!lookup(id);
    return {id,group,first,reason,published,...(generated?{generated:live}:{}),checks:tasks,covered:rec.coveredChecks+rec.coveredNotes,
      notes:rec.notes.filter(n=>n.status==='open').map(n=>n.text),candidate:rec.digest,
      receipt:rec.receipt,followup,findings:picture.review?.findings??picture.issues,
      imageScope:picture.scope?.kind??null,missingWidths:picture.unobservedWidths??[320,390],
      comparison:compare?{status:compare.status,overlay:compare.overlay,
        counts:compare.comparison}:null,visual:picture.status};
  }).sort((a,b)=>a.group-b.group||a.checks.length-b.checks.length||a.id.localeCompare(b.id));
  check(C.current(dir).head===catalog.head);
  const remaining=rows.filter(r=>!r.published);
  const captures=remaining.filter(r=>r.missingWidths.length||
    r.receipt&&r.imageScope!=='runtime-webgl').map(r=>({
      id:r.id,digest:r.candidate,scope:r.imageScope,widths:r.missingWidths,
      action:!r.candidate?'await-build':r.receipt?'render-existing-visit':'obtain-scoped-view',
      capture:r.receipt
    }));
  return {version:1,inputSha256:sha,advisory:true,captures,
    branches:{source:C.hash(source),reconcile:C.hash(technical),visual:C.hash(visual)},
    catalogHead:catalog.head,
    summary:{rooms:rows.length,remaining:remaining.length,published:rows.length-remaining.length,
      source:source.summary,technical:technical.summary,
      visual:count(rows,'visual'),next:count(remaining,'first'),captureRequests:count(captures,'action')},rows};
}
function markdown(report){
  const m=report.summary;
  const lines=['# Next room reviews','',
    'Private work list. Records the next decision for each room. The original release controls still apply.',
    '',m.remaining+' of '+m.rooms+' studies remain. '+m.published+' match the deployed catalog. The linked branch indexes retain the individual findings.',
    '','[Measurements](source/index.json) · [Technical checks and notes](reconcile/index.json) · [Visual jobs](visual/index.json) · [Capture requests](captures.json)','',
    '| Room | Next action | Picture review | Checks to reuse |','|---|---|---|---:|'];
  for(const r of report.rows){
    if(r.published)continue;
    const hit=r.comparison?' [Overlay](source/'+r.comparison.overlay+')':'';
    const link=hit+(r.followup?.action==='check-inventory'?' Identical empty shells. Confirm their contents.':'');
    const safe=r.reason.replaceAll('|',' / ').replace(/[\r\n]+/g,' ');
    lines.push('| '+r.id+' | '+safe+link+' | '+r.visual+' | '+r.covered+' |');
  }
  return lines.join('\n')+'\n';
}
function run(stage){
  fs.mkdirSync(out,{recursive:true,mode:0o700});
  const head=path.join(out,'index.json'),list=path.join(out,'work.md');
  const lock=path.join(out,'.refreshing');
  fs.mkdirSync(lock,{mode:0o700});
  try{
    const bytes=fs.readFileSync(assessment);
    require('./source/index.cjs').main();
    const technical=require('./reconcile/index.cjs').collect(stage);
    execFileSync('python3',['-B',path.join(__dirname,'visual/index.py'),'refresh'],
      {cwd:path.resolve(__dirname,'../../../..'),stdio:['ignore','ignore','inherit']});
    const input=k=>C.read(path.join(out,k,'index.json'));
    const followups=path.join(out,'followups.json');
    const result=merge(bytes,input('source'),technical,input('visual'),
      fs.existsSync(followups)?C.read(followups):{},stage);
    require('./replies.cjs').templates();
    check(result.inputSha256===P.sum(assessment));
    C.atomic(path.join(out,'captures.json'),{inputSha256:result.inputSha256,rows:result.captures});
    fs.writeFileSync(list+'.new',markdown(result),{mode:0o600});
    fs.renameSync(list+'.new',list);
    C.atomic(head,result);
    return result.summary;
  }catch(e){
    C.atomic(path.join(out,'captures.json'),{error:'incomplete-refresh',rows:[]});
    C.atomic(head,{version:1,advisory:true,error:'incomplete-refresh',rows:[]});
    fs.writeFileSync(list,'# Review needs a fresh run\n\nOne or more evidence sources could not be matched.\n',{mode:0o600});
    throw e;
  }finally{fs.rmdirSync(lock)}
}
module.exports={merge,run};
if(require.main===module){
  process.umask(0o077);
  console.log(JSON.stringify(run(process.argv[2]),null,2));
}
