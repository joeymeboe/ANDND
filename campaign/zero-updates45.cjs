// Only the authenticated native updater can ask for the single published APK.
// The request never supplies a path, URL or filename.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{pipeline}=require('node:stream');
const {ownerOnly}=require('./session-journal40.cjs');
const limit=128*1024*1024;
function update(dir,socket,id,q){
  const send=status=>socket.end(JSON.stringify({id,status})+'\n');
  const root=path.join(dir,'updates'),marker=path.join(root,'latest.json');
  if(!fs.existsSync(marker))return send('current');
  ownerOnly(root,true);
  ownerOnly(marker);
  const {sha256,version,code,bytes}=JSON.parse(fs.readFileSync(marker,'utf8'));
  if(!Number.isSafeInteger(code)||code<45||!Number.isSafeInteger(bytes)||bytes<1||bytes>limit||
     typeof sha256!=='string'||!/^[a-f0-9]{64}$/.test(sha256)||
     typeof version!=='string'||!/^\d+(\.\d+){1,3}$/.test(version)||
     !Number.isSafeInteger(q.installed)||q.installed<45||
     (q.staged!==undefined&&(!Number.isSafeInteger(q.staged)||q.staged<=q.installed)))return send('invalid');

  const installed=q.installed===code&&q.installedHash===sha256;
  const downloaded=q.staged===code&&q.stagedHash===sha256;
  if(installed||downloaded){
    // Report each transition once. Never claim an install from a download.
    const file=path.join(root,sha256+(installed?'.installed':'.staged'));
    if(!fs.existsSync(file))fs.writeFileSync(file,JSON.stringify({code,sha256}),{flag:'wx',mode:0o600});
    return send('current');
  }
  if(q.installed===code||q.staged===code)return send('invalid');
  if(q.op==='update-receipt'||code<=Math.max(q.installed,q.staged||0))return send('current');

  const file=path.join(root,sha256+'.apk');
  const info=ownerOnly(file);
  if(info.size!==BigInt(bytes))return send('invalid');
  const input=fs.createReadStream(file,{flags:fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW});
  socket.setTimeout(30000,()=>socket.destroy());
  socket.write(JSON.stringify({id,status:'apk',version,code,bytes,sha256})+'\n');
  pipeline(input,socket,err=>{if(err)socket.destroy()});
}
module.exports={update};
