'use strict';
// Reconstruct only the approved test resources. No service configuration,
// enrolled keys, backups, player directories or production journal access.
const fs=require('node:fs'),p=require('node:path'),A=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {hash,digest}=require('../../campaign/offline/sync/common.cjs');
const root=p.resolve(__dirname,'../..');
const standard=174;
function pinned(code=standard){
 A(Number.isSafeInteger(code)&&code>=174);
 const read=file=>{
  const f=p.resolve(root,file);
  A(f.startsWith(root+'/')&&fs.realpathSync(f)===f&&fs.statSync(f).isFile());
  return fs.readFileSync(f);
 };
 const receipt=name=>JSON.parse(read('private/release'+code+'/'+name+'.json'));
 const signed=receipt('review/signed'),{inventory,artifacts}=receipt('desktop/candidate');
 A(signed.approved&&signed.scope==='enrolled-'+code);
 A.equal(signed.desktop,digest(inventory));A.equal(artifacts.desktop,signed.desktop);
 const apk='ANDND-0.'+code+'.apk',archive=read(apk);
 A.equal(hash(archive),signed.apk);
 const html='ANDND-Play.html',worker='house-worker.js',assets={};
 for(const [id,label] of [[html,'html'],[worker,'worker']]){
  const data=execFileSync('unzip',['-p',p.join(root,apk),'assets/'+id],{maxBuffer:32*1024*1024});
  A.equal(hash(data),signed[label]);A.equal(signed[label],artifacts[id]);assets[id]=data;
 }
 const desktop=new Map();
 for(const [id,sha] of Object.entries(inventory)){
  A(/^(game|campaign)\/(?:[\w-]+\/)*[\w-]+\.(js|cjs|json|bin)$/.test(id),id);
  const b=read('private/zerotier44/release'+code+'a/'+id);
  A.equal(hash(b),sha);desktop.set(id,b);
 }
 return {assets,desktop,receipt:{artifacts,code,apk:signed.apk,packageBytes:archive.length,
    htmlBytes:assets[html].length,workerBytes:assets[worker].length,files:desktop.size}};
}
function prepare(code){
 const {assets,desktop,receipt}=pinned(code);
 const base=fs.mkdtempSync('/tmp/andnd-native54-');
 try{
  const put=(id,v)=>{const file=p.join(base,id);fs.mkdirSync(p.dirname(file),{recursive:true,mode:0o700});fs.writeFileSync(file,v,{flag:'wx',mode:0o600})};
  for(const [id,v] of Object.entries(assets))put('assets/'+id,v);
  put('assets/ANDND-DIAGNOSTIC','Isolated emulator fixture only');
  for(const [id,v] of desktop)put('isolated/desktop/'+id,v);
  put('inputs.json',JSON.stringify(receipt));
  return base;
 }catch(e){fs.rmSync(base,{recursive:true,force:true});throw e}
}
if(require.main===module){
 const code=process.env.ANDND_HOUSE_REVIEWED_CODE??String(standard);
 A(/^[1-9]\d{2,5}$/.test(code));
 console.log(prepare(Number(code)));
}
module.exports={pinned,prepare,standard};
