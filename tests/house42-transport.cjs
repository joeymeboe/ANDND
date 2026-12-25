'use strict';
// Run only against an ephemeral IPv4 loopback listener. Generate the cert,
// enrollment and both journals here. Print no packet, token or scene data.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const tls=require('node:tls'),{once}=require('node:events'),{execFileSync}=require('node:child_process');
const {randomBytes,createHash}=require('node:crypto');
const {serve}=require('../campaign/session-zero44.cjs');
const transport=require('../campaign/offline/transport.cjs');
const pack=require('../campaign/offline/pack/index.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const address='127.0.0.1',id=()=>randomBytes(16).toString('hex');
function certificate(){
  const cmd=fs.existsSync('/usr/bin/openssl')?['/usr/bin/openssl']:
    ['/run/host/usr/lib64/ld-linux-x86-64.so.2','--library-path','/run/host/usr/lib64','/run/host/usr/bin/openssl'];
  const pem=execFileSync(cmd[0],[...cmd.slice(1),'req','-x509','-nodes','-newkey','ec','-pkeyopt',
    'ec_paramgen_curve:prime256v1','-days','1','-subj','/CN=Fixture','-addext','subjectAltName=IP:'+address,
    '-keyout','-','-out','-'],{encoding:'ascii',stdio:['ignore','pipe','ignore']});
  const part=k=>pem.match(new RegExp('-----BEGIN '+k+'-----[\\s\\S]*?-----END '+k+'-----'))[0];
  return {cert:part('CERTIFICATE'),key:part('PRIVATE KEY')};
}
let stage='setup';
async function run(){
  process.umask(0o077);
  const {cert,key}=certificate(),client=randomBytes(32).toString('hex'),wrong=randomBytes(32).toString('hex');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'house42-wire-')),directory=path.join(dir,'desktop');
  const offline=transport.open({directory});
  let session,server,store,fail=false,attempts=0,maximum=0;
  try{
    const dm=require('../campaign/dm-house43.cjs').open();
    session=require('../campaign/session-desktop40.cjs').openCampaigns(directory,dm,C.house43);
    server=serve({dir,address,peer:address,key,cert},session,()=>true,null,null,{
      hello(){attempts++;if(fail)throw Error();return offline.hello()},
      handle:offline.handle
    });
    server.listen(0,address);await once(server,'listening');
    async function send(request,token=client){
      const nonce=id(),socket=tls.connect({host:address,port:server.address().port,ca:cert});
      socket.setTimeout(10000,()=>socket.destroy(Error('test timeout')));
      try{
        await once(socket,'secureConnect');
        assert(socket.authorized);
        const line=JSON.stringify({id:nonce,token,request})+'\n';
        assert(Buffer.byteLength(line)<=65536);
        socket.write(line);
        const parts=[];for await(const b of socket)parts.push(b);
        const raw=Buffer.concat(parts);
        assert(raw.length>1&&raw.indexOf(10)===raw.length-1&&raw.length-1<=1024*1024);
        maximum=Math.max(maximum,raw.length-1);
        const {id:echo,...body}=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
        assert(echo===nonce);
        return body;
      }finally{socket.destroy()}
    }
    stage='legacy and enrollment';
    const legacy={op:'hello',version:44},hello={...legacy,sync:2};
    const read={op:'house-read',v:2,generation:pack.generation,offset:0};
    assert.deepEqual(await send(legacy),{status:'ready',rules:1});
    assert.deepEqual(await send({...legacy,sync:1}),{status:'ready',rules:1});
    for(const q of [hello,read,{op:'sync',v:2}])assert.deepEqual(await send(q,wrong),{status:'denied'});
    assert.deepEqual(await send(read),{status:'unavailable'});
    assert.equal(attempts,0);
    fail=true;
    assert.deepEqual(await send(hello),{status:'ready',rules:1});
    assert.deepEqual(await send(read),{status:'unavailable'});
    fail=false;
    assert.equal(attempts,1);
    stage='generation negotiation';
    const begin=performance.now();let offer,probes=0;
    // The desktop deliberately returns only hosted capabilities after its
    // cold-start deadline. A later hello must complete the negotiation.
    do {
      offer=await send(hello);probes++;
      if(offer.sync===undefined){
        assert.deepEqual(offer,{status:'ready',rules:1});
        assert.deepEqual(await send(read),{status:'unavailable'});
      }
    }while(!offer.sync&&probes<5);
    const coldMs=Math.round(performance.now()-begin);
    assert(offer.status==='ready'&&offer.sync===2);
    pack.validate(offer.manifest);
    const {generation,size,chunkSize}=offer.manifest;
    let batches=0,slices=0;
    if(!process.argv.includes('--sync-only')){
      stage='bounded reads';
      for(const fields of [{offset:-1},{offset:size},{generation:'0'.repeat(64)},{count:0},{count:17},{v:1},{path:'x'}])
        assert.deepEqual(await send({...read,...fields}),{status:'unavailable'});
      const one=await send({...read,offset:217});
      assert.equal(one.status,'house');assert.equal(pack.decode(one.chunk,217).length,chunkSize);
      const hash=createHash('sha256');
      let offset=0;
      while(offset<size){
        const batch=await send({...read,offset,count:16});batches++;
        assert(batch.status==='house'&&batch.chunks.length===Math.min(16,Math.ceil((size-offset)/chunkSize)));
        for(const row of batch.chunks){
          const bytes=pack.decode(row,offset);
          hash.update(bytes);offset+=bytes.length;slices++;
        }
      }
      assert(offset===size&&hash.digest('hex')===generation);
    }
    stage='replay and missed receipt';
    store=require('../campaign/offline/sync/sqlite.cjs').open(path.join(dir,'phone'));
    const phone=require('../campaign/offline/sync/phone.cjs').open({dm,generation,store});
    const play=id(),K=C.house43.creator,width=320;
    const sync=async q=>{const r=await send(q);assert.equal(r.status,'sync');return r.sync};
    const get=phone.request(play);
    assert.equal((await sync(get)).state,'missing');
    assert.equal((await sync({...get,reader:'0'.repeat(64)})).state,'incompatible');
    assert.deepEqual(await send({...get,play:'*'}),{status:'unavailable'});
    phone.commit({op:'new',play,width,operation:id(),seed:125,draft:K.party(K.defaults('fighter'),K.defaults('wizard'))});
    const put=phone.request(play);
    assert.deepEqual(await send({...put,partHash:'0'.repeat(64)}),{status:'unavailable'});
    assert.equal((await sync(get)).state,'missing');
    const lost=await sync(put);
    assert(lost.state==='ack'&&phone.status(play).pending===1);
    const retry=await sync(phone.request(play));
    assert.deepEqual(retry,lost);
    if(phone.receive(put,retry))await phone.sync(play,sync);
    assert.equal(phone.status(play).state,'synced');
    stage='ordinary play and newer checkpoint';
    const resumed=await send({op:'resume',play,width});
    assert(resumed.status==='ok'&&resumed.view.revision===0);
    const choice=resumed.view.actions.find(a=>a.verb==='switch').id;
    const next=await send({op:'choose',play,choice,width,stamp:resumed.view.stamp,operation:id()});
    assert(next.status==='ok'&&next.view.revision===1);
    await phone.sync(play,sync);
    const cp=phone.checkpoint(play);
    assert(cp.revision===1&&phone.status(play).state==='synced');
    assert.equal(require('../campaign/offline/sync/engine.cjs').bind(dm,generation).inspect(cp).stamp,next.view.stamp);
    assert.deepEqual(await send(legacy),{status:'ready',rules:1});
    assert.deepEqual(await send(read),{status:'unavailable'});
    console.log(JSON.stringify({coldMs,probes,size,batches,slices,maximum,duplicateReceipt:true,hostedRevision:cp.revision}));
  }finally{
    server?.close();await offline.close();session?.close();store?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
run().catch(e=>{
  console.error('HOLD',stage,e.name,e.code,e.stack?.match(/house42-transport.cjs:\d+/g));process.exitCode=1;
});
