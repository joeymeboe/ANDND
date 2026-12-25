'use strict';
// Local offline integration fixture. Only audited authoring inputs, previously
// approved artifacts and synthetic evidence are copied. No live service state.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {json,read,baseline}=require('./prep-common.cjs');
const {hash}=require('../../campaign/offline/sync/common.cjs');
const {verify}=require('./desktop.cjs');
process.umask(0o077);
const cwd=fs.mkdtempSync('/tmp/andnd-prep-');
console.log(cwd);
function put(file,b){
 const out=path.join(cwd,file);
 assert(out.startsWith(cwd+'/'));
 fs.mkdirSync(path.dirname(out),{recursive:true});
 fs.writeFileSync(out,b,{mode:0o600,flag:'wx'});
}
const copy=file=>put(file,read(file));
function tree(dir){
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  if(['.git','__pycache__','node_modules'].includes(e.name))continue;
  const file=dir+'/'+e.name;
  if(e.isDirectory())tree(file);
  else copy(file);
 }
}
const manifest='android/AndroidManifest.xml',old=read(manifest).toString();
const prior=Number(old.match(/versionCode="(\d+)"/)[1]);
assert(Number.isSafeInteger(prior)&&prior>=161);
const code=prior+1,installed=prior-1,release='private/release'+code+'/';
const plan={code,prior,installed,version:'0.'+code,from:'release'+prior+'a',to:'release'+code+'a',author:'offline-fixture',
 priorSigned:json('tools/architecture_audit/guidance/trust.json').enrolledSigned,
 predecessor:hash(read('ANDND-0.'+prior+'.apk')),installedSha:hash(read('ANDND-0.'+installed+'.apk')),
 backup:'private/recovery-146/barovia'+code+'pre/manifest.json'};
for(const n of [prior,installed]){
 const source=baseline(n,n===prior?plan.predecessor:plan.installedSha,n===prior?plan.priorSigned:undefined);
 const dir='private/zerotier44/'+source.name;
 verify(path.resolve(dir),source.receipt,source.receipt.artifacts.desktop);
 tree(dir);
 copy('ANDND-0.'+n+'.apk');
 for(const file of ['review/build.json','review/signed.json','desktop/candidate.json','desktop/check.json','delta.json'])copy('private/release'+n+'/'+file);
}
for(const dir of ['campaign','game','android','tests','tools/handoffs','tools/architecture_audit','tools/release'])tree(dir);
copy('release');
for(const name of ['format','read'])copy('private/zerotier44/release153a/campaign/offline/pack/'+name+'.cjs');
if(prior===161)copy('private/release-pipeline/baseline/161.json');
for(const file of ['5.1/contracts.json','5.3/inventory/prior.json','5.4/code/bell-requirements.json','5.4/ui/supplement.json',
 '5.4/inventory/failed-write.json','5.3/inventory/backlog.json','5.4/checkpoint.json','5.4/journey-current/comparison.json'])
 copy('private/architecture-audit/'+file);
// Copy only files consumed by the pack producer, without following links.
const original=fs.readFileSync,inputs=new Set();
fs.readFileSync=function(file,...rest){
 const name=path.relative(process.cwd(),file);
 if(name.startsWith('private/')){
  assert(/^private\/(campaigns\/(production-source\/house|production-maps|stage5)|mapmaking\/v2\/live)\//.test(name),name);
  inputs.add(name);
 }
 return original.call(fs,file,...rest);
};
try{require('../../campaign/offline/pack/index.cjs').compile()}finally{fs.readFileSync=original}
for(const file of inputs)copy(file);
put(release+'manifest.before',old);
fs.writeFileSync(path.join(cwd,manifest),old.replace('versionCode="'+prior+'"','versionCode="'+code+'"')
 .replace('versionName="0.'+prior+'"','versionName="0.'+code+'"'));
put(plan.backup,JSON.stringify({fixture:true}));
put('private/zerotier44/updates/'+plan.installedSha+'.installed',JSON.stringify({code:installed,sha256:plan.installedSha}));
const env={...process.env,ANDND_AUDIT_53:'1'};
execFileSync(process.execPath,['-e',"require('node:fs').writeFileSync('fingerprint.txt',require('./tools/architecture_audit/guidance/gate.cjs').current())"],{cwd,env,stdio:'inherit'});
plan.inputs=fs.readFileSync(path.join(cwd,'fingerprint.txt'),'utf8');
put(release+'plan.json',JSON.stringify(plan));
for(const name of ['delta','desktop','save'])execFileSync(process.execPath,['tools/release/'+name+'.cjs',String(code)],{cwd,env,stdio:'inherit'});
