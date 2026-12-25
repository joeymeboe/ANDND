// Disposable disks exercise the same journal payloads as the tactical UI.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,DMTactics:D,disk}=require('./area-lib.cjs');
const map=require('../campaign/square.json');
const area=A.read(A.pack({format:1,campaign:'test',area:'beacon',revision:1,rules:'5e-2014',title:'Fixture',
 entry:'yard',places:[{id:'yard',name:'Watch post',text:'Take the stairs.'}],
 items:[],people:[],routes:[],events:[],facts:[],clock:null,encounter:{at:'yard',label:'Explore',map}}));
const ctx=b=>({actor:D.owner(b.board),revision:b.board.revision,play:b.play.play});
const init=d=>{
 const v=V.open(d),play=P.create(area,{play:V.code(),seed:3}),board=S.create(map,play.seed,'wizard');
 v.commit(V.add(v.data,{area,play,board,draft:''},'board'));return v;
};
const update=(v,b)=>v.commit(V.update(v.data,b,'board'));
const tap=(v,command)=>{
 const old=v.current;
 update(v,V.advanceBoard(old,S.step(map,old.board,command)));
};
function draft(v,text,pending=true){
 const b=v.current,{actor,revision}=ctx(b);
 update(v,{...b,tacticalDraft:{text,pending,actor,revision}});
}
function resolve(b){
 const input={text:b.tacticalDraft.text},proposal=D.propose(map,b.board,ctx(b),input);
 assert.equal(proposal.kind,'proposal');
 return D.resolve(map,b.board,ctx(b),proposal,true);
}
function accept(v){
 const b=v.current,next=resolve(b);
 update(v,V.advanceBoard(b,next.board,next.evidence));
}
function shield(v){
 tap(v,{kind:'engage'});
 tap(v,{kind:'tactic',actorId:'guardian',intent:{kind:'auto'}});
 assert.equal(v.current.board.battle.pending.kind,'shield');
 draft(v,'Cast Shield');
}
test('encrypted backup and fork retain the exact pending input, tactical decisions and next draw',async()=>{
 const d=disk(),v=init(d);shield(v);accept(v);
 const line=' I attack the Dire wolf! ';
 draft(v,line,false);assert.deepEqual(V.open(d).current,v.current);
 draft(v,line);
 const source=V.open(d).current;
 const pass=V.code()+V.code(),raw=await V.backup(source,pass);
 assert(!raw.includes(line)&&!raw.includes('tacticalLog'));
 const restored=await V.restore(raw,pass,[area]);
 assert.deepEqual(restored,source);
 const fork=V.fork(restored);
 assert.notEqual(fork.play.play,source.play.play);
 assert.deepEqual(fork.board,source.board);
 assert.deepEqual(fork.tacticalDraft,source.tacticalDraft);
 assert.notEqual(fork.tacticalLog[0].request,source.tacticalLog[0].request);
 assert.deepEqual(fork.tacticalLog[0].input,source.tacticalLog[0].input);
 const other=disk(),fresh=V.open(other);
 fresh.commit(V.add(fresh.data,restored,'board'));
 fresh.commit(V.add(fresh.data,fork,'board'));
 accept(v);accept(fresh);
 const saved=V.open(other);
 assert.deepEqual(saved.data.slots[0],source);
 assert.deepEqual(saved.current.board,v.current.board);
 assert.deepEqual(saved.current.board.battle.rolls,v.current.board.battle.rolls);
 assert.deepEqual(saved.current.tacticalLog.map(e=>e.input.text),['Cast Shield',line]);
 assert.notEqual(saved.current.tacticalLog[1].request,v.current.tacticalLog[1].request);
 assert.equal(saved.current.tacticalDraft,null);
 V.inspect(saved.current,true);
});
test('lost acknowledgement and torn write each recover the right side of confirmation',()=>{
 for(const complete of [false,true]){
   const d=disk(),v=init(d);shield(v);
   const old=v.current,expected=resolve(old),stale=V.open(d);
   const write=d.write;
   d.write=(i,before,bytes)=>{
     write(i,before,complete?bytes:bytes.slice(0,-7));
     throw Error('Simulated disconnect');
   };
   assert.throws(()=>accept(v));
   d.write=write;
   const cold=V.open(d);
   assert.equal(cold.recovered,!complete);
   if(!complete){
     assert.deepEqual(cold.current,old);
     accept(cold);
   }
   const current=V.open(d).current;
   assert.throws(()=>accept(stale));
   assert.equal(current.tacticalLog.length,1);
   assert.equal(current.board.actors.hero.slots[0],old.board.actors.hero.slots[0]-1);
   assert.deepEqual(current.board,expected.board);
   assert.throws(()=>V.advanceBoard(current,expected.board,expected.evidence));
   assert.deepEqual(V.open(d).current,current);
 }
});
test('writer and portable replay reject a changed owner, text, draw count or command',()=>{
 const d=disk(),v=init(d);shield(v);
 const old=v.current,{board,evidence}=resolve(old);
 for(const field of [{actor:'ally'},{revision:0},{request:'stale'},{input:{text:'Cast Shield!'}},
     {receipt:{...evidence.receipt,draws:999}},{receipt:{...evidence.receipt,commands:'fake'}}]){
   const bad={...evidence,...field};
   assert.throws(()=>V.advanceBoard(old,board,bad));
   assert.throws(()=>V.inspect({...old,board,tacticalDraft:null,tacticalLog:[bad]},true));
 }
 assert.throws(()=>V.inspect({...old,tacticalDraft:{...old.tacticalDraft,actor:'ally'}},true));
 assert.deepEqual(V.open(d).current,old);
 accept(v);
 const changed=A.copy(v.current);
 changed.board.history.at(-1).intent.accept=false;
 assert.throws(()=>V.inspect(changed,true));
 assert.deepEqual(V.open(d).current,v.current);
});
