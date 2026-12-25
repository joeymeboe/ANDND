// Disposable desktop controls for long play, Android-style two-generation
// writes and portable restore. Uses only an original map and two local disks.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,disk,area:ferry}=require('./area-lib.cjs');
const map=require('../campaign/square.json');
const encoded=A.pack({format:1,campaign:'sample',area:'quay',revision:1,rules:'5e-2014',title:'Beacon Watch',
 entry:'quay',places:[{id:'quay',name:'Watch post',text:'Reach the lantern deck.'}],
 items:[],people:[],routes:[],events:[],facts:[],clock:null,encounter:{at:'quay',label:'Explore',map}});
const area=A.read(encoded);
const commit=(v,board)=>v.commit(V.update(v.data,{...v.current,board},'board'));
const load=slot=>S.validate(slot.area.encounter.map,slot.board);
const transition=(slot,c)=>S.step(slot.area.encounter.map,slot.board,c);
const copy=x=>JSON.parse(JSON.stringify(x));
const question={kind:'tactic',actorId:'guardian',intent:{kind:'auto'}};
const reply={kind:'tactic',actorId:'hero',intent:{kind:'react',accept:true}};
function start(v){
 const play=P.create(area,{play:V.code(),seed:3});
 const slot={area,play,board:S.create(area.encounter.map,play.seed,'wizard'),draft:''};
 v.commit(V.add(v.data,slot,'board'));
}
test('512 persisted steps, pending spell, clean restore, failed recovery, stale writer and exact next choice',async()=>{
 const origin=disk(),v=V.open(origin),samples=[];
 start(v);
 for(let i=0;i<512;i++){
   const start=performance.now();
   commit(v,transition(v.current,{kind:'step',cell:{q:2,r:i%2?5:4}}));
   samples.push(performance.now()-start);
 }
 const sorted=samples.slice().sort((x,y)=>x-y);
 const p50=sorted[255],p95=sorted[486];
 console.log('Desktop Node · 512 consecutive move + validate + readback, p50',p50.toFixed(2),'ms, p95',p95.toFixed(2),'ms. No device performance claim.');
 commit(v,transition(v.current,{kind:'engage'}));
 commit(v,transition(v.current,question));
 const pending=v.current;
 assert.equal(load(pending).battle.pending.kind,'shield');
 assert.deepEqual(V.open(origin).current.board,pending.board);
 const pass=V.code()+V.code(),raw=await V.backup(pending,pass);
 assert(!raw.includes('Beacon Watch')&&!raw.includes('history'));
 const other=disk(),fresh=V.open(other);
 fresh.commit(V.add(fresh.data,V.fresh(ferry)));
 const unrelated=copy(fresh.current),saved=copy(other.rows);
 const damaged=JSON.parse(raw);
 damaged.data=(damaged.data[0]==='A'?'B':'A')+damaged.data.slice(1);
 await assert.rejects(()=>V.restore(JSON.stringify(damaged),pass,[area]));
 await assert.rejects(()=>V.restore(raw,V.code(),[area]));
 await assert.rejects(()=>V.restore(raw,pass,[ferry]));
 assert.deepEqual(saved,other.rows);
 const restored=await V.restore(raw,pass,[ferry,area]);
 assert.deepEqual(restored.board,pending.board);
 fresh.commit(V.add(fresh.data,restored,'board'));
 const stale=V.open(other),pendingReply=transition(stale.current,reply);
 commit(v,transition(v.current,reply));
 commit(fresh,transition(fresh.current,reply));
 assert.throws(()=>commit(stale,pendingReply));
 const after=V.open(other);
 assert.deepEqual(after.data.slots[0],unrelated);
 assert.deepEqual(after.current,v.current);
 assert.equal(after.current.board.actors.hero.slots[0],pending.board.actors.hero.slots[0]-1);
 assert.equal(after.current.board.revision,515);
 assert.equal(after.current.board.battle.pending,null);
 assert(A.size(JSON.stringify(after.current.board))<250*1024);
 console.log('Snapshot',A.size(JSON.stringify(after.current.board)),'bytes. Encoded backup',A.size(raw),'bytes.');
});
test('interrupted write and a replay mismatch preserve the prior decision',()=>{
 const d=disk(),v=V.open(d);
 start(v);
 assert.throws(()=>commit(v,S.create(area.encounter.map,4,'wizard')));
 assert.throws(()=>commit(v,S.create(area.encounter.map,3,'fighter')));
 commit(v,transition(v.current,{kind:'engage'}));
 const decision=v.current;
 const next=transition(decision,question),bad=copy(next);
 bad.battle.pending.hit.nat=1;
 if(next.battle.pending.hit.nat===1)bad.battle.pending.hit.nat=20;
 assert.throws(()=>commit(v,bad));
 const old=copy(d.rows),write=d.write;
 d.write=(i,prev,text)=>write(i,prev,text.slice(0,-8));
 assert.throws(()=>commit(v,next));
 d.write=write;
 const reopened=V.open(d);
 assert(reopened.recovered);
 assert.deepEqual(reopened.current,decision);
 assert.equal(old.filter((r,i)=>r===d.rows[i]).length,1);
 commit(reopened,transition(reopened.current,question));
 assert.deepEqual(V.open(d).current.board,next);
});
