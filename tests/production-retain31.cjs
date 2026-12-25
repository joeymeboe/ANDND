'use strict';
// Detached, temporary heroes. No output of source details or private data.
const fs=require('node:fs'),a=require('node:assert/strict'),vm=require('node:vm');
const M=require('../campaign/player-migration.cjs');
const names='renderer navigation spell-data spell-practice dm-rules player-content characters party-ledger party combat wolf-rules wolf-duel tactics-map tactics explore bell-save bell-quest area';
const source=names.split(' ').map(f=>fs.readFileSync('game/'+f+'.js','utf8')).join('\n;\n');
const {L,C,Q,P,E,Pack}=vm.runInNewContext(source+'\n;({L:PartyLedger,C:Characters,Q:BellQuest,P:Party,E:Explore,Pack:PlayerContent})',{TextEncoder});
function run(){
  const pack=Pack.read(fs.readFileSync('private/player-content/Pugilist-3.5.json','utf8'));
  const policy={id:'bell',level:5,revision:1,classes:[pack.id,'fighter'],capacity:2,packs:[M.pin(pack)]};
  const target={...policy,revision:2,classes:[pack.id]},library=[pack];
  const draft={...C.defaults(pack.id,pack),kit:'unarmed-dungeon-carpenter-dice',scores:C.options(pack.id).scores[3]};
  const make=seed=>{
    const actor=L.actor(policy,draft,pack);
    const state=E.upgrade(P.upgrade(P.attach(Q.create(null,null,seed),actor)));
    Object.assign(state.actors.hero,{moxie:1,tempHp:4,deep:3,bloodied:0,fatigue:1,hp:26,hitDice:3});
    state.hp=26;
    return state;
  };
  const request={save:M.snapshot(policy,make(33)),target,library,retainClass:true};
  const other={...request,save:M.snapshot(policy,make(34))};
  const sourceCopy=structuredClone(request),neighbor=JSON.stringify(other);
  const review=M.preview(request);
  a.equal(review.retainClass,true);
  a.deepEqual(review.before,review.after);
  a.deepEqual(review.changes,[]);
  a.deepEqual(review.revision,[1,2]);
  a.deepEqual(review.packRevision,[35,35]);
  const txn=M.apply(request,review.review);
  a.deepEqual(txn.save.campaign,target);
  a.equal(txn.save.token,request.save.token);
  a.deepEqual(M.decode(txn.save),M.decode(request.save));
  a.deepEqual(M.rollback(txn,review.review),request.save);
  a.deepEqual(structuredClone(request),sourceCopy);
  a.equal(JSON.stringify(other),neighbor);
  let refused=0;
  const deny=fn=>{a.throws(fn);refused++};
  for(const delta of [
    {retainClass:false},{retainClass:'yes'},{library:[]},{library:[pack,pack]},
    {library:[{...pack,revision:36}]},{target:{...target,id:'another'}},{target:policy},
    {target:{...target,classes:['fighter']}},{target:{...target,packs:[]}},
    {target:{...target,packs:[{...M.pin(pack),digest:'0'.repeat(64)}]}},
    {target:{...target,packs:[{...M.pin(pack),revision:36}]}}
  ])deny(()=>M.preview({...request,...delta}));
  const {retainClass,...implicit}=request;
  deny(()=>M.preview(implicit));
  deny(()=>M.apply(other,review.review));
  deny(()=>M.apply({...request,target:{...target,classes:policy.classes}},review.review));
  deny(()=>M.rollback({...txn,save:{...txn.save,token:other.save.token}},review.review));
  deny(()=>M.snapshot({...policy,packs:[{...M.pin(pack),digest:'0'.repeat(64)}]},make(33)));
  console.log('PASS explicit class retention across two campaign revisions. Unchanged actor, resources, token, neighboring play and exact rollback.');
  console.log('PASS',refused,'denials including a stale review, changed class or policy, absent permission, bad digest, altered token and implicit retention.');
}
try{run()}catch(e){
  console.error('Class retention check failed',e.stack?.split('\n').filter(s=>s.includes('production-retain31.cjs')).slice(0,2));
  process.exitCode=1;
}
