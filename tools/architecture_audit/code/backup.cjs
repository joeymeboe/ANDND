// Synthetic legacy writer first, then in-memory V3 projections only. No player or service inputs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),Module=require('node:module');
const digest=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const base='private/architecture-audit/4.1/',ledger=fs.readFileSync(base+'gameplay-v3.jsonl','utf8');
const rows=ledger.trim().split('\n').map(JSON.parse),file=path.resolve('tests/overnight-packs-owner.cjs');
function load(name,code){
 const m=new Module(name);m.filename=name;m.paths=Module._nodeModulePaths(path.dirname(name));require.cache[name]=m;
 m._compile(code,name);m.loaded=true;return m.exports;
}
globalThis.projectRecovery=()=>{
 for(const part of ['host','transfer']){
   const name='campaign/content-packs/'+part+'.cjs',row=rows.find(x=>x.path===name);
   let b=fs.readFileSync(name);assert.equal(digest(b),row.before);
   for(const r of row.ranges.sort((a,b)=>b.start-a.start))b=Buffer.concat([b.subarray(0,r.start),b.subarray(r.end)]);
   assert.equal(digest(b),row.after);load(path.resolve(name),b.toString());
 }
 delete require.cache[path.resolve('campaign/content-packs/owner-backup.cjs')];
};
const src=fs.readFileSync(file,'utf8');assert(src.includes(' const receipt=await owner.run'));
const code=src.replace('const owner=', 'let owner=').replace(' const receipt=await owner.run',` globalThis.projectRecovery();owner=require('../campaign/content-packs/owner-backup.cjs');
 const receipt=await owner.run`).replace('assert.deepEqual(host.handle(peer,choose),before);',`for(const task of ['choose','new','options'])assert.equal(host.handle(peer,{...choose,task}).state,'denied');
assert.deepEqual(host.handle(peer,resume),before);`).replace(' desk=transfer.open(target);'," desk=require('../campaign/content-packs/transfer.cjs').open(target);").replace('run().finally','globalThis.result=run().finally');
load(file,code);
globalThis.result.then(()=>fs.writeFileSync(base+'recovery-probe.json',JSON.stringify({ledger:digest(ledger),fixture:digest(src),passed:true,scope:'Temporary synthetic field only. Original writer seeded. Projected host and transfer on owner backup and restore. Check same view, legacy and original bytes, deny choose and unrelated peer, refuse corrupt policies and missing receipts.'})+'\n'));
