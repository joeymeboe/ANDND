'use strict';
// Synthetic field only. Never opens the private host or enrolls a peer.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {build}=require('./overnight-packs-compat-fixture.cjs');
const journal=require('../campaign/session-journal40.cjs');
const owner=require('../campaign/content-packs/owner-backup.cjs');
const field=require('../campaign/content-packs/field.cjs'),transfer=require('../campaign/content-packs/transfer.cjs');
const R=require('../campaign/content-packs/retention.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'owner-test-'));
const dir=name=>path.join(root,name),source=dir('source'),generation=dir('archive'),target=dir('restore');
const approvals=new Map(),peer='e'.repeat(64),play='1'.repeat(32),legacy='2'.repeat(32),book='content-play-v1';
const resume={op:'content-play',task:'resume',play};
function add(desk,seed,playable=true){
 const {bundle,policy,ids}=build(seed);
 const set=desk.approve(bundle,policy);
 const permit=playable?{reader:field.revision,set:set.digest,campaign:'pilot',enabled:policy.allowed,anchor:'pier',ceiling:2}:null;
 if(permit)desk.authorize(permit);
 approvals.set(set.digest,{policy,permit});
 return {set,ids,pin:permit?R.binding(set,field.configure(set,permit).rules):null};
}
async function run(){
 let desk=transfer.open(source),host=field.open(source,desk);
 const gone=add(desk,66);
 desk.withdraw(gone.set.digest);approvals.delete(gone.set.digest);
 add(desk,77,false);
 const draft=add(desk,44),backup=add(desk,55),a=add(desk,11),id=a.set.digest;
 assert.equal(desk.handle(peer,{op:'content-receipt',set:id,indexDigest:a.set.indexDigest}).state,'installed');
 const begin=host.handle(peer,{op:'content-play',task:'new',play,set:id,draft:{
   actor:'hero',spell:a.ids.spell,cls:a.ids.class,skills:['Insight','Medicine'],background:a.ids.background}});
 assert.equal(begin.state,'ok');
 const choose={op:'content-play',task:'choose',play,stamp:begin.view.stamp,
   choice:begin.view.actions.find(a=>a.label.startsWith('Enter ')).id,operation:'f'.repeat(32)};
 const before=host.handle(peer,choose);
 assert.ok(before.view?.map&&before.view.sheet.cls===a.ids.class);
 const store=journal.open(path.join(source,book));
 const old=store.create(legacy,{legacy:true}),original=store.read(play);
 store.close();
 const b=add(desk,22).set.digest,c=add(desk,33).set.digest;
 desk.activate(c);
 assert.equal(desk.previous(),b);
 const refs={drafts:[draft.pin],backups:[backup.pin]};
 const write=(name,value)=>fs.writeFileSync(dir(name),JSON.stringify(value),{flag:'wx',mode:0o600});
 write('refs',refs);write('policy',Object.fromEntries(approvals));
 const receipt=await owner.run(['backup',source,generation,dir('refs'),dir('receipt')]);
 assert.deepEqual(receipt.refs,refs);
 assert.equal(receipt.plays,2);assert.equal(receipt.legacy,1);
 assert.equal(receipt.sets.length,6);assert.equal(receipt.objects,24);assert.equal(receipt.manifests,24);
 assert.equal(receipt.pins.length,3);
 assert.deepEqual(host.handle(peer,resume),before);
 host.close();desk.close();
 // Simulate loss of the source cache with no operator data in this fixture.
 fs.rmSync(source,{recursive:true});
 const reject=async(recv,trust)=>{
   await assert.rejects(owner.restore(generation,target,recv,trust));
   assert.ok(!fs.existsSync(target));
 };
 await reject(null,approvals);
 const incomplete=new Map(approvals);incomplete.delete(draft.set.digest);
 await reject(receipt,incomplete);
 const changed=structuredClone(approvals);changed.get(id).permit.ceiling=1;
 await reject(receipt,changed);
 const archive=path.join(generation,'offers.sqlite'),good=fs.readFileSync(archive);
 const damage=sql=>{
   const db=new DatabaseSync(archive);
   try{db.exec(sql)}finally{db.close()}
 };
 damage("DELETE FROM packs WHERE id='"+id+"'");
 await reject(receipt,approvals);
 fs.writeFileSync(archive,good);
 const restored=await owner.run(['restore',generation,target,dir('policy'),dir('receipt')]);
 assert.deepEqual(restored,receipt);
 await assert.rejects(owner.restore(generation,target,receipt,approvals));
 desk=transfer.open(target);host=field.open(target,desk);
 assert.equal(desk.current(),c);assert.equal(desk.previous(),b);
 assert.throws(()=>desk.rollback(c,id));
 assert.equal(desk.current(),c);
 assert.equal(desk.rollback(c,b).digest,b);assert.equal(desk.previous(),c);
 assert.throws(()=>desk.rollback(c,b));
 assert.deepEqual(host.handle(peer,resume),before);
 assert.deepEqual(host.handle(peer,choose),before);
 assert.equal(host.handle('b'.repeat(64),resume).state,'missing');
 assert.throws(()=>add(desk,66));
 const reopened=journal.open(path.join(target,book));
 assert.deepEqual(reopened.read(play),original);assert.deepEqual(reopened.read(legacy),old);
 reopened.close();host.close();desk.close();
 const fail=async r=>{
   await assert.rejects(owner.backup(target,dir('bad'),r));
   assert.ok(!fs.existsSync(dir('bad')));
 };
 await fail({drafts:[{...draft.pin,reader:'9'.repeat(64)}],backups:[]});
 const db=new DatabaseSync(path.join(target,'offers.sqlite'));
 db.exec('DELETE FROM receipts');db.close();
 await fail(refs);
 const final=journal.open(path.join(target,book));
 assert.deepEqual(final.read(play),original);final.close();
 console.log(JSON.stringify({sets:receipt.sets.length,objects:receipt.objects,manifests:receipt.manifests,
   legacy:receipt.legacy,plays:receipt.plays,recovered:receipt.recovered,journal:receipt.digests[book+'/sessions.sqlite3']}));
}
run().finally(()=>fs.rmSync(root,{recursive:true,force:true}));
