'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),cp=require('node:child_process');
const dir='private/architecture-audit/5.4/inventory/',hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const criterion=hash(JSON.stringify([17])),results={};
const checks={
 'production-dm-skills41':['16 hero and companion Stealth comparisons, review before rolling, stale refusal and original tool and passive readers'],
 'dm-desktop':['isolated desktop consent and denied external access',3],
 'production-dm-budget':['mock transport, budget and consent failures',7],
 'production-desktop43':['canonical paired desktop, lost acknowledgements, damaged or unsupported records denied'],
 'production-dm-projection43':['18 tactical offers replayed and 14 invalid aims rejected using shared board rules']
};
for(const [key,[reason,count]] of Object.entries(checks)){
 const id='tests/'+key+'.cjs',source=hash(fs.readFileSync(id)),proofFile=dir+'supplement-'+key+'.json';
 const out=fs.mkdtempSync(require('node:os').tmpdir()+'/desktop54-'),file=out+'/stdout',fd=fs.openSync(file,'wx',0o600);
 let run;
 try{
  run=cp.spawnSync(process.execPath,['--no-warnings',id,...(key==='production-dm-skills41'?['--shared']:[])],{stdio:['ignore',fd,'pipe'],encoding:'utf8',env:{PATH:process.env.PATH},timeout:60000});
  run.stdout=fs.readFileSync(file,'utf8');
 }finally{fs.closeSync(fd);fs.unlinkSync(file);fs.rmdirSync(out)}
 assert.equal(run.status,0,key);
 if(count){assert.match(run.stdout,new RegExp('# pass '+count+'\\b'));assert.match(run.stdout,/# fail 0\b/)}
 else assert.match(run.stdout,/PASS/);
 assert.equal(hash(fs.readFileSync(id)),source);
 const b=JSON.stringify({id,criterion,source,observed:reason,verified:true,exit:run.status,stdoutDigest:hash(run.stdout)},null,2)+'\n';
 fs.writeFileSync(proofFile,b);results[id]={status:'passed',criterion,proof:hash(b),proofFile,reason};
}
fs.writeFileSync(dir+'supplemental.json',JSON.stringify(results,null,2)+'\n');console.log(Object.keys(results));
