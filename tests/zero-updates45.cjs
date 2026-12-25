// One temporary loopback server. No enrolled phone credentials or real journal.
'use strict';
const fs=require('node:fs'),tls=require('node:tls'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{once}=require('node:events');
const {randomBytes,createHash}=require('node:crypto'),assert=require('node:assert/strict');
const {serve}=require('../campaign/session-zero44.cjs');
const sha=b=>createHash('sha256').update(b).digest('hex');
async function run(){
  process.umask(0o077);
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'andnd-update-test-'));
  const f=n=>path.join(dir,n),peer='127.0.0.1';
  let server;
  try{
    const openssl=fs.existsSync('/usr/bin/openssl')?['/usr/bin/openssl']:['/run/host/usr/lib64/ld-linux-x86-64.so.2','--library-path','/run/host/usr/lib64','/run/host/usr/bin/openssl'];
    execFileSync(openssl[0],[...openssl.slice(1),'req','-x509','-nodes','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
      '-days','1','-subj','/CN=Updates','-addext','subjectAltName=IP:'+peer,'-keyout',f('key'),'-out',f('cert')],{stdio:'ignore'});
    const cert=fs.readFileSync(f('cert')),token=randomBytes(32).toString('hex');
    let turns=0;
    server=serve({cert,key:fs.readFileSync(f('key')),address:peer,peer,dir},{handle(){turns++}},()=>true);
    server.listen(0,peer);await once(server,'listening');
    async function request(q,auth=token){
      const s=tls.connect({ca:cert,host:peer,port:server.address().port});
      const id=randomBytes(16).toString('hex');
      s.setTimeout(5000,()=>s.destroy(Error('timeout')));
      await once(s,'secureConnect');
      s.write(JSON.stringify({token:auth,id,request:q})+'\n');
      const chunks=[];for await(const chunk of s)chunks.push(chunk);
      const raw=Buffer.concat(chunks),end=raw.indexOf(10);
      const head=JSON.parse(raw.subarray(0,end));assert.equal(head.id,id);
      return {head,raw,data:raw.subarray(end+1)};
    }
    assert.equal((await request({op:'hello',version:44})).head.status,'ready');
    // Non-installable deterministic payload extending beyond several read buffers.
    const apk=Buffer.alloc(262147,0x3c),hash=sha(apk);
    const meta={version:'0.46',code:46,bytes:apk.length,sha256:hash};
    fs.mkdirSync(f('updates'));
    const dest=f('updates/'+hash);
    fs.writeFileSync(dest+'.apk',apk);
    fs.writeFileSync(f('updates/latest.json'),JSON.stringify(meta));
    const q={op:'update',installed:45,installedHash:'0'.repeat(64)};
    const denial=await request(q,'5'.repeat(64));
    assert.equal(denial.head.status,'denied');assert.equal(denial.data.length,0);
    const download=await request(q);
    assert.equal(download.head.status,'apk');assert.equal(sha(download.data),hash);
    const java=path.join(process.env.JAVA_HOME,'bin');
    execFileSync(path.join(java,'javac'),['--release','11','-d',dir,
      'android/src/io/joey/briarwick/UpdateStream.java','tests/UpdateStream45.java']);
    execFileSync(path.join(java,'java'),['-cp',dir,'io.joey.briarwick.UpdateStream45',String(apk.length),hash],{input:download.raw});
    const ack={...q,op:'update-receipt',staged:46,stagedHash:hash};
    assert.equal((await request({...ack,stagedHash:'0'.repeat(64)})).head.status,'invalid');
    assert(!fs.existsSync(dest+'.staged'));
    assert.equal((await request(ack)).head.status,'current');
    assert(fs.existsSync(dest+'.staged')&&!fs.existsSync(dest+'.installed'));
    const same=await request({...ack,op:'update'});
    assert.equal(same.head.status,'current');assert.equal(same.data.length,0);
    assert.equal((await request({op:'update',installed:46,installedHash:hash})).head.status,'current');
    assert(fs.existsSync(dest+'.installed'));
    assert.equal(turns,0);
    console.log('PASS TLS update, client authorization, Android stream hash and truncation handling, staged and installed receipts, no repeat download or campaign actions.');
  }finally{server?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
run().catch(e=>{console.error('Update check failed',e.name,e.stack.match(/zero-updates45.cjs:\d+/g));process.exitCode=1});
