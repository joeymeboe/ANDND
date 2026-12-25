'use strict';
// Run on the disposable output of tools/release/prep-fixture.cjs only.
// No signing, activation, feed submission, or edits to the live project.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {hash}=require('../tools/architecture_audit/guidance/policy.cjs');
const cwd=process.argv[2];
assert(/^\/tmp\/andnd-prep-[A-Za-z0-9]{6}$/.test(cwd)&&cwd===fs.realpathSync(cwd));
const base='private/release162/',feed='private/zerotier44/updates/';
const file=id=>path.join(cwd,id);
const read=id=>fs.readFileSync(file(id));
const plan=JSON.parse(read(base+'plan.json'));
assert(plan.author==='offline-fixture'&&plan.code===162&&JSON.parse(read(plan.backup)).fixture===true);
assert.equal(fs.realpathSync(file('tools/architecture_audit/guidance/trust.json')),file('tools/architecture_audit/guidance/trust.json'));
function write(id,value){
 const bytes=Buffer.isBuffer(value)?value:Buffer.from(JSON.stringify(value));
 if(fs.existsSync(file(id)))assert.deepEqual(read(id),bytes);
 else fs.writeFileSync(file(id),bytes,{mode:0o600,flag:'wx'});
}
const env={...process.env};delete env.ANDND_AUDIT_53;
function node(args,config={}){
 const temp=fs.mkdtempSync(path.join(cwd,'.test-')),out=temp+'/out',fd=fs.openSync(out,'wx');
 try{
  execFileSync(process.execPath,args,{cwd,env,stdio:['ignore',fd,fd],...config});
  return fs.readFileSync(out,'utf8').trim();
 }catch(e){throw Error(e.message+' '+fs.readFileSync(out,'utf8').slice(0,500))}
 finally{fs.closeSync(fd);fs.rmSync(temp,{recursive:true})}
}
const review=(...args)=>node(['tools/release/review.cjs','162',...args]);
const old=read('ANDND-0.161.apk');
assert.equal(hash(old),plan.predecessor);
write(feed+plan.predecessor+'.apk',old);
write(feed+'latest.json',{code:161,version:'0.161',sha256:plan.predecessor,bytes:old.length});
const report=JSON.parse(node(['tests/movement-ownership.cjs','--package'],{env:{...env,ANDND_AUDIT_53:'1'}}));
write(base+'package.json',report);
const proof=base+'fixture.json';
write(proof,{simulation:true});
write(base+'integration.json',{html:report.packaged.html,worker:report.packaged.worker,restored:true,verified:true,
 widths:[320,390],summary:'Disposable rehearsal. Simulated feature assertions only.',proofs:{[proof]:hash(read(proof))}});
assert.equal(review('movement'),'false');
review('build');
const draft=hash(read(base+'review/build.draft.json'));
assert.throws(()=>review('approve-build','0'.repeat(64),'Fixture'),/Changed input/);
assert(!fs.existsSync(file(base+'review/build.json')));
review('approve-build',draft,'Fixture only');
review('verify-build');
node(['tools/release/desktop.cjs','162','--stage']);
const result=JSON.parse(node(['tools/release/desktop.cjs','162','--check']));
assert.equal(result.desktop,JSON.parse(read(base+'desktop/candidate.json')).artifacts.desktop);
assert.throws(()=>review('verify-signed'));
assert(!fs.existsSync(file('ANDND-0.162.apk')));
console.log('PASS temporary copy only. Synthetic feature and recovery. Real package comparison, stale digest rejected, draft approved and verified, staged reader matched',result.files,'files. No signing or selection.');
