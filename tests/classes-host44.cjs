'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'classes44-'));
const current=require('../campaign/session-desktop40.cjs');
const previous=version=>path.resolve(__dirname,'../private/zerotier44/release'+version+'/campaign');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const party=(hero,ally)=>K.party({...K.defaults(hero),name:'Mira'},{...K.defaults(ally),name:'Ari'});
let session,seq=0;
const play='b'.repeat(32),width=320,launch=()=>{session?.close();session=current.openPlaytest(tmp)};
const read=()=>session.handle({play,width,op:'resume'});
const choose=(v,re)=>{
 const action=v.actions.find(x=>re.test(x.label));
 assert.ok(action,'Action not offered '+re);
 return session.handle({play,width,op:'choose',choice:action.id,stamp:v.stamp,operation:(++seq).toString(16).padStart(32,'0')})
};
try{
 launch();
 let v=session.handle({op:'new',play,width,draft:party('tarocchi','pugilist')});
 assert.equal(v.role,'tarocchi');
 assert.ok(!v.advance);
 const at=(re)=>{v=choose(v,re);if(v.pending)v=choose(v,/^Confirm/)};
 const restored=()=>{
   launch();const next=read();
   assert.ok(v.stamp===next.stamp&&v.revision===next.revision&&JSON.stringify(v.actions)===JSON.stringify(next.actions),'Different choices after cold resume');
   v=next;
 };
 const hand=()=>v.actions.filter(x=>/Play or discard/.test(x.label)).length;
 v=choose(v,/Draw 5/);assert.ok(v.pending);restored();
 v=choose(v,/Cancel/);assert.equal(hand(),0);
 at(/Draw 5/);assert.equal(hand(),5);restored();
 at(/Play or discard/);restored();
 const open=v;at(/^Light · Action/);assert.equal(hand(),4);
 assert.throws(()=>choose(open,/^Light · Action/));
 restored();
 at(/Control Ari/);assert.equal(v.role,'pugilist');assert.equal(hand(),0);
 at(/Control Mira/);assert.equal(hand(),4);restored();
 for(const version of [44,45]){
   const old=(version===44?'a':'c').repeat(32);
   const reader=path.join(previous(version),'session-desktop40.cjs');
   if(!fs.existsSync(reader)){
     console.log('Frozen reader 0.'+version+' unavailable on this host');
     continue;
   }
   session.close();
   session=require(reader).openPlaytest(tmp);
   const then=session.handle({op:'new',play:old,width:390,draft:party('fighter','wizard')});
   launch();
   const now=session.handle({op:'resume',play:old,width:390});
   assert.ok(now.stamp===then.stamp&&now.revision===then.revision&&now.role===then.role&&JSON.stringify(now.actions)===JSON.stringify(then.actions),'Old edition changed on resume');
   console.log('Frozen 0.'+version+' reader · disposable older campaign resumed unchanged');
 }
 console.log('House · new class pair, pending/cancel, paid Light, duplicate refusal, seat switch, cold restores');
}finally{session?.close();fs.rmSync(tmp,{force:true,recursive:true})}
