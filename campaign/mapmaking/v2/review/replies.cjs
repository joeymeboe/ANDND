'use strict';
// Render lightweight review forms from an immutable local job. Reviewers
// supply every judgment. The program supplies the lengthy evidence keys.
const fs=require('node:fs'),path=require('node:path');
const C=require('../release/catalog.cjs'),P=require('./reconcile/proof.cjs');
const out=path.join(P.base,'review'),visual=path.join(out,'visual');
const check=ok=>{if(!ok)throw Error('Unbound, incomplete or invalid visual response')};
function getJob(sha){
  check(/^[0-9a-f]{64}$/.test(sha));
  const file=path.join(visual,'manifests',sha+'.json');
  check(P.sum(file)===sha);
  return C.read(file);
}
function form(sha){
  const job=getJob(sha);
  return {jobSha256:sha,issueCodes:job.issueCodes,rows:job.rows.map(r=>({
    id:r.id,sheet:r.sheet.path,view:r.scope.kind,verdict:null
  }))};
}
function packet({jobSha256,rows}){
  const job=getJob(jobSha256);
  check(Array.isArray(rows)&&rows.length===job.rows.length);
  return {version:1,jobSha256,rows:rows.map(({id,sheet,verdict},i)=>{
    const row=job.rows[i];
    check(id===row.id&&sheet===row.sheet.path&&
      P.sum(path.resolve(P.base,'../../..',sheet))===row.sheet.sha256);
    if(verdict==='clear')return {id,scopeSha256:row.scopeSha256,status:'clear',findings:[]};
    check(Array.isArray(verdict)&&verdict.length>0&&verdict.length<=8);
    const findings=verdict.map(({tile,code,note})=>{
      const image=row.scope.images.find(t=>t.tile===tile);
      check(image&&job.issueCodes.includes(code)&&typeof note==='string'&&note.trim()&&note.length<=400&&!/[\x00-\x1f]/.test(note));
      return {imageSha256:image.sha256,code,note};
    });
    return {id,scopeSha256:row.scopeSha256,status:'escalate',findings};
  })};
}
function templates(){
  const jobs=C.read(path.join(visual,'queue.json')).jobs;
  const dir=path.join(out,'assignments',C.hash(jobs.map(j=>j.sha256)));
  if(!jobs.length)return {jobs:0};
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  jobs.forEach((j,i)=>{
    const file=path.join(dir,String(i+1).padStart(3,'0')+'.json');
    if(!fs.existsSync(file))C.atomic(file,form(j.sha256));
  });
  return {jobs:jobs.length,directory:path.relative(path.resolve(P.base,'../../..'),dir)};
}
function pack(dir){
  const forms=fs.readdirSync(dir).filter(f=>/^\d+\.json$/.test(f)).sort().map(f=>C.read(path.join(dir,f)));
  check(forms.length>0&&new Set(forms.map(x=>x.jobSha256)).size===forms.length);
  const records=forms.map(packet);
  const dest=path.join(out,'replies',C.hash(records));
  fs.mkdirSync(dest,{recursive:true,mode:0o700});
  for(const row of records)C.atomic(path.join(dest,row.jobSha256+'.json'),row);
  return path.relative(path.resolve(P.base,'../../..'),dest);
}
module.exports={form,packet,templates,pack};
if(require.main===module){
  process.umask(0o077);
  if(process.argv[2]==='templates')console.log(templates());
  else if(process.argv[2]==='pack')console.log(pack(process.argv[3]));
  else throw Error('Use templates or pack DIRECTORY');
}
