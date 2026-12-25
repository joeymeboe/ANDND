'use strict';
// Diagnostic check and unapproved draft generation only. No service changes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const gate=require('../architecture_audit/guidance/gate.cjs');
const {hash}=require('../architecture_audit/guidance/policy.cjs');
const {version,previous,dir,catalog,required,retained,unchanged,integration}=require('../architecture_audit/guidance/ui-update.cjs');
const root=path.resolve(__dirname,'../..');
function read(name){
 const file=path.resolve(root,name);
 assert(file.startsWith(root+path.sep)&&file===fs.realpathSync(file));
 const stat=fs.lstatSync(file);assert(stat.isFile()&&stat.nlink===1);
 return fs.readFileSync(file);
}
function main(mode,...rest){
 assert(!rest.length&&['check','build'].includes(mode));
 const diagnostic=mode==='check';
 assert.equal(process.env.ANDND_AUDIT_53==='1',diagnostic);
 const assembly=diagnostic?require('../../campaign/offline/release/candidate.cjs').assemble():null;
 const receipt=diagnostic?assembly.receipt:JSON.parse(read(catalog));
 if(diagnostic){
  // Reconstruct the reviewed page in memory to prove the exact scope of the UI delta.
  let prior=assembly.html.replace('ANDND · 0.'+version,'ANDND · 0.'+previous);
  const sources={};
  for(const name of ['minimap.js','combat-overlay.js']){
   const file='game/'+name,current=read(file).toString();
   assert.equal(prior.split(current).length,2,file);
   sources[file]=hash(current);
   prior=prior.replace(current,()=>read(dir+'prior/'+name).toString());
  }
  receipt.ui={prior:hash(prior),sources};
 }
 const {signed,files}=unchanged({root,read},receipt);
 assert.equal(hash(read('ANDND-0.'+previous+'.apk')),signed.apk);
 const html=receipt.artifacts['ANDND-Play.html'];
 assert.notEqual(html,signed.html);
 if(diagnostic){
  fs.writeFileSync(catalog,JSON.stringify(receipt)+'\n',{mode:0o600});
  console.log({files,retained,artifacts:receipt.artifacts});
  return;
 }
 integration(read,receipt.artifacts);
 const plan={scope:'enrolled-'+version,author:'release157, snap158, view157',approved:false,reviewer:null,reason:null,
  predecessor:signed.apk,retained,html,worker:signed.worker,desktop:signed.desktop,
  proofs:Object.fromEntries(required.map(p=>[p,hash(read(p))])),inputs:gate.current()};
 const out=dir+'review/build.draft.json';
 fs.writeFileSync(out,JSON.stringify(plan,null,2)+'\n',{mode:0o600});
 console.log(out,plan.inputs);
}
process.umask(0o077);
main(...process.argv.slice(2));
