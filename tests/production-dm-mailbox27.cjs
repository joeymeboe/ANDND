// Combine the signed public pairing protocol, real launcher path selection and
// desktop file exchange. All file operations stay under one new temporary root.
// No peer, remote mount, Android picker, real provider or child host is used.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const {mailbox,serve}=require('../campaign/dm-desktop.cjs');
const {DMLink:desktop}=require('../campaign/game-runtime.cjs');
const pins=require('./production-dm-releases.cjs')['0.27'];
const modules=require('./pinned-android-html.cjs')('0.27').split('\n;\n');
const client=vm.runInNewContext(modules[33]+'\n;'+modules[40]+'\n;DMLink',
  {TextEncoder,TextDecoder,crypto:globalThis.crypto,btoa,atob},{timeout:2000,contextCodeGeneration:{strings:false,wasm:false}});
const locate=String.raw`
from pathlib import Path
from runpy import run_path
from unittest.mock import patch
import sys
root=Path(sys.argv[1]).resolve(strict=True)
launcher=run_path('campaign/dm-kde.py')
push=launcher['push']
def run(*args):
    if args==(push.CLI,'--list-available','--id-only'): return 'fixture'
    assert args==('findmnt','--noheadings','--output','FSTYPE','--mountpoint',str(root))
    return 'fuse.sshfs'
def sftp(peer,action):
    assert peer=='fixture'
    table={'isMounted':True,'mountPoint':str(root),'getDirectories':{
        '/storage/emulated/0':{'type':'s','data':'Téléphone'}}}
    return table[action]
with patch.object(push,'run',run),patch.object(push,'sftp',sftp):
    actual=launcher['shared']('fixture')
    assert actual==root/'storage/emulated/0/Documents/ANDND/DM'
    assert launcher['shared']('fixture')==actual
`;
async function run(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-offline-mail-'));
  const parent=path.join(root,'storage/emulated/0/Documents/ANDND'),dm=path.join(parent,'DM');
  const ask=path.join(dm,'ANDND-ask.txt'),reply=path.join(dm,'ANDND-reply.txt');
  const mounted=()=>execFileSync('python3',['-I','-B','-c',locate,root],
    {cwd:path.resolve(__dirname,'..'),env:{PATH:process.env.PATH},stdio:'ignore'});
  let service;
  try{
    fs.mkdirSync(parent,{recursive:true});
    const sibling=path.join(parent,'unrelated.txt');
    fs.writeFileSync(sibling,'fixture');
    mounted();
    assert.throws(()=>mailbox(parent));
    const pair=async()=>{
      const code=randomBytes(16).toString('hex');
      service=serve({box:mailbox(dm),key:await desktop.pairing(code)});
      return client.pairing(code);
    };
    const send=async(key,id)=>{
      const msg=await client.seal(key,'ask',{version:2,kind:'pair',id});
      fs.writeFileSync(ask,msg,{mode:0o600});
      await service.poll();
      return fs.readFileSync(reply,'utf8');
    };
    const check=async(key,id,wire)=>{
      const r=await client.open(key,'reply',wire);
      assert.deepEqual(Object.keys(r).sort(),['challenge','id','kind','modes','status','version']);
      assert.equal(r.id,id);assert.equal(r.kind,'paired');assert.equal(r.version,2);
      assert.equal(r.status,'offline');assert.equal(r.modes.length,0);
      assert(client.hex(r.challenge,40));
      return r.challenge;
    };
    const key=await pair(),id=client.token(),first=await send(key,id);
    const initial=await check(key,id,first);
    assert.equal(await send(key,id),first);
    service.close();mounted();
    const next=await pair();
    await service.poll();
    assert.equal(fs.readFileSync(reply,'utf8'),first);
    await assert.rejects(client.open(next,'reply',first));
    const other=client.token(),second=await send(next,other);
    assert.notEqual(await check(next,other,second),initial);
    await assert.rejects(client.open(key,'reply',second));
    const review={kind:'review',id:client.token(),version:2,mode:'story',
      fingerprint:client.digest(['fixture',1]),session:client.digest(['fixture',2]),
      operation:client.digest(['fixture',3])};
    const request=await client.seal(next,'ask',review);
    fs.writeFileSync(ask,request);
    await service.poll();
    const wire=fs.readFileSync(reply,'utf8');
    const result=await client.open(next,'reply',wire);
    assert.equal(result.id,review.id);
    assert.equal(result.version,2);
    assert.equal(result.kind,'reviewed');
    assert.equal(result.status,'offline');
    assert.equal(result.review,null);
    assert(client.hex(result.challenge,40));
    service.close();
    fs.writeFileSync(ask,await client.seal(next,'ask',{...review,id:client.token()}));
    await service.poll();
    assert.equal(fs.readFileSync(reply,'utf8'),wire);
    assert.deepEqual(fs.readdirSync(dm).sort(),['ANDND-ask.txt','ANDND-reply.txt']);
    assert.deepEqual(fs.readdirSync(parent).sort(),['DM','unrelated.txt']);
    assert.equal(fs.readFileSync(sibling,'utf8'),'fixture');
    console.log('PASS signed 0.27 pairing modules. APK',pins[0],'HTML',pins[1]);
    console.log('PASS simulated primary volume, translated name, isolated DM child, parent refused, sibling unchanged. Two encrypted offline replies, duplicate ignored, previous ciphertext refused after reconnection.');
    console.log('PASS offline review returned no allowance and no response after disconnect. No user words or game state.');
    console.log('Disposable local fixture only. No device, actual mount, picker, credential lookup, action, external request or live service.');
  }finally{service?.close();fs.rmSync(root,{recursive:true,force:true})}
}
run().catch(e=>{console.error('Offline mailbox fixture failed.',e.name,e.code,e.stack.split('\n').filter(l=>l.trim().startsWith('at ')).slice(0,5));process.exitCode=1});
