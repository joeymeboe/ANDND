'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {hash,digest,sha}=require('../../campaign/offline/sync/common.cjs');
const gate=require('../architecture_audit/guidance/gate.cjs');
const root=path.resolve(__dirname,'../..');
const names=['ANDND-Play.html','house-worker.js'];
function read(file,pin){
 const p=path.resolve(file);
 assert(p.startsWith(root+path.sep)&&fs.realpathSync(p)===p,file);
 const st=fs.lstatSync(p);assert(st.isFile()&&st.nlink===1,file);
 const raw=fs.readFileSync(p);
 if(pin!==undefined)assert(sha(pin)&&hash(raw)===pin,file+' changed');
 return raw;
}
const json=(...args)=>JSON.parse(read(...args));
function folder(dir){
 const p=path.resolve(dir);
 assert(p.startsWith(root+'/private/')&&fs.realpathSync(path.dirname(p))===path.dirname(p));
 fs.mkdirSync(p,{recursive:true,mode:0o700});
 const st=fs.lstatSync(p);
 assert(st.isDirectory()&&st.uid===process.getuid()&&!(st.mode&0o077),dir);
}
function write(file,data){
 folder(path.dirname(file));
 const tmp=file+'.'+process.pid;
 fs.writeFileSync(tmp,JSON.stringify(data,null,2)+'\n',{mode:0o600,flag:'wx',flush:true});
 fs.renameSync(tmp,file);
}
function baseline(code,apk,pin){
 assert(Number.isSafeInteger(code)&&code>0&&sha(apk));
 const dir='private/release'+code+'/',file='ANDND-0.'+code+'.apk';
 const signed=json(dir+'review/signed.json',pin);
 assert.equal(signed.apk,apk);
 const build=json(dir+'review/build.json',signed.build);
 for(const d of [signed,build]){
  require('../architecture_audit/guidance/release.cjs').decision(d,code);
 }
 assert.equal(build.to,'release'+code+'a');
 const path=dir+'desktop/candidate.json';
 assert(sha(build.proofs[path]));
 const receipt=json(path,build.proofs[path]);
 assert.equal(signed.desktop,digest(receipt.inventory));
 assert.equal(receipt.artifacts.desktop,signed.desktop);
 read(file,apk);
 const assets={};
 for(const [i,key] of ['html','worker'].entries()){
  const name=names[i];
  const bytes=require('node:child_process').execFileSync('unzip',['-p',file,'assets/'+name],
    {stdio:['ignore','pipe','inherit'],maxBuffer:64*1024*1024});
  assert.equal(hash(bytes),signed[key],name);
  assert.equal(build[key],signed[key]);assert.equal(receipt.artifacts[name],signed[key]);
  assets[name]=bytes.toString();
 }
 const worker=assets[names[1]],start=worker.indexOf("(()=>{'use strict';");
 const end=worker.indexOf('\n;\nconst loadingBuild="'+receipt.artifacts.runtime+'"');
 assert(start>=0&&end>start,'Unknown retained runtime format');
 const runtime=worker.slice(start,end);
 assert.equal(hash(runtime),receipt.artifacts.runtime);
 return {receipt,assets,runtime,name:build.to,previous:signed.previous};
}
function context(n,diagnostic=true){
 assert.equal(process.cwd(),root);
 assert(/^[1-9]\d*$/.test(n)&&Number.isSafeInteger(+n));
 const dir='private/release'+n+'/',file=dir+'plan.json';
 const raw=read(file),plan=JSON.parse(raw),stamp=hash(raw);
 const {code,version,prior,from,to,installed,installedSha,predecessor,priorSigned,backup}=plan;
 assert(code===+n&&version==='0.'+n&&prior===code-1&&from==='release'+prior+'a'&&to==='release'+code+'a');
 assert(Number.isSafeInteger(installed)&&installed>0&&installed<=prior&&sha(installedSha)&&sha(predecessor)&&sha(priorSigned));
 assert(backup==='private/recovery-146/barovia'+n+'pre/manifest.json');
 if(diagnostic){
  assert.equal(process.env.ANDND_AUDIT_53,'1');
  assert.equal(json('tools/architecture_audit/guidance/trust.json').enrolledSigned,priorSigned);
  assert.equal(gate.current(),plan.inputs,'Plan inputs changed');
  assert(!fs.existsSync(dir+'review/build.json'),'Already reviewed');
 }
 assert.deepEqual(json('private/zerotier44/updates/'+installedSha+'.installed'),{code:installed,sha256:installedSha});
 const base=baseline(prior,predecessor,priorSigned);
 if(installed===prior-1)assert.equal(installedSha,base.previous);
 if(installed===prior)assert.equal(installedSha,predecessor);
 const skip=installed===prior?base:baseline(installed,installedSha);
 return {dir,plan,stamp,base,skip};
}
function checkDelta(ctx,receipt){
 const delta=json(ctx.dir+'delta.json');
 assert.equal(delta.plan,ctx.stamp);assert.equal(delta.inputs,ctx.plan.inputs);
 assert.deepEqual(receipt.artifacts,delta.artifacts);
 assert.deepEqual(ctx.base.receipt.artifacts,delta.prior);
}
module.exports={read,json,folder,write,baseline,context,checkDelta,names};
