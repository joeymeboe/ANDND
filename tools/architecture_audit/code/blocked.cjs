// Synthetic legacy writer first, then in-memory V4 projections only. No player or service inputs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),Module=require('node:module');
const digest=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const base='private/architecture-audit/4.1/',ledger=fs.readFileSync(base+'gameplay-v4.jsonl','utf8');
const rows=ledger.trim().split('\n').map(JSON.parse),file=path.resolve('tests/overnight-packs-owner.cjs');
function load(name,code){
 const m=new Module(name);m.filename=name;m.paths=Module._nodeModulePaths(path.dirname(name));require.cache[name]=m;
 m._compile(code,name);m.loaded=true;return m.exports;
}
globalThis.projectRecovery=()=>{
 for(const part of ['play','host','transfer','field']){
   const name='campaign/content-packs/'+part+'.cjs',row=rows.find(x=>x.path===name);
   let b=fs.readFileSync(name);assert.equal(digest(b),row.before);
   for(const r of row.ranges.sort((a,b)=>b.start-a.start))b=Buffer.concat([b.subarray(0,r.start),b.subarray(r.end)]);
   assert.equal(digest(b),row.after);load(path.resolve(name),b.toString());
 }
 delete require.cache[path.resolve('campaign/content-packs/owner-backup.cjs')];
};
const src=fs.readFileSync(file,'utf8');assert(src.includes(' const receipt=await owner.run'));
const code=src.replace('const owner=','let   owner=').slice(0,src.indexOf(' assert.equal(receipt.plays'))+`
 const baseline=await owner.restore(generation,dir('control'),receipt,approvals);assert.deepEqual(baseline,receipt);
 const facts={before,original,old,refs,receipt,approvals:[...approvals],permit:desk.permit(id),schema:{revision:1,books:book,playFields:Object.keys(original),snapshotFields:Object.keys(original.snapshot)}};
 fs.writeFileSync('private/architecture-audit/4.1/field-fixture.json',JSON.stringify(facts)+'\\n');
 globalThis.projectRecovery();owner=require('../campaign/content-packs/owner-backup.cjs');
 await assert.rejects(owner.backup(source,dir('bad'),refs),/Field recovery unavailable/);
 await assert.rejects(owner.restore(generation,target,receipt,approvals),/Field recovery unavailable/);
 for(const dest of [target,dir('bad')])assert.equal(fs.existsSync(dest),false);
 const reopened=journal.open(path.join(source,book)); assert.deepEqual(reopened.read(play),original);assert.deepEqual(reopened.read(legacy),old);
 reopened.close();host.close();desk.close();
}
globalThis.result=run().finally(()=>fs.rmSync(root,{recursive:true,force:true}));`;
load(file,code);
globalThis.result.then(()=>fs.writeFileSync(base+'recovery-v4.json',JSON.stringify({ledger:digest(ledger),fixture:digest(src),synthetic:digest(fs.readFileSync(base+'field-fixture.json')),passed:true,scope:'Synthetic only. Seed and restore positive control on unmodified source. Both projected backup and restore refuse historical field play before target creation, original replay and legacy records unchanged. This is a 4.4 blocker.'})+'\n'));
