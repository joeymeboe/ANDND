'use strict';
// A separate, phone-authored backup. No command from these files is executed
// by the House, the DM or a campaign reader, and readback is explicitly scoped to one enrolled peer, run and branch.
const fs=require('node:fs'),path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {ownerOnly}=require('./session-journal40.cjs');
const hash=x=>createHash('sha256').update(x).digest('hex');
const valid=(ok)=>{if(!ok)throw Error('Invalid expedition backup')};
const size=21*1024,max=16*1024*1024; // exceeds a whole 5 MiB WebView origin in UTF-8
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function envelope(raw,storage){
  const value=JSON.parse(raw),{world,looks,digest}=value;
  valid(raw===JSON.stringify({world,looks,digest})&&digest===hash(JSON.stringify({world,looks})));
  valid(Array.isArray(world.commands)&&Array.isArray(world.party)&&world.party.length===2&&
    typeof world.expected==='string'&&typeof world.revision==='string'&&Number.isSafeInteger(world.seed));
  valid(storage==='andnd.expedition65'?world.revision==='mine-2014-v1'&&!world.pack:
    storage==='andnd.adventure.1.'+world.pack);
  return value;
}
function extendsHead(a,b){
  const {commands:first,expected:before,...old}=a.world;
  const {commands:second,expected:after,...next}=b.world;
  return first.length<second.length&&same(a.looks,b.looks)&&same(old,next)&&
    first.every((c,i)=>same(c,second[i]));
}
function open(dir){
  fs.mkdirSync(dir,{recursive:true,mode:0o700});ownerOnly(dir,true);
  // One enrolled device, one serial native transport. A new offset zero
  // supersedes an incomplete transfer without touching either durable copy.
  let pending;
  let download=null;
  function read(peer,q){
    const {storage,run,branch,sha,offset}=q;
    valid(Object.keys(q).sort().join(',')==='branch,offset,op,run,sha,storage,v'&&
      q.op==='expedition-backup'&&q.v===1&&typeof peer==='string'&&/^[a-f0-9]{64}$/.test(peer)&&
      typeof storage==='string'&&/^(andnd\.expedition65|andnd\.adventure\.1\.[a-z][a-z0-9_-]{0,63})$/.test(storage)&&
      typeof run==='string'&&/^[a-f0-9]{32}$/.test(run)&&['current','previous'].includes(branch)&&
      Number.isSafeInteger(offset)&&offset>=0&&offset%size===0&&
      (offset===0?sha===null:typeof sha==='string'&&/^[a-f0-9]{64}$/.test(sha)));
    ownerOnly(dir,true);
    const key=hash(JSON.stringify([peer,storage,run]));
    const file=path.join(dir,key+'.json'+(branch==='previous'?'.previous':''));
    const info=ownerOnly(file);
    valid(info.size<=BigInt(max)&&BigInt(offset)<info.size);
    const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
    try{
      const now=fs.fstatSync(fd,{bigint:true});
      valid(now.ino===info.ino&&now.dev===info.dev&&now.size===info.size);
      const total=Number(info.size),data=Buffer.alloc(Math.min(size,total-offset));
      let pin=sha;
      if(!offset){
        const raw=fs.readFileSync(fd);
        valid(raw.length===total);
        const {world}=envelope(new TextDecoder('utf-8',{fatal:true}).decode(raw),storage);
        valid(storage==='andnd.expedition65'?world.version===1:[1,2].includes(world.version));
        pin=hash(raw);
        download={file,pin,now};
      }else valid(download?.file===file&&download.pin===pin&&
        ['ino','dev','size','ctimeNs','mtimeNs'].every(k=>now[k]===download.now[k]));
      valid(fs.readSync(fd,data,0,data.length,offset)===data.length);
      return {status:'expedition-backup',v:1,storage,run,branch,offset,total,sha:pin,chunk:data.toString('base64')};
    }finally{fs.closeSync(fd)}
  }
  function handle(peer,q){
    if(Object.hasOwn(q,'branch'))return read(peer,q);
    const {storage,run,sha,total,offset,chunk}=q;
    valid(q.op==='expedition-backup'&&q.v===1&&typeof storage==='string'&&
      /^(andnd\.expedition65|andnd\.adventure\.1\.[a-z][a-z0-9_-]{0,63})$/.test(storage)&&
      typeof run==='string'&&/^[a-f0-9]{32}$/.test(run)&&typeof sha==='string'&&/^[a-f0-9]{64}$/.test(sha)&&
      Number.isSafeInteger(total)&&total>0&&total<=max&&Number.isSafeInteger(offset)&&
      offset>=0&&offset<total&&offset%size===0&&typeof chunk==='string'&&chunk.length<=size*4/3);
    const bytes=Buffer.from(chunk,'base64');
    valid(bytes.toString('base64')===chunk&&bytes.length===Math.min(size,total-offset));
    const key=hash(JSON.stringify([peer,storage,run])),file=path.join(dir,key+'.json');
    const receipt=(state,next)=>({status:'expedition-backup',v:1,run,sha,total,state,next});
    if(!offset)pending={key,sha,total,next:0,parts:[]};
    valid(pending?.key===key&&pending.sha===sha&&pending.total===total&&offset===pending.next);
    pending.parts.push(bytes);pending.next+=bytes.length;
    if(pending.next<total)return receipt('continue',pending.next);
    const raw=Buffer.concat(pending.parts);pending=null;
    valid(hash(raw)===sha);
    const value=envelope(new TextDecoder('utf-8',{fatal:true}).decode(raw),storage);
    ownerOnly(dir,true);
    if(fs.existsSync(file)){
      ownerOnly(file);
      const prior=fs.readFileSync(file);
      if(prior.equals(raw))return receipt('stored',total);
      const head=envelope(prior.toString('utf8'),storage);
      if(!extendsHead(head,value))return receipt('conflict',0);
      replace(file+'.previous',prior);
    }
    replace(file,raw);
    valid(fs.readFileSync(file).equals(raw));
    return receipt('stored',total);
  }
  function replace(file,raw){
    const tmp=path.join(dir,randomUUID()+'.pending');
    fs.writeFileSync(tmp,raw,{flag:'wx',mode:0o600,flush:true});
    try{
      fs.renameSync(tmp,file);
      const fd=fs.openSync(dir,'r');
      try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
    }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
  }
  return {handle};
}
module.exports={open};
