'use strict';
// Disposable, local reader 41 only. No service, hardware or external inputs.
const A=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'offline-sync-'));
const dir=path.join(root,'desktop'),phoneDir=path.join(root,'phone');
const Sync=require('../campaign/offline/sync/desktop.cjs'),Phone=require('../campaign/offline/sync/phone.cjs');
const Store=require('../campaign/offline/sync/sqlite.cjs'),Wire=require('../campaign/offline/sync/common.cjs');
const Session=require('../campaign/session-desktop40.cjs'),{Characters:C}=require('../campaign/game-runtime.cjs');
const House=require('../campaign/dm-house43.cjs'),K=C.house43.creator,{zeroTier}=require('../campaign/reply-limits.cjs');
const generation=Wire.hash('isolated worker generation'),id=i=>i.toString(16).padStart(32,'0');
const a=id(1),b=id(2),draft=K.party(K.defaults('fighter'),K.defaults('wizard'));
let store,phone,desktop,normal,engine,largest=0,largestReply=0,block=false;
function boot(){
 store?.close();normal?.close();desktop?.close();
 const dm=House.open();engine=require('../campaign/offline/sync/engine.cjs').bind(dm,generation);
 store=Store.open(phoneDir);
 phone=Phone.open({dm,generation,store:{read:store.read,write(...args){if(block)throw Error('Full');store.write(...args)}}});
 normal=Session.openCampaigns(dir,dm,C.house43);
 desktop=Sync.open({directory:dir,dm,generation});
}
function send(q){
 largest=Math.max(largest,Wire.requestSize(q));
 const result=desktop.handle(q);
 largestReply=Math.max(largestReply,Buffer.byteLength(JSON.stringify({id:id(0),status:'sync',sync:result}))+1);
 return result;
}
const online=q=>normal.handle(q,false,false,zeroTier,false,true,true);
const resume=play=>online({op:'resume',play,width:320});
const create=play=>({op:'new',play,width:320,draft});
function choose(play,verb,n){
 const {stamp,view}=engine.inspect(phone.checkpoint(play));
 return {play,op:'choose',operation:id(n),width:320,stamp,choice:view.actions.find(x=>x.verb===verb).id};
}
function rule(play,n,values){
 const cp=phone.checkpoint(play);
 return {op:'rules',play,operation:id(n),stamp:engine.inspect(cp).stamp,width:320,revision:cp.prefs.revision,values};
}
async function run(){
 boot();
 const fresh=online(create(a)),v=online({op:'choose',play:a,width:320,operation:id(9),stamp:fresh.stamp,
    choice:fresh.actions.find(x=>x.verb==='go').id});
 A(v.pending);A.equal(phone.status(a).state,'unprepared');
 const start=phone.request(a),resp=send(start);
 A.throws(()=>phone.receive(start,{...resp,data:'!'}));A(!phone.checkpoint(a));
 const more=phone.receive(start,resp);boot();if(more)await phone.sync(a,send);
 A.equal(engine.inspect(phone.checkpoint(a)).stamp,v.stamp);
 const answer=choose(a,'confirm',10),initial=store.read(a);
 block=true;A.throws(()=>phone.commit(answer),/Full/);block=false;
 A.equal(store.read(a),initial);
 const first=phone.commit(answer);
 A.equal(first.revision,2);A.equal(phone.commit(answer).digest,first.digest);
 A.throws(()=>phone.commit({...answer,operation:id(11)}));
 const q=phone.request(a),packet=Wire.decode(q.data);
 const bad={...packet,actor:packet.actor==='hero'?'ally':'hero'};
 A.throws(()=>send({...q,...Wire.slice(Wire.encode(bad),0)}));
 A.throws(()=>send({...q,...Wire.slice(Wire.encode({...packet,after:generation}),0)}));
 A.equal(resume(a).revision,1);
 const lost=send(q);A.equal(lost.state,'ack');
 A.throws(()=>phone.receive(q,{...lost,after:generation}));
 const rules=phone.commit(rule(a,12,{fastRun:true}));A.equal(rules.prefs.revision,1);
 boot();A.equal(phone.status(a).pending,2);
 A.deepEqual(send(phone.request(a)),lost);
 A(phone.receive(q,lost));A.equal(phone.status(a).pending,1);
 const r=phone.request(a),ack=send(r);boot();A.deepEqual(send(r),ack);
 const next=phone.commit(choose(a,'switch',13));
 A(phone.receive(r,ack));A.equal(phone.checkpoint(a).digest,next.digest);
 await phone.sync(a,send);boot();
 A.equal(phone.status(a).state,'synced');A.equal(resume(a).actor,'ally');
 A.equal(resume(a).stamp,engine.inspect(phone.checkpoint(a)).stamp);
 const again=resume(a);
 online({op:'choose',play:a,width:320,operation:id(14),stamp:again.stamp,choice:again.actions.find(x=>x.verb==='switch').id});
 await phone.sync(a,send);A.equal(phone.checkpoint(a).revision,4);
 const createB={...create(b),operation:id(15),seed:42};
 const newParty=phone.commit(createB);A.equal(newParty.snapshot.state.play.seed,42);
 phone.commit(choose(b,'go',16));
 const pending=phone.request(b),newAck=send(pending);boot();
 A.deepEqual(send(phone.request(b)),newAck);
 await phone.sync(b,send);A(resume(b).pending);
 const late=phone.request(a),answerLate=send(late);
 const local=phone.commit(choose(a,'switch',17));
 A(phone.receive(late,answerLate));A.equal(phone.checkpoint(a).digest,local.digest);
 const remote=resume(a);
 online({op:'rules',width:320,play:a,operation:id(18),stamp:remote.stamp,revision:remote.rulePreferences.revision,values:{}});
 await phone.sync(a,send);boot();A.equal(phone.status(a).state,'conflict');
 const forks=phone.branches(a);A.equal(forks.common.revision,4);A.equal(forks.remote.prefs.revision,2);
 A.equal(forks.local.digest,local.digest);A.equal(phone.status(b).state,'synced');
 phone.resolve(a,'phone',forks.remote.digest);A.equal(phone.checkpoint(a).digest,local.digest);
 phone.resolve(a,'desktop',forks.remote.digest);boot();A.equal(phone.branches(a).backups[0].local.digest,local.digest);
 A.equal(engine.inspect(phone.checkpoint(a)).stamp,resume(a).stamp);
 const db=new DatabaseSync(path.join(phoneDir,'offline-v2.sqlite3'));
 db.prepare("UPDATE copies SET body='corrupt' WHERE id=? AND slot=0").run(b);db.close();
 boot();A.equal(phone.checkpoint(b).revision,1);
 const wrong=Phone.open({store,dm:House.open(),generation:Wire.hash('other')});
 A.equal(wrong.status(b).state,'incompatible');A.throws(()=>wrong.checkpoint(b));
 for(const key of ['reader','generation','rules'])A.equal(send({...phone.request(b),[key]:Wire.hash('wrong')}).state,'incompatible');
 console.log(JSON.stringify({reader:engine.scope.reader,rules:engine.scope.rules,largest,largestReply,
   firstTransfer:resp.total,finalRevision:resume(a).revision,secondRevision:resume(b).revision,conflictBackups:phone.branches(a).backups.length}));
}
run().catch(e=>{console.error(e.name,e.stack.split('\n').slice(1,7).map(x=>x.slice(0,135)));process.exitCode=1})
 .finally(()=>{store?.close();desktop?.close();normal?.close();fs.rmSync(root,{recursive:true,force:true})});
