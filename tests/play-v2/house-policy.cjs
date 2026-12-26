'use strict';
// Disposable, non-installable bytes. Exercise the real desktop handler, no
// network listener, signing material, native installer or update feed.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const A=require('node:assert/strict'),{createHash}=require('node:crypto');
const {update}=require('../../campaign/zero-updates45.cjs');
const {remembered}=require('../../game/waypoint-tree.js');
const hash=x=>createHash('sha256').update(x).digest('hex');
function status(){
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'house-status-'));
 const dir=path.join(temp,'updates'),data=Buffer.from('test-only update receipt');
 const sha256=hash(data),code=47,file=kind=>path.join(dir,sha256+'.'+kind);
 const current={op:'update',installed:46,installedHash:hash('old')};
 function report(msg,drop=false){
  let received;
  update(temp,{end(line){if(!drop)received=JSON.parse(line)}},'case',msg);
  return received?.status;
 }
 try{
   fs.mkdirSync(dir,{mode:0o700});
   fs.writeFileSync(path.join(dir,'latest.json'),JSON.stringify({bytes:data.length,code,version:'0.47',sha256}),{mode:0o600});
   const stage={...current,staged:code,stagedHash:sha256};
   const install={op:'update',installed:code,installedHash:sha256};
   const verify=kind=>A.deepEqual(JSON.parse(fs.readFileSync(file(kind))),{code,sha256});
   A.equal(report({...stage,stagedHash:current.installedHash}),'invalid');
   A(!fs.existsSync(file('staged')));
   // The install receipt can be lost before dispatch or after a durable
   // desktop write. A normal check with the same bytes repairs either cut.
   for(const [kind,msg] of [['staged',stage],['installed',install]]){
     if(kind==='installed'){
       A.equal(report({...install,installedHash:current.installedHash}),'invalid');
       A(!fs.existsSync(file(kind)));
     }
     A.equal(report({...msg,op:'update-receipt'},true),undefined);
     verify(kind);
     if(kind==='staged')A(!fs.existsSync(file('installed')));
     const id=fs.statSync(file(kind),{bigint:true});
     A.equal(report(msg),'current');verify(kind);
     const saved=fs.statSync(file(kind),{bigint:true});
     A.equal(saved.ino,id.ino);A.equal(saved.mtimeNs,id.mtimeNs);
   }
   A.deepEqual(fs.readdirSync(dir).sort(),[sha256+'.installed',sha256+'.staged','latest.json'].sort());
   return {states:2,badDigests:2,duplicates:0};
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
}
function movement(){
 let refused=0;
 for(const verb of ['go','step']){
  const offer={id:verb,verb},view={actions:[offer],dark:true};
  A(remembered(view,offer));
  const deny=(v,a)=>{A(!remembered(v,a));refused++};
  deny(view,{...offer});deny({...view,actions:[]},offer);
  deny({...view,actions:[offer,{...offer}]},offer);
  for(const key of ['pending','encounter','paused','aiming','outcome','dark'])
    deny({...view,[key]:key!=='dark'},offer);
  for(const prop of ['carry','rollers','exterior','passageKey','threshold']){
   const changed={...offer,[prop]:true};deny({...view,actions:[changed]},changed);
  }
 }
 return {issued:2,refused};
}
if(require.main===module)console.log(JSON.stringify({installer:status(),movement:movement()}));
module.exports={status,movement};
