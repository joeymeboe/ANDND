'use strict';
// Reconcile work requests only. Never rewrite a decision or a publishable packet.
const fs=require('node:fs'),path=require('node:path'),{isDeepStrictEqual:equal}=require('node:util');
const C=require('../../release/catalog.cjs'),P=require('./proof.cjs');
const {release,liveName}=require('../../release/manage.cjs');
const out=path.join(P.base,'review/reconcile'),build=path.join(P.base,'build');
const source=path.resolve(P.base,'../v1/root/inputs.json');
const builder=path.resolve(P.base,'../../room-builder/v1');
const check=ok=>{if(!ok)throw Error('Stale or incomplete input for review')};
const count=items=>Object.fromEntries([...new Set(items)].sort().map(k=>[k,items.filter(x=>x===k).length]));
const validDigest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
function readEvidence(input,row,baseline){
  const {id,prior:p}=input;
  check(id===row.id&&p?.id===id&&/^5\.[234]$/.test(p.group)&&/^chat[1-4]$/.test(p.author)&&
    /^[a-z0-9-]+$/.test(id)&&equal(baseline,p));
  const dir=path.join(builder,p.group,p.author,id);
  function read(name,pin){
    const file=path.join(dir,name);
    check(fs.realpathSync(file)===file&&(!pin||pin===P.sum(file)));
    return C.read(file);
  }
  const decision=read('decision.json',p.decision);
  check(validDigest(p.decision)&&decision.id===id&&decision.group===p.group&&decision.author===p.author&&
    equal(decision.holds,p.holds)&&decision.state===p.state&&!p.issues.length);
  if(p.compiled){
    const current=read('built/current.json').rooms[id];
    check(validDigest(current.revision)&&current.digest===p.compiled&&validDigest(p.compiled));
    check(equal(read('built/'+current.revision+'.json',p.compiled),input.scene)&&
          equal(read('registered.json'),input.entry.room));
  }
  if(row.digest){
    check(validDigest(row.digest));
    const data=C.read(path.join(build,'candidates',row.digest+'.json'));
    const info=C.describe(data);
    check(info.id===id&&info.digest===row.digest&&equal(data.registered,input.entry.room));
    if(p.compiled&&['shell','study'].includes(row.kind))check(equal(data.scene,input.scene));
    if(row.authority==='reviewed-study'){
      check(validDigest(p.pin)&&equal(read('review.json',p.pin),data.review));
      return {review:data.review,registration:data.registered};
    }
  }
  return {};
}
// Report only the proposition actually proved. A computed sight table says
// nothing about personal discovery, presentation or the correct contents.
function technical(row,survey){
  const proof={},r=survey.report,v=survey.visibility,positions=v?.positions;
  const measured=!r.invalid&&r.masks===1&&v?.room===row.id&&r.positions>0&&
    !r.withheld&&r.full+r.partial+r.single===r.positions&&positions?.length===r.positions&&
    new Set(positions.map(p=>JSON.stringify(p.at))).size===r.positions&&
    positions.every((p,i)=>Array.isArray(p.seen)&&p.seen.includes(i)&&
      p.seen.every(n=>Number.isInteger(n)&&n>=0&&n<r.positions));
  if(measured)proof['visibility-held']='All measured positions have a geometry table. Personal sight still applies.';
  const widths=measured&&r.contacts===r.paired&&r.contacts===r.transfers+r.widthsMatched&&
    r.widthsMatched>0&&!r.widthsConflicting&&!r.widthsUnknown&&!r.widthsProposed&&
    !survey.findings.some(f=>f.severity==='hold');
  if(widths)proof['unmeasured-width']='All paired cardinal widths now agree in the measured register.';
  return proof;
}
function noteEvidence(text,receipt){
  if(!receipt)return null;
  const widths=receipt.frame.widths;
  const full=widths.includes(320)&&widths.includes(390);
  const changed=receipt.inspections>0&&receipt.returnVerified&&receipt.restoreVerified;
  if(changed&&text==='Confirm changed-state and return handling before acceptance.')
    return 'A confirmed inspection survived the cold reopen and return visit.';
  if(full&&receipt.render){
    if(text==='Integration owns current-reader layout coverage at width 390.'||
       text==='Integration owns current-reader layout coverage at width 320 and 390.')
      return 'Both widths have matching WebGL captures and control checks.';
    if(changed&&text==='Owner visual proof covers scenery only. Integration reconciles actual controls, return and restore evidence before acceptance.')
      return 'The matching visit covered controls, restore and return with an inspection.';
  }
  return null;
}
function classify(input,row,survey,baseline,receipt){
  let evidence,problem;
  try{evidence=readEvidence(input,row,baseline)}catch{problem='refresh-source'}
  const reasons=problem?{}:technical(row,survey);
  const checks=row.holds.filter(k=>k!=='author-review').map(code=>({
    code,status:Object.hasOwn(reasons,code)?'covered':'open',proof:reasons[code]??null
  }));
  const notes=input.prior.holds.map((text,index)=>{
    const proof=!problem&&evidence.review?noteEvidence(text,receipt):null;
    return {index,text,status:proof?'covered':'open',proof};
  });
  const extra=[];
  if(problem)extra.push(problem);
  if(evidence?.review?.sight==='open-room'&&(survey.report.partial||survey.report.single))
    extra.push('confirm-actor-sight');
  if(!problem&&row.authority==='reviewed-study'&&row.kind!=='shell'&&!receipt)
    extra.push('isolated-visit');
  const open=checks.filter(c=>c.status==='open').map(c=>c.code);
  const outstanding=notes.filter(n=>n.status==='open');
  if(outstanding.length||row.holds.includes('author-review')&&!notes.length)open.push('author-review');
  open.push(...extra);
  const status=problem?'stale':open.length?'remaining':'review-decision';
  return {id:row.id,digest:row.digest,kind:row.kind,status,open,checks,notes,
    original:row.holds,decision:input.prior.decision,receipt:problem?null:receipt?.capture??null,
    coveredChecks:checks.length-checks.filter(c=>c.status==='open').length,
    coveredNotes:notes.length-outstanding.length};
}
function collect(stage=liveName()){
  fs.mkdirSync(out,{recursive:true,mode:0o700});
  const assessment=path.join(build,'assessment.json'),buf=fs.readFileSync(assessment);
  const a=JSON.parse(buf),frozen=fs.readFileSync(source),{inputs,register}=JSON.parse(frozen);
  const inventory=C.read(path.join(builder,'5.1/author-status.json'));
  check(a.version===2&&a.rows.length===inputs.length&&a.survey.rows.length===inputs.length&&
    a.rows.every((row,i)=>row.id===inputs[i].id)&&inventory.rows.length===64&&
    new Set(inventory.rows.map(r=>r.id)).size===64&&new Set(inputs.map(x=>x.id)).size===inputs.length);
  const current=path.join(out,'survey-binding.json');
  const pin={source:P.sha(frozen),survey:C.hash(a.survey),program:C.hash(
    ['index','sight'].map(f=>P.sum(require.resolve('../../space/'+f+'.cjs'))))};
  if(!fs.existsSync(current)||!equal(C.read(current),pin)){
    // Only the survey is repeated for an unbound assessment. No re-fit or play.
    check(C.hash(require('../../space/index.cjs').batch(inputs,register))===pin.survey);
    C.atomic(current,pin);
  }
  const {accepted,rejected}=P.available(a.rows,release(stage));
  const rows=inventory.rows.map(b=>{
    const i=inputs.findIndex(x=>x.id===b.id);
    check(i>=0&&inputs[i].prior&&Array.isArray(inputs[i].prior.holds));
    return classify(inputs[i],a.rows[i],a.survey.rows[i],b,accepted.get(b.id));
  });
  const checks=rows.flatMap(r=>r.checks),notes=rows.flatMap(r=>r.notes);
  const summary={rooms:rows.length,status:count(rows.map(r=>r.status)),checks:checks.length,
    coveredChecks:count(checks.filter(c=>c.status==='covered').map(c=>c.code)),
    coveredRooms:rows.filter(r=>r.coveredChecks>0||r.coveredNotes>0).length,
    authorNotes:notes.length,coveredNotes:notes.filter(c=>c.status==='covered').length,
    openNotes:notes.filter(c=>c.status==='open').length,validVisits:rows.filter(r=>r.receipt).length,
    rejectedVisits:rejected.length,work:count(rows.flatMap(r=>r.open))};
  const data={version:1,advisory:true,inputSha256:P.sha(buf),inventorySha256:pin.source,
    summary,rows,rejected};
  check(P.sum(assessment)===data.inputSha256);
  C.atomic(path.join(out,'index.json'),data);
  return data;
}
module.exports={collect,noteEvidence,technical,classify};
if(require.main===module){
  process.umask(0o077);
  console.log(JSON.stringify(collect(process.argv[2]).summary));
}
