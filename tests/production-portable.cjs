// Password-free one-play transfer. Synthetic vault, real rules and file codec.
'use strict';
const assert=require('node:assert/strict');
const {gzipSync}=require('node:zlib');
const {Area:A,AreaPlay:P,AreaStore:V,area,Square:S,DMTactics:D,disk}=require('./area-lib.cjs');
const limit=2*1024*1024;
const map=require('../campaign/square.json');
const stage=A.read(A.pack({format:1,campaign:'test',area:'beacon',revision:1,rules:'5e-2014',title:'Fixture',
 entry:'yard',places:[{id:'yard',name:'Watch post',text:'Take the stairs.'}],
 items:[],people:[],routes:[],events:[],facts:[],clock:null,encounter:{at:'yard',label:'Explore',map}}));
const pass='generated test passphrase';
async function rejected(raw){
 assert.equal(V.needsPassword(raw),false);
 await assert.rejects(V.restore(raw,undefined,[area]));
}
function envelope(input,encoding='base64'){
 const data=Buffer.from(input).toString('base64');
 return JSON.stringify({backup:3,encoding,data,checksum:A.hash(encoding+'\n'+data)});
}
async function main(){
 const d=disk(),v=V.open(d),neighbor=V.fresh(area),story=V.fresh(area);
 v.commit(V.add(v.data,neighbor));v.commit(V.add(v.data,story));
 v.send(P.request(area,v.current.play,{verb:'consult',text:'I climb'}));
 const saved=v.current,disks=d.rows.slice();
 assert.equal(saved.play.pending.action.verb,'go');
 const raw=await V.backup(saved);
 const doc=JSON.parse(raw);
 assert.deepEqual(Object.keys(doc).sort(),['backup','checksum','data','encoding']);
 assert.equal(doc.backup,3);assert.equal(doc.encoding,'base64');
 assert.equal(V.needsPassword(raw),false);
 const body=JSON.parse(Buffer.from(doc.data,'base64').toString('utf8'));
 assert.equal(body.digest,area.digest);assert(!Object.hasOwn(body,'area'));
 assert(!JSON.stringify(body).includes(neighbor.play.play));
 const restored=await V.restore(raw,undefined,[area]);
 assert.deepEqual(restored,saved);assert.deepEqual(d.rows,disks);
 const empty=disk(),other=V.open(empty);other.commit(V.add(other.data,restored));
 const follow=P.request(area,saved.play,{verb:'confirm'});
 assert.deepEqual(other.send(follow),v.send(follow));
 assert.deepEqual(V.open(d).current,V.open(empty).current);
 assert.deepEqual(V.open(d).data.slots[0],neighbor);
 console.log('PASS one password-free file, one play only, pending choice and identical next decision on a clean profile.');
 const headed=JSON.stringify({...doc,checksum:(doc.checksum[0]==='a'?'b':'a')+doc.checksum.slice(1)});
 for(const bad of [raw.slice(0,-2),headed,raw.replace('"backup":3','"backup":3,"backup":3'),
    JSON.stringify({...doc,data:doc.data.slice(4)}),JSON.stringify({...doc,salt:'wrong'}),
    JSON.stringify({...doc,encoding:'unknown'}),JSON.stringify({...doc,backup:99}),
    '{"backup":1}',JSON.stringify({backup:2,iv:'AA==',salt:'AA==',data:'AA=='}),
    'x'.repeat(limit+1),envelope([0xff]),envelope(gzipSync(Buffer.alloc(limit+1)),'gzip')])
   await rejected(bad);
 await assert.rejects(V.restore(raw,undefined,[stage]),/Missing content/);
 const forged=A.copy(body);forged.play.tick++;
 await assert.rejects(V.restore(envelope(JSON.stringify(forged)),undefined,[area]),/history/);
 console.log('PASS truncation, changed data, bad checksum, unknown format, invalid legacy shape, duplicate field, byte and expansion caps, wrong content and recomputed-checksum forgery rejected.');
 const tactical=V.fresh(stage);
 tactical.play=P.create(stage,{play:V.code(),seed:3});
 tactical.board=S.create(map,3,'wizard');
 for(const action of [{kind:'engage'},{kind:'tactic',actorId:'guardian',intent:{kind:'auto'}}])
   tactical.board=S.step(map,tactical.board,action);
 assert.equal(tactical.board.battle.pending.kind,'shield');
 tactical.tacticalDraft={text:'Cast Shield',pending:true,actor:D.owner(tactical.board),revision:tactical.board.revision};
 const resumed=await V.restore(await V.backup(tactical),undefined,[stage]);
 assert.deepEqual(resumed,tactical);
 const confirm=b=>{
   const ctx={play:b.play.play,actor:D.owner(b.board),revision:b.board.revision};
   const proposal=D.propose(map,b.board,ctx,{text:b.tacticalDraft.text});
   const next=D.resolve(map,b.board,ctx,proposal,true);
   return V.advanceBoard(b,next.board,next.evidence);
 };
 assert.deepEqual(confirm(resumed),confirm(tactical));
 const result=confirm(resumed);
 assert.deepEqual(await V.restore(await V.backup(result),undefined,[stage]),result);
 console.log('PASS pending reaction, tactical draft, exact slot cost, next result and tactical log replay.');
 const dense=V.fresh(area);
 for(let i=0;i<870;i++)dense.play=P.step(area,dense.play,P.request(area,dense.play,{verb:'consult',text:'木'.repeat(300)}));
 const big=await V.backup(dense);
 assert.equal(JSON.parse(big).encoding,'gzip');assert(A.size(big)<limit);
 assert.equal(V.needsPassword(big),false);
 assert.deepEqual(await V.restore(big,undefined,[area]),dense);
 console.log('PASS compressed password-free export under picker limit and complete replay of',dense.play.revision,'multi-byte decisions.');
 for(const [source,version] of [[saved,1],[dense,2]]){
   const legacy=await V.backup(source,pass);
   assert.equal(JSON.parse(legacy).backup,version);
   assert(V.needsPassword(legacy));
   assert(!V.needsPassword(legacy.slice(0,-1)));
   assert(!V.needsPassword(JSON.stringify({...JSON.parse(legacy),data:'!'})));
   await assert.rejects(V.restore(legacy,undefined,[area]));
   await assert.rejects(V.restore(legacy,pass+'x',[area]));
   assert.deepEqual(await V.restore(legacy,pass,[area]),source);
 }
 console.log('PASS original and compressed legacy encrypted files prompt only when structurally valid. Both require the original passphrase.');
}
main().catch(err=>{console.error(err.stack);process.exitCode=1});
