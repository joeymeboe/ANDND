'use strict';
// Real edition registry, no private play database. Exercise signatures via
// the encrypted transport and never include a projection in an error.
const {isDeepStrictEqual:eq}=require('node:util');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {paired}=require('./production-desktop43.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const journal=require('../campaign/session-journal40.cjs');
const K=C.creator2;
const check=x=>{if(!x)throw Error('Reader comparison held')};
const token=id=>id.toString(16).padStart(32,'0');
let stage='create';
async function run(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-registry-'));
  const dir=path.join(root,'journal');
  let host,send;
  const records=()=>{
    const db=journal.open(dir);
    try{return [1,2].map(id=>db.read(token(id)))}finally{db.close()}
  };
  async function open(preview=false){
    host?.close();
    host=desktop.openCampaigns(dir,preview?require('../campaign/dm-house43.cjs').open():null);
    send=await paired(host);
  }
  const start=(id,draft)=>({op:'new',width:320,play:token(id),draft});
  const resume=id=>({op:'resume',width:320,play:token(id)});
  const deny=q=>{try{host.handle(q)}catch{return true}return false};
  try{
    await open();
    const old=await send(start(1,C.defaults('fighter')));
    const former=await send(start(2,C.creator.party(C.creator.defaults('rogue'),C.creator.defaults('wizard'))));
    const command=start(3,K.party(K.defaults('monk'),K.defaults('cleric')));
    check(deny(command));
    const original=records();
    stage='upgrade';
    await open(true);check(eq(old,await send(resume(1))));check(eq(former,await send(resume(2))));
    const next=await send(command);
    check(next.sheet.creator===2&&next.role==='monk');
    const row=next.actions.find(a=>a.verb==='switch');check(row);
    const choice={op:'choose',play:token(3),width:320,stamp:next.stamp,choice:row.id,operation:token(88)};
    await send(choice,true);await open(true);
    const ally=await send(resume(3));
    check(ally.actor==='ally'&&ally.role==='cleric'&&ally.revision===1&&deny(choice));
    check(eq(original,records()));
    stage='earlier reader';
    await open();check(deny(resume(3))&&eq(old,await send(resume(1)))&&eq(former,await send(resume(2))));
    await open(true);check(eq(ally,await send(resume(3)))&&eq(original,records()));
    console.log('PASS actual registry, 3 editions, two unchanged prior checkpoints, cold switch after loss, held unavailable edition and recovered on return.');
  }finally{host?.close();fs.rmSync(root,{recursive:true,force:true})}
}
run().catch(e=>{
  console.error('HOLD registry',stage,e.stack.match(/production-registry43.cjs:\d+/g)?.slice(-2));process.exitCode=1;
});
