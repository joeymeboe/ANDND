// Hand-authored reference graph checked against both route selection and portable saves.
'use strict';
const assert=require('node:assert/strict');
const {area:a}=require('./room-layout.cjs');
const {Area:A,AreaPlay:P,AreaStore:S}=require('../campaign/game-runtime.cjs');
const start=()=>P.create(a,{play:'3'.repeat(24),seed:99,rng:2});
const hash=x=>A.hash(A.canonical(x));
const take=(s,verb,id)=>P.step(a,s,P.request(a,s,id?{verb,id}:{verb}));
const ids=['north.climb','south.path','link.1','link.2'];
const expected={
 'north.start':{'north.climb':'north.loft','link.1':'south.start'},
 'north.loft':{'north.climb':'north.start','link.2':'south.porch'},
 'south.start':{'south.path':'south.porch','link.1':'north.start'},
 'south.porch':{'south.path':'south.start'}
};
if(process.argv.includes('--compiler-only')){
  const cold=A.read(A.canonical(a));
  const actual=Object.fromEntries(cold.places.map(p=>[p.id,{}]));
  for(const row of cold.routes){
    actual[row.from][row.id]=row.to;
    if(row.back)actual[row.to][row.id]=row.from;
  }
  assert.deepEqual(actual,expected);
  assert.deepEqual(cold.routes.find(r=>r.id==='link.1').needs,['north.found']);
  const leg=id=>cold.journey.legs.find(r=>r.route===id);
  assert.equal(leg('link.2').fare,'north.ticket');
  assert.equal(A.seconds(leg('link.2')),45);
  assert.equal(A.seconds(leg('link.1')),120);
  console.log('Compiled seven directions and nine excluded pairs. No movement, payment or restore claim.');
}else{
const begin=take(take(start(),'inspect','north.watch'),'take','north.ticket');
const saved=async(s,kind)=>{
  const slot={area:a,play:s,board:null,draft:''};
  const bytes=await S.backup(slot),before=hash(slot);
  await assert.rejects(()=>S.restore(bytes,undefined,[]));assert.equal(hash(slot),before);
  const b=await S.restore(bytes,undefined,[a]);
  assert.deepEqual(P.options(a,b.play),P.options(a,s));assert.deepEqual(b,slot);
  console.log('RESTORED',kind,s.elapsed,b.play.at.hero,hash(b.play));
  return b.play;
};
(async()=>{
 let checked=0,refused=0;
 const visit=async(s,id)=>{
   const from=s.at.hero,before=hash(s),to=expected[from][id];
   if(!to){assert.throws(()=>take(s,'go',id));assert.equal(hash(s),before);refused++;return}
   let next=take(s,'go',id);
   if(next.pending){
     const undo=take(next,'cancel');
     assert.deepEqual(undo.owners,s.owners);assert.equal(undo.elapsed,s.elapsed);assert.deepEqual(undo.at,s.at);
     next=take(next,'confirm');
   }
   if(next.trip)next=take(await saved(next,'halfway'),'resume',id);
   assert.equal(next.at.hero,to);assert.equal(hash(s),before);
   const dt=next.elapsed-s.elapsed;
   assert.equal(dt,id==='link.1'?120:id==='link.2'?45:0);
   if(id==='link.2')assert.equal(next.owners['north.ticket'],null);
   else assert.deepEqual(next.owners,s.owners);
   checked++;
   console.log('EDGE',from,id,'expected',to,'actual',next.at.hero,'seconds',dt);
   return saved(next,to==='north.start'?'return':'boundary');
 };
 assert.throws(()=>take(start(),'go','link.1'));
 const stack=[begin],seen=new Set();
 while(stack.length){
   const s=stack.shift();
   if(seen.has(s.at.hero))continue;
   seen.add(s.at.hero);
   for(const id of ids){const next=await visit(s,id);if(next)stack.push(next)}
 }
 assert.equal(checked,7);assert.equal(refused,9);assert.equal(seen.size,4);
 console.log('PASS 7 directed edges, 9 invalid crossings, discovery gate, one-way fare, checked all resumable decisions and original state.');
})().catch(e=>{console.error(e);process.exitCode=1});
}
