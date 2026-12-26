'use strict';
// Test real encoded limits separately from the count guard. Running ordinary
// gameplay to the theoretical count would copy ever larger command tapes
// and still could not make that much data fit into a real backup.
const fs=require('node:fs'),path=require('node:path'),{compileFunction}=require('node:vm');
const {isDeepStrictEqual:equal}=require('node:util');
function check(ok){if(!ok)throw Error('Storage comparison held')}
const bytes=x=>Buffer.byteLength(JSON.stringify(x));
function countGuard(get,home,play){
  const A=get('game-runtime').Area,T=get('dm-house-crossings43');
  const count=A.maxHistory,memo=get('offline/sync/common'),wire=memo.maxWire;
  const shortest=bytes({id:'0'.repeat(64)})+1;
  check(count===Math.floor((wire-1)/shortest)&&wire===64*1024*1024);
  check(count*shortest+1<wire&&bytes(play)>wire-(count*shortest+1));
  // Evaluate the exact packaged decision predicate on boundary records.
  // No synthetic history is fed to a reader, writer or campaign.
  const source=fs.readFileSync(path.join(home,'campaign/dm-house43.cjs'),'utf8');
  const start=source.indexOf('function paused(s)'),stop=source.indexOf('function labels(',start);
  check(start>=0&&stop>start);
  const paused=compileFunction(source.slice(start,stop)+';return paused;',['A','T'])(A,T);
  const test=(revision,pending,ending=null)=>paused({...play,revision,pending,ending});
  check(!test(count-2,null)&&test(count-1,null)&&!test(count-1,true));
  check(test(count,null)&&!test(count,null,'complete'));
  return {count,shortest,remainingBytes:wire-count*shortest-1,boundaryPredicates:5};
}
function framed(wire){
  const limit=wire.maxWire,binary=limit/4*3;
  // The two-byte character catches accidental UTF-16 length accounting.
  const payload='é'+'x'.repeat(binary-4);
  check(bytes(payload)===binary);
  const encoded=wire.encode(payload);
  check(encoded.length===limit&&wire.decode(encoded)===payload);
  let refused=false;
  try{wire.encode(payload+'x')}catch{refused=true}
  check(refused);
  return encoded.length;
}
function channel(source,scope,play,raw,size,compression){
  // Rescue records are opaque by design. Keep the original real phone
  // checkpoint intact and adjust only a separate, synthetic archival slot.
  const envelope={v:1,play,records:[raw,'',null,null]};
  const length=size-bytes(envelope);
  check(length>0);
  const records=new Map(),key=k=>JSON.stringify(k);
  records.set(key(play),raw);records.set(key([play,1]),'x'.repeat(length));
  const transaction=(_,fn)=>new Promise(done=>{
    function req(result){const r={result};queueMicrotask(()=>r.onsuccess?.());return r}
    fn({get:k=>req(records.get(key(k))),getKey:k=>req(records.has(key(k))?k:undefined),
      put:(v,k)=>records.set(key(k),v),delete:k=>records.delete(key(k))},done);
  });
  const create=compileFunction(source+';return SnapshotOutbox;',['CompressionStream'])(compression);
  const outbox=create(transaction,scope);
  return {outbox,length,held:()=>records.has(key([play,'rescue-146']))&&
    records.get(key(play))===raw&&!records.has(key([play,'snapshot-1']))};
}
async function capacity({home,tmp,get,ready}){
  const campaign=get('dm-house43'),dm=campaign.open(),C=get('game-runtime').Characters,K=C.house43.creator;
  const draft=K.party(K.defaults('pugilist'),K.defaults('tarocchi'));
  const play='7'.repeat(32),generation=get('offline/pack/read').generation;
  const token=i=>i.toString(16).padStart(32,'0');
  const Store=get('offline/sync/sqlite'),Phone=get('offline/sync/phone');
  const Sync=get('offline/sync/desktop'),wire=get('offline/sync/common');
  const desk=path.join(tmp,'archive'),local=path.join(tmp,'local');
  const source=fs.readFileSync(path.join(home,'campaign/offline/sync/snapshot-worker.js'),'utf8');
  let receiver,store=Store.open(local);
  try{
    const phone=Phone.open({dm,generation,store});
    const cp=phone.commit({op:'new',operation:token(1),play,width:320,seed:7,draft});
    const s=cp.snapshot.state,raw=store.read(play);
    const guards=countGuard(get,home,s.play);
    const choose=(state,verb)=>{
      const v=dm.view(state),action=v.actions.find(a=>a.verb===verb);
      return dm.choose(state,{head:v.head,id:action.id});
    };
    const pending=choose(s,'talk'),yes=choose(pending,'confirm'),no=choose(pending,'cancel');
    check(dm.view(pending).pending&&equal(s.play.members,no.play.members)&&!equal(s.play.members,yes.play.members));
    for(const result of [yes,no]){
      const fresh=campaign.open(),copy=fresh.restore(structuredClone(result),dm.head(result));
      check(equal(dm.view(result),fresh.view(copy))&&!copy.play.awards.stage);
    }
    const scope={generation:cp.generation,revision:cp.reader,rules:cp.rules};
    const limit=wire.maxWire,binary=limit/4*3,base64Bytes=framed(wire);
    check(typeof CompressionStream==='function');
    // The raw JSON ceiling applies before gzip. Without compression the
    // lower binary ceiling must still leave space for base64 framing.
    for(const [size,codec] of [[limit+1,CompressionStream],[binary+1,undefined]]){
      ready();
      const {outbox,held}=channel(source,scope,play,raw,size,codec);
      await outbox.preserve(play);
      let reason;
      try{await outbox.request(play,raw,true)}catch(e){reason=e.message}
      check(reason==='backup-size'&&held()&&store.read(play)===raw&&phone.status(play).pending===1);
    }
    ready();
    const {outbox,length}=channel(source,scope,play,raw,limit,CompressionStream);
    await outbox.preserve(play);
    receiver=Sync.open({directory:desk,dm:campaign.open(),generation});
    let parts=0,last;
    for(;;){
      const q=await outbox.request(play,raw,true);
      if(!q)break;
      check(q.kind==='rescue'&&q.codec==='gzip'&&q.total<=limit&&q.offset===parts*wire.chunk);parts++;
      const response=receiver.handle(q);
      check(response.state==='more'||response.state==='rescued');
      if(response.state==='rescued')last={q,response};
      await outbox.receive(q,response,raw);
    }
    check(last&&parts===Math.ceil(last.q.total/wire.chunk));
    receiver.close();receiver=Sync.open({directory:desk,dm:campaign.open(),generation});
    check(equal(receiver.handle(last.q),last.response));
    const db=new (require('node:sqlite').DatabaseSync)(path.join(desk,'snapshots.sqlite3'),{readOnly:true});
    try{
      const saved=db.prepare('SELECT body,codec FROM rescues WHERE play=?').get(play);
      const decoded=get('offline/sync/snapshots').unpack(saved.body,saved.codec);
      check(bytes(decoded)===limit&&decoded.records[0]===raw&&decoded.records[1].length===length);
    }finally{db.close()}
    check(store.read(play)===raw);
    store.close();store=Store.open(local);
    const resumed=Phone.open({dm:campaign.open(),generation,store});
    let stamp,choice;
    const before=resumed.checkpoint(play,v=>{stamp=v.stamp;choice=v.view.actions.find(a=>a.verb==='switch').id});
    check(before.digest===cp.digest&&resumed.status(play).pending===1);
    const next=resumed.commit({op:'choose',operation:token(2),play,width:390,stamp,choice});
    check(next.revision===1&&next.snapshot.state.play.actor==='ally'&&resumed.status(play).pending===2);
    return {...guards,archiveJsonBytes:limit,base64Bytes,binaryBytes:binary,
      refusedOversizes:3,parts,receiptRetry:true,coldChoices:2,continued:true};
  }finally{store?.close();receiver?.close()}
}
module.exports={capacity};
if(require.main===module){
  process.argv.push('--capacity');
  require('./progression-restart.cjs');
}
