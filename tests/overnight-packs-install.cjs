'use strict';
// Public definitions only. The host below records exactly which content
// operations the client made. No native transfer, account or device.
const assert=require('node:assert/strict');
const {Area:A}=require('../campaign/game-runtime.cjs');
const {build}=require('./overnight-packs-compat-fixture.cjs');
const {resolve}=require('../campaign/content-packs/compat.cjs');
const install=require('../game/content-packs/install.js');
const root='andnd.content.v1';
function pack(revision){
  const {bundle,policy}=build(1,{revision});
  const {digest:set,indexDigest,index,publicObjects}=resolve(bundle,policy);
  return {set,ticket:{campaign:'pilot',set,indexDigest},index:A.canonical(index),publicObjects};
}
const one=pack(1),two=pack(2),three=pack(3);
function fixture(){
  const memory=new Map([['existing-bookmark','unchanged']]);
  const storage={
    getItem:k=>memory.get(k)??null,removeItem:k=>memory.delete(k),
    setItem(k,v){memory.set(k,v)}
  };
  const log=[],approved=new Map(),host={offer:one,log,revoked:new Set()};
  async function exchange(q){
    log.push(q);
    const {offer:p,revoked}=host;
    if(host.intercept){
      const override=host.intercept(q);
      if(override)return override;
    }
    if(q.op==='content-index')return p?{state:'offer',ticket:p.ticket,index:p.index}:{state:'empty'};
    const {set,digest,offset,indexDigest}=q;
    if(revoked.has(set))return {state:'stale'};
    if(q.op==='content-read'){
      if(p?.set!==set)return {state:'stale'};
      const data=Buffer.from(p.publicObjects[digest]).subarray(offset,offset+51).toString('base64');
      return {state:'chunk',set,digest,offset,data};
    }
    assert(['content-receipt','content-status'].includes(q.op));
    if(approved.get(set)!==indexDigest&&(set!==p?.set||indexDigest!==p.ticket.indexDigest))
      return {state:'stale'};
    if(q.op==='content-receipt'){
      approved.set(set,indexDigest);
      if(host.drop)throw Error('lost acknowledgment');
    }
    return {state:approved.has(set)?'installed':'pending',set,indexDigest};
  }
  const cold=()=>install(A,{storage,exchange});
  async function put(p){
    host.offer=p;
    const app=cold(),offer=await app.check();
    const result=await app.install(offer);
    assert.equal(result.digest,p.set);
    assert.equal(install(A,{storage}).read().digest,p.set);
  }
  return {host,cold,storage,memory,put};
}
async function run(){
  const {host,cold,storage,memory,put}=fixture();
  assert.equal(cold().read(),null);
  assert.equal(cold().previous(),null);
  await assert.rejects(install(A,{storage}).check(),{code:'offline'});
  host.offer=null;
  assert.equal((await cold().check()).state,'empty');
  await put(one);
  const activeKey=[...memory.keys()].find(k=>k.includes(one.set)),first=memory.get(activeKey);
  host.offer=two;
  let app=cold(),offer=await app.check();
  await assert.rejects(app.install({...offer}),{code:'stale'});
  host.intercept=q=>{if(q.op==='content-read'&&q.offset===51)throw Error('offline')};
  await assert.rejects(app.install(offer),{code:'offline'});
  assert.equal(cold().read().digest,one.set);
  host.intercept=null;
  app=cold();offer=await app.check();
  const start=host.log.length,progress=[];
  const pending=app.install(offer,p=>progress.push(p.received));
  await assert.rejects(cold().check(),{code:'busy'});
  const result=await pending;
  assert.equal(host.log[start].offset,51);
  assert.equal(progress[0],51);assert.equal(progress.at(-1),offer.total);
  assert.equal(result.digest,two.set);
  for(const e of result.index.entries)
    assert.equal(A.hash(A.canonical(result.definitions[e.id])),e.sha256);
  assert.equal(cold().previous().digest,one.set);
  assert.equal((await cold().rollback()).digest,one.set);
  assert.equal(cold().previous().digest,two.set);
  host.offer=three;
  app=cold();offer=await app.check();
  await assert.rejects(app.install(offer,p=>{if(p.received)assert(app.cancel())}),{code:'cancelled'});
  const faults=[
    q=>({...q,state:'chunk',data:'@@'}),
    q=>({...q,state:'chunk',data:''}),
    q=>({...q,state:'chunk',offset:q.offset+1,data:'YQ=='}),
    q=>({...q,state:'chunk',digest:'0'.repeat(64),data:'YQ=='}),
    q=>({...q,state:'chunk',data:'A'.repeat(16388)}),
    q=>({...q,state:'chunk',data:Buffer.alloc(Buffer.byteLength(three.publicObjects[q.digest])).toString('base64')})
  ];
  for(const fault of faults){
    host.intercept=q=>q.op==='content-read'&&fault(q);
    await assert.rejects(app.install(offer));
    assert.equal(cold().read().digest,one.set);
    assert(![...memory.keys()].some(k=>k.includes(three.set)));
  }
  host.intercept=q=>q.op==='content-index'&&{state:'offer',ticket:{...three.ticket,revoked:true},index:three.index};
  await assert.rejects(app.check(),{code:'unapproved'});
  host.intercept=null;
  offer=await app.check();
  const write=storage.setItem;
  storage.setItem=(k,v)=>{if(k.includes(three.set))throw Error();write(k,v)};
  const old=host.log.length;
  await assert.rejects(app.install(offer),{code:'quota'});
  assert.equal(host.log.length,old);
  storage.setItem=write;
  assert.equal(memory.get(activeKey),first);
  assert.equal(cold().previous().digest,two.set);
  host.drop=true;
  await assert.rejects(app.install(offer),{code:'offline'});
  assert.equal(cold().read().digest,one.set);
  host.drop=false;
  await cold().check();
  assert.equal(cold().read().digest,three.set);
  assert.equal(host.log.filter(q=>q.op==='content-receipt'&&q.set===three.set).length,1);
  host.revoked.add(three.set);host.offer=null;
  await cold().check();
  assert.equal(cold().read().digest,one.set);
  assert.equal(memory.get(activeKey),first);
  assert(![...memory.keys()].some(k=>k.includes(three.set)));
  assert.equal(memory.get('existing-bookmark'),'unchanged');
  // A still-authorized old set can resume an existing save but must not
  // silently replace a newer default after the offer has changed.
  host.offer=two;
  app=cold();offer=await app.check();host.offer=one;
  await assert.rejects(app.install(offer),{code:'stale'});
  assert.equal(cold().read().digest,one.set);
  await put(two);
  const badKey=[...memory.keys()].find(k=>k.includes(two.set));
  memory.set(badKey,memory.get(badKey).slice(0,80));
  assert.equal(cold().read().digest,one.set);
  await put(two);
  assert.equal(cold().previous().digest,one.set);
  const cuts=[];
  for(const at of [1,2])for(const after of [false,true]){
    const f=fixture();
    await f.put(one);
    f.host.offer=two;
    const client=f.cold(),offer=await client.check();
    const write=f.storage.setItem;
    let n=0;
    f.storage.setItem=(k,v)=>{
      if(k===root&&++n===at){if(after)write(k,v);throw Error('cut')}
      write(k,v);
    };
    await assert.rejects(client.install(offer));
    f.storage.setItem=write;
    const prior=f.cold().read().digest;
    assert.equal(prior,at===2&&after?two.set:one.set);
    await f.cold().check();
    const next=f.cold().read().digest;
    assert.equal(next,at===1&&!after?one.set:two.set);
    cuts.push([prior===one.set?'old':'new',next===one.set?'old':'new']);
  }
  console.log(JSON.stringify({old:one.set,new:two.set,total:result.index.entries.reduce((n,e)=>n+e.bytes,0),
    resumeOffset:progress[0],badTransfers:faults.length,cuts,receiptsAfterLostAck:1}));
}
run().catch(e=>{console.error(e);process.exitCode=1});
