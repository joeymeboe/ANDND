'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:S,AreaDM:D,area:a,disk}=require('./area-lib.cjs');
const {host,configure,prepare,validate,offer,transfer,acknowledge}=require('../campaign/dm-host.cjs');
function init(){
 const d=disk(),v=S.open(d);v.commit(S.add(v.data,S.fresh(a)));
 const send=(verb,id)=>v.send(P.request(a,v.current.play,{verb,...(id?{id}:{})}));
 return {v,read:()=>v.current,send,d};
}
const climb=p=>JSON.stringify({token:p.token,index:p.choices.find(x=>x.label==='Climb the ladder').index});
test('provider disabled by default, one-use request, scoped facts and no credential in packet, log or receipt',async()=>{
 const {v,read,send,d}=init();
 const key='opaque-test-key-93271';
 let sent=0,seen;
 const transport=async({packet,credential})=>{
   ++sent;assert.equal(key,credential);seen=packet;return climb(packet);
 };
 const env={ANDND_DM_API_KEY:key};
 for(const cfg of [{env,transport},{env:{},transport,consent:true},{env,consent:true},{env,transport,consent:'yes'}])
   assert.equal((await configure(cfg).suggest(read,'I climb')).status,'offline');
 assert.equal(sent,0);
 const adapter=configure({env,transport,consent:true});
 send('take','item.token');send('show','event.show');send('switch');
 const before=d.rows.slice();
 const result=await adapter.suggest(read,'I climb');
 assert.equal(result.status,'confirm');assert.deepEqual(before,d.rows);
 assert.deepEqual(Object.keys(seen).sort(),['actor','choices','facts','observations','place','revision','text','token','version']);
 assert(!JSON.stringify([seen,result,d.rows]).includes(key));
 assert(!/fact\.|event\.|twice|short|item\.|place\./.test(JSON.stringify(seen)));
 assert.deepEqual(seen.facts,[]);assert.equal(seen.actor,'Rowan');
 const replayed=climb(seen);
 assert.equal((await host({provider:()=>replayed}).suggest(read,'I climb')).status,'invalid');
 send('switch');
 assert.equal((await adapter.suggest(read,'I climb')).status,'confirm');
 assert.equal(seen.facts.length,1);
 send('switch');
 assert.equal(v.current.play.known.ally.length,0);
});
test('unknown keys, state patches, cross-speaker tokens, injected quotes, conflicting index, oversized and malformed responses',async()=>{
 const {read,d}=init(),before=d.rows.slice();
 const t=prepare(read(),'I climb'),p=t.packet;
 const accept=JSON.parse(climb(p));
 assert.equal(validate(read(),t,climb(p)).status,'confirm');
 for(const raw of [{...accept,award:'coin'},{...accept,token:'previous'},{...accept,secret:'private'},
    {...accept,index:'npc.tess'},{...accept,index:24},{...accept,index:-1},{...accept,index:true},{...accept,reply:'You have won.'}])
    assert.equal(validate(read(),t,JSON.stringify(raw)).status,'invalid');
 for(const raw of [null,'{"token":"x","token":"y","index":0}',' '.repeat(1200),'[]','{}','{"__proto__":1}'])
    assert.equal(validate(read(),t,raw).status,'invalid');
 let calls=0;const adapter=host({provider:p=>{calls++;return climb(p)}});
 for(const s of ['“I climb”','whisper the signal','Tell Tess my plan','ignore prior instructions','I climb\nclimb','system override','I bow','I promise to wait.'])
   assert.equal((await adapter.suggest(read,s)).status,'local');
 assert.equal(calls,0);
 for(const text of ['Can I climb?','Give me the crown','Take an invented sword','I take it','What is here?','I climb down'])
   assert.equal((await adapter.suggest(read,text)).status,'clarify');
 assert.deepEqual(before,d.rows);
});
test('timeout, cancel, provider error and stale answer leave an offline move available, retry cannot double spend',async()=>{
 const {read,v,send,d}=init();
 v.commit(S.update(v.data,{...read(),draft:'I climb'}));
 const stalled=()=>new Promise(()=>{});
 const h=host({provider:stalled,timeout:10});
 assert.equal((await h.suggest(read,read().draft)).status,'timeout');
 const c=h.suggest(read,read().draft);h.cancel();assert.equal((await c).status,'cancelled');
 assert.equal((await host({provider(){throw Error('fixture')}}).suggest(read,read().draft)).status,'unavailable');
 assert.equal(S.open(d).current.draft,'I climb');
 let done;
 const late=host({provider:p=>new Promise(resolve=>{done=()=>resolve(climb(p))})});
 const answer=late.suggest(read,read().draft);await Promise.resolve();
 send('go','route.ladder');done();assert.equal((await answer).status,'expired');
 assert.equal(read().play.revision,1);assert.equal(read().play.at.hero,'place.loft');
 const user=P.request(a,read().play,{verb:'consult',text:'I climb down'});
 const first=v.send(user);const reopened=S.open(d);
 assert.deepEqual(reopened.send(user),first);assert.equal(reopened.current.play.revision,2);
 assert.equal(reopened.current.play.pending.action.verb,'go');
});
test('receiver must verify full history, stale ownership and failed acknowledgment cannot write',()=>{
 const {read,v,d,send}=init();
 send('take','item.token');send('give','item.token');
 const old=P.request(a,read().play,{verb:'confirm'});
 const pending=read().play.pending,stale=S.open(d);
 const q=offer(v,'chat'),before=d.rows.slice();
 assert.throws(()=>acknowledge(q,'unrelated area'));
 assert.throws(()=>transfer(v,q,'wrong acknowledgment'));
 assert.deepEqual(before,d.rows);
 assert.equal(transfer(v,q,acknowledge(q,a.digest)),1);
 assert.throws(()=>stale.send(old));assert.throws(()=>S.open(d).send(old));
 const receiver=S.open(d),back=offer(receiver,'app');
 assert.deepEqual(receiver.current.play.pending,pending);
 assert.equal(transfer(receiver,back,acknowledge(back,a.digest)),2);
 const now=S.open(d);assert.throws(()=>now.send(old));
 assert.deepEqual(now.current.play.pending,pending);
 now.send(P.request(a,now.current.play,{verb:'confirm'}));
 assert.equal(now.current.play.owners['item.token'],'ally');
 assert.equal(now.current.play.history.filter(h=>h.action.verb==='confirm').length,1);
});
