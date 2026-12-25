'use strict';
// Foreground, paired, local files only. No network listener or provider discovery.
const fs=require('node:fs'),path=require('node:path');
const {randomBytes}=require('node:crypto');
const {DMLink:L,Area:A}=require('./game-runtime.cjs');
const {configure}=require('./dm-host.cjs');
const {valid,keys}=A;
const {O_RDONLY,O_NONBLOCK,O_NOFOLLOW,O_CREAT,O_EXCL,O_WRONLY}=fs.constants;

function mailbox(directory){
  const folder=path.resolve(directory);
  const stat=fs.lstatSync(folder);
  valid(stat.isDirectory()&&fs.realpathSync(folder)===folder);
  const ask='ANDND-ask.txt',reply='ANDND-reply.txt';
  const safe=()=>{
    const s=fs.lstatSync(folder);
    valid(s.isDirectory()&&stat.dev===s.dev&&stat.ino===s.ino);
    valid(fs.readdirSync(folder).every(n=>n===ask||n===reply));
  };
  valid(fs.readdirSync(folder).every(s=>[ask,reply].includes(s)));
  function read(name){
    safe();
    let fd;
    try{
      fd=fs.openSync(path.join(folder,name),O_RDONLY|O_NOFOLLOW|O_NONBLOCK);
      const s=fs.fstatSync(fd);
      valid(s.isFile()&&s.nlink===1&&s.size<=16384);
      const bytes=Buffer.alloc(16385);
      const n=fs.readSync(fd,bytes,0,bytes.length,0);
      valid(n===s.size);
      return bytes.subarray(0,n).toString('utf8');
    }catch(e){if(e.code==='ENOENT')return '';throw e}
    finally{if(fd!==undefined)fs.closeSync(fd)}
  }
  const previous=read(reply);
  valid(!previous||/^[A-Za-z0-9_-]{40,16384}$/.test(previous));
  return {
    read:()=>read(ask),
    write(text){
      valid(/^[A-Za-z0-9_-]{40,8192}$/.test(text));
      safe();
      const target=path.join(folder,reply);
      const old=read(reply);
      valid(!old||/^[A-Za-z0-9_-]{40,16384}$/.test(old));
      const tmp=path.join(folder,'.andnd-'+L.token());
      const fd=fs.openSync(tmp,O_CREAT|O_EXCL|O_WRONLY|O_NOFOLLOW,0o600);
      try{
        try{fs.writeFileSync(fd,text);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
        fs.renameSync(tmp,target);
      }finally{try{fs.unlinkSync(tmp)}catch{}}
    }
  };
}

// Authenticated challenge and commit. A stale file, a new code, or an old
// process cannot answer a new challenge. No commit is automatically replayed.
function serve({box,key,host,now=Date.now}){
  let current=null,last='',reading=false,closed=false;
  const seen=new Set();
  async function reply(msg,owner){
    const text=await L.seal(key,'reply',msg);
    if(!closed&&current===owner)box.write(text);
  }
  function stop(){
    if(current?.controller)current.controller.abort();
    current=null;
  }
  async function receive(data){
    if(!data||!L.hex(data.id,40))return;
    const {id,kind}=data;
    if(kind==='cancel'){
      keys(data,'kind id');
      if(current?.id===id)stop();
      return;
    }
    if(kind==='pair'){
      // No eligible decision is needed to check the connection. A pairing
      // challenge never carries a quote or enables a commit.
      keys(data,'kind version id');
      if(seen.has(id)||seen.size>=512||current?.controller&&!current.done)return;
      seen.add(id);
      const owner=current={id,challenge:L.token()};
      const status=data.version!==2?'incompatible':host?'ready':'offline';
      await reply({kind:'paired',version:2,id,challenge:owner.challenge,status,
        modes:status==='ready'?['story','tactical']:[]},owner);
      return;
    }
    if(kind==='offer'||kind==='review'){
      // v1 clients are still able to return to their local controls. They
      // cannot authorize a v2 operation without first seeing its allowance.
      if(kind==='offer')keys(data,'kind id fingerprint');
      else keys(data,'kind id version fingerprint session operation mode');
      valid(L.hex(data.fingerprint));
      if(seen.has(id)||seen.size>=512)return;
      seen.add(id);
      if(current?.controller&&!current.done)return;
      const owner=current={id,fingerprint:data.fingerprint,challenge:L.token(),expires:now()+30000};
      if(kind==='offer'){
        await reply({kind:'challenge',id,challenge:owner.challenge,live:false},owner);
        return;
      }
      let status='incompatible',review=null;
      if(data.version===2&&['story','tactical'].includes(data.mode)&&L.hex(data.session)&&L.hex(data.operation)){
        if(!host)status='offline';
        else try{
          const {mode,session,operation}=data;
          review=host.quote({mode,session,operation});
          owner.details={mode,session,operation};
          owner.review=review;
          owner.proof=L.digest([id,owner.challenge,owner.fingerprint,review]);
          status='ready';
        }catch(e){status=['budget','busy','duplicate'].includes(e.code)?e.code:'unavailable'}
      }
      await reply({kind:'reviewed',version:2,id,challenge:owner.challenge,status,review},owner);
      return;
    }
    const owner=current;
    if(kind!=='commit'||!host||!owner?.review||owner.controller||owner.id!==id||now()>owner.expires)return;
    keys(data,'kind id challenge request consent proof');
    valid(owner.challenge===data.challenge&&data.consent==='one-paid-request'&&owner.proof===data.proof);
    valid(owner.fingerprint===L.digest(L.validate(data.request))&&
      Object.keys(owner.details).every(k=>data.request[k]===owner.details[k]));
    const controller=owner.controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),14500);
    // Service the incoming cancellation file while the provider is pending.
    Promise.resolve().then(()=>host.rank({request:data.request,consent:data.consent,review:owner.review},controller.signal))
      .catch(()=>({status:'unavailable'})).then(async result=>{
        if(closed||owner!==current)return;
        const value=controller.signal.aborted?{status:'cancelled'}:result;
        await reply({kind:'result',id,challenge:owner.challenge,value},owner);
      }).catch(()=>{}).finally(()=>{owner.done=true;clearTimeout(timer)});
  }
  async function poll(){
    if(reading||closed)return;
    reading=true;
    try{
      const wire=box.read();
      if(!wire||wire===last)return;
      last=wire;
      const data=await L.open(key,'ask',wire);
      if(!closed)await receive(data);
    }catch{/* Partial, stale and unauthenticated files have no effect. */}
    finally{reading=false}
  }
  return {poll,close(){closed=true;stop()}};
}

async function main(args){
  valid((args.length===2||args.length===5&&args[2]==='--live'&&args[3]==='--model')&&
    args[0]==='--folder'&&process.stdout.isTTY&&process.stdin.isTTY);
  const box=mailbox(args[1]),live=args.length===5;
  let host;
  if(live){
    const directory=path.resolve(__dirname,'../private/dm-usage');
    fs.mkdirSync(path.dirname(directory),{mode:0o700,recursive:true});
    host=configure({consent:true,keyring:true,openai:{model:args[4],directory},
      onFailure:reason=>console.warn('Ask DM - '+reason)});
  }
  const code=randomBytes(16).toString('hex');
  const service=serve({box,key:await L.pairing(code),host});
  console.log(live?'Ask DM enabled for explicit requests. Maximum 3 per play, 12 total.':'Offline pairing only. No provider requests.');
  console.log('Temporary pairing code  '+code.match(/.{4}/g).join('-'));
  console.log('Keep this terminal open. Ctrl+C disconnects the phone.');
  const timer=setInterval(service.poll,400);
  function close(){clearInterval(timer);service.close()}
  process.once('SIGINT',close);process.once('SIGTERM',close);process.once('SIGHUP',close);
}
if(require.main===module)main(process.argv.slice(2)).catch(()=>{
  console.error('Cannot start. Use a terminal and a dedicated shared folder. Run node campaign/dm-desktop.cjs --folder PATH [--live --model MODEL].');
  process.exitCode=1;
});
module.exports={mailbox,serve};
