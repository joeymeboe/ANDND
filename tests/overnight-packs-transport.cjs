// Fresh loopback enrollment, no device or host configuration loaded.
// The optional transport stress object cannot be enrolled as pilot content.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const tls=require('node:tls'),{once}=require('node:events'),{execFileSync}=require('node:child_process');
const {createHash,randomBytes,X509Certificate}=require('node:crypto');
const {serve}=require('../campaign/session-zero44.cjs');
const transfer=require('../campaign/content-packs/transfer.cjs');
const {build}=require('./overnight-packs-compat-fixture.cjs');
const {Area:A}=require('../campaign/game-runtime.cjs');
const host='127.0.0.1',hash=b=>createHash('sha256').update(b).digest('hex');
let stage='fresh certificate';
function certificate(){
 const cmd=fs.existsSync('/usr/bin/openssl')?['/usr/bin/openssl']:['/usr/bin/host-spawn','-no-pty','/usr/bin/openssl'];
 const pem=execFileSync(cmd[0],[...cmd.slice(1),'req','-x509','-nodes','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
  '-days','1','-subj','/CN=Disposable','-addext','subjectAltName=IP:'+host,'-keyout','-','-out','-'],
  {encoding:'ascii',stdio:['ignore','pipe','ignore']});
 const block=k=>pem.match(new RegExp('-----BEGIN '+k+'-----[\\s\\S]*?-----END '+k+'-----'))[0];
 return {key:block('PRIVATE KEY'),cert:block('CERTIFICATE')};
}
async function run(){
 const {key,cert}=certificate(),pin=new X509Certificate(cert).raw;
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'packs-local-'));
 const token=randomBytes(32).toString('hex'),wrong=randomBytes(32).toString('hex');
 const desk=transfer.open(path.join(dir,'packs'));
 let server;
 try{
   stage='approved fixture';
   const {bundle,policy}=build(7001),approved=desk.approve(bundle,policy);
   const {digest:set,indexDigest}=approved,who=hash(host+'\0'+token);
   const page=12288,stress=Buffer.from('x'.repeat(page-1)+'🌊 tide'),stressId=hash(stress);
   let stressMode=false,requests=0;
   const adapter={handle(peer,q){
     assert(peer===who);requests++;
     if(!stressMode)return desk.handle(peer,q);
     assert(q.op==='content-read'&&q.digest===stressId&&q.set===stressId);
     return {state:'chunk',set:q.set,digest:q.digest,offset:q.offset,
       data:stress.subarray(q.offset,q.offset+page).toString('base64')};
   }};
   const legacy={play:'1'.repeat(32),width:320,op:'resume'},view={revision:7,actions:[]};
   const session={handle(q){assert.deepEqual(q,legacy);return view}};
   server=serve({dir,address:host,peer:host,key,cert},session,()=>true,null,adapter);
   stage='loopback';
   server.listen(0,host);await once(server,'listening');
   const sizes={};
   async function send(request,client=token){
     const id=randomBytes(16).toString('hex');
     const s=tls.connect({host,port:server.address().port,ca:cert,minVersion:'TLSv1.2'});
     s.setTimeout(4000,()=>s.destroy(Error('timeout')));
     try{
       await once(s,'secureConnect');
       assert(s.authorized&&s.getPeerCertificate().raw.equals(pin));
       s.write(JSON.stringify({token:client,id,request})+'\n');
       const parts=[];for await(const b of s)parts.push(b);
       const raw=Buffer.concat(parts);
       assert(raw.length>1&&raw.indexOf(10)===raw.length-1&&raw.length-1<=8*1024*1024);
       const name=stressMode?'split':request.op;
       sizes[name]=Math.max(sizes[name]||0,raw.length-1);
       const {id:echo,...body}=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
       assert(echo===id);
       return {body,raw,id};
     }finally{s.destroy()}
   }
   const hello={op:'hello',version:44};
   stage='legacy';
   assert.deepEqual((await send(hello)).body,{status:'ready'});
   assert.deepEqual((await send(legacy)).body,{status:'ok',view});
   assert.deepEqual((await send({...hello,packs:1})).body,{status:'ready',packs:1});
   stage='isolation';
   const ack={op:'content-receipt',set,indexDigest};
   for(const q of [hello,{op:'content-index'},ack])assert.deepEqual((await send(q,wrong)).body,{status:'denied'});
   assert.equal(requests,0);
   async function content(q){
     const {body}=await send(q);assert.equal(body.status,'content');return body.content;
   }
   stage='offer';
   const offer=await content({op:'content-index'});
   assert.deepEqual(offer,{state:'offer',ticket:{set,indexDigest,campaign:'pilot'},index:A.canonical(approved.index)});
   assert.equal(hash(offer.index),indexDigest);
   const read=(digest,offset=0,target=set)=>content({op:'content-read',set:target,digest,offset});
   assert.deepEqual(await read(stressId),{state:'denied'});
   let total=0;
   for(const {sha256:digest,bytes} of approved.index.entries){
     const raw=Buffer.from(approved.publicObjects[digest]),offset=Math.floor(bytes/2);
     const first=await read(digest),tail=await read(digest,offset);
     for(const [chunk,at] of [[first,0],[tail,offset]])assert.deepEqual(chunk,
       {state:'chunk',set,digest,offset:at,data:raw.subarray(at).toString('base64')});
     const rebuilt=Buffer.concat([Buffer.from(first.data,'base64').subarray(0,offset),Buffer.from(tail.data,'base64')]);
     assert(rebuilt.equals(raw)&&hash(rebuilt)===digest&&rebuilt.length===bytes);total+=bytes;
   }
   stage='receipt';
   const status={...ack,op:'content-status'};
   assert.deepEqual(await content(status),{state:'pending',set,indexDigest});
   const installed={state:'installed',set,indexDigest};
   const {raw,id}=await send(ack);
   assert(raw.equals(Buffer.from(JSON.stringify({id,status:'content',content:installed})+'\n')));
   assert.deepEqual(await content(status),installed);
   stage='synthetic boundary';
   stressMode=true;
   const one=await read(stressId,0,stressId),two=await read(stressId,page,stressId);
   const a=Buffer.from(one.data,'base64'),b=Buffer.from(two.data,'base64');
   assert.equal(a.length,page);
   assert.throws(()=>new TextDecoder('utf-8',{fatal:true}).decode(a));
   assert(Buffer.concat([a,b]).equals(stress));
   console.log(JSON.stringify({approvedObjects:approved.index.entries.length,publicBytes:total,frameBytesExcludingLF:sizes,
     receiptBytesIncludingLF:raw.length,wrongInstallationDenials:3,transportOnlySplit:[a.length,b.length]},null,2));
 }finally{
   if(server?.listening)await new Promise(done=>server.close(done));
   desk.close();fs.rmSync(dir,{recursive:true,force:true});
 }
}
run().catch(e=>{console.error('HOLD',stage,e.name,e.code,e.stack?.match(/overnight-packs-transport.cjs:\d+/g));process.exitCode=1});
