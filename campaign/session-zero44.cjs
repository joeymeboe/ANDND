// One pinned Android installation over the desktop's ZeroTier IPv4 interface.
// One TLS connection per request. A transport retry can never replay a move.
'use strict';
const tls=require('node:tls'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {isIPv4}=require('node:net');
const {createHash,timingSafeEqual}=require('node:crypto');
const {update}=require('./zero-updates45.cjs');
const {zeroTier,gameReply}=require('./reply-limits.cjs');
const {ownerOnly}=require('./session-journal40.cjs');
const mapMagic=require('./magic-map-reply.cjs');

function endpoint(dir){
  ownerOnly(dir,true);
  function read(file){
    const name=path.join(dir,file);
    ownerOnly(name);
    return fs.readFileSync(name,'utf8');
  }
  const config=JSON.parse(read('endpoint.json')),peer=read('phone.ip').trim();
  if(!/^zt[a-z0-9]{1,13}$/.test(config.interface)||!isIPv4(config.address)||!isIPv4(peer)||
    peer===config.address||config.port!==38744)throw Error('Invalid endpoint');
  return {...config,peer,dir,key:read('server.key'),cert:read('server.crt')};
}
function present(c){
  return (os.networkInterfaces()[c.interface]||[]).some(n=>
    n.family==='IPv4'&&!n.internal&&n.address===c.address&&n.netmask===c.netmask);
}
function accept(dir,token,hello){
  const name=path.join(dir,'client.sha256');
  const digest=createHash('sha256').update(token,'ascii').digest();
  // Only a hello from the configured phone address may enroll. Never
  // replace a different device or silently reset a damaged registration.
  if(hello&&!fs.existsSync(name)){
    fs.writeFileSync(name,digest,{flag:'wx',mode:0o600,flush:true});
  }
  ownerOnly(name);
  const pinned=fs.readFileSync(name);
  return pinned.length===digest.length&&timingSafeEqual(digest,pinned);
}
// Only authenticated game requests reach this path. Capabilities are
// separate from both the game command and the host's transport limits.
const playReply=mapMagic.wrap(function(session,id,q){
  const {magic,orbit,floor,stride,routine,rolls,rollOperation,...command}=q;
  if(Object.hasOwn(q,'rolls')&&rolls!==1||Object.hasOwn(q,'rollOperation')&&
      (rolls!==1||q.op!=='resume'||typeof rollOperation!=='string'||!/^[0-9a-f]{32}$/.test(rollOperation)))
    throw Error('Unsupported roll request.');
  if(Object.hasOwn(q,'routine')&&routine!==1)throw Error('Unsupported choice protocol.');
  const camera=orbit===1&&floor===1?2:orbit===1;
  return gameReply(id,session.handle(command,magic===1,camera,zeroTier,camera===2&&stride===1,routine===1,rolls===1,rollOperation));
});
function validPerformance(r){
  const integer=n=>Number.isInteger(n)&&n>=-1&&n<=2147483647;
  if(!Array.isArray(r)||!Number.isInteger(r[1])||r[1]<1||!Array.isArray(r[2])||
     !r[2].length||r[2].length>23||!r[2].every(row=>
       Array.isArray(row)&&row.length===80&&row.every(integer)))return false;
  if(r[0]===1)return r.length===3&&r[1]<=4;
  return r[0]===2&&r.length===4&&r[1]<=8&&Array.isArray(r[3])&&r[3].length<=96&&
    r[3].every(e=>Array.isArray(e)&&e.length===9&&e.every(integer)&&
      e[0]>0&&e[1]>=0&&e[2]>0&&e[2]<=96&&e[3]>=0&&(e[4]===-1||e[4]>=e[3])&&
      e[5]>=0&&e[5]<=8&&e[6]>=0&&e[6]<=63);
}
// Read-only interpretation of the bounded numeric vocabulary. Shared by the
// deployed receiver and CLI. No dependency on the game, saves or a provider.
const resumeLabels=['','resume','worker readiness','wait screen','desktop download','worker queue',
  'checkpoint lookup','checkpoint validation','journal read','save recovery','restoring state','history replay',
  'worker reply','reply decoding','reply validation','applying state','world preparation','first frame',
  'controls ready','first input','desktop reply','background checkpoint scheduled','control activation',
  'opening reader','launch to tap'];
function duration(e){return e[4]<0?null:e[4]-e[3]}
function resumeTimelines(events){
  return events.filter(e=>e[2]===1).map(root=>{
    const children=events.filter(e=>e[1]===root[0]);
    const blocks=children.filter(e=>e[2]>=2&&e[2]<=23&&![3,18,19,21].includes(e[2])&&e[5]!==8);
    const closed=blocks.filter(e=>e[4]>=0&&e[3]>=root[3]&&(root[4]<0||e[4]<=root[4]));
    let until=root[3],covered=0,overlap=false;
    const totals=new Map();
    for(const e of closed.sort((a,b)=>a[3]-b[3])){
      const ms=Math.max(0,e[4]-Math.max(until,e[3]));
      if(ms!==duration(e))overlap=true;
      covered+=ms;until=Math.max(until,e[4]);
      totals.set(e[2],(totals.get(e[2])||0)+ms);
    }
    const [stage,ms]=[...totals].sort((a,b)=>b[1]-a[1])[0]||[];
    const total=duration(root),missing=total===null?null:total-covered;
    const ready=children.some(e=>e[2]===18&&e[5]===1);
    const outcome=root[6]===15?'interrupted before restart, duration unavailable':
      root[5]===1&&ready?'controls usable':['pending','completion unverified','failed','cancelled','deferred','rejected','superseded','unknown'][root[5]]||'unknown';
    const confident=!!ms&&!overlap&&missing!==null&&missing<ms&&closed.length===blocks.length&&root[6]!==15;
    const foreground=confident?'slowest measured stage '+resumeLabels[stage]+' '+ms+' ms':
      'blocking cause unresolved'+(overlap?' (overlap)':missing?' ('+missing+' ms unmeasured)':'');
    const description='Resume · '+outcome+(total===null||root[6]===15?'':' in '+total+' ms')+' · '+foreground+
      (children.some(e=>e[5]===8)?' · background work excluded':'');
    return {root,children,total,stage:confident?stage:null,ms:confident?ms:null,description,ready};
  });
}
function diagnosis(report){
  if(!validPerformance(report))throw Error('Bad diagnostic report');
  const [,trigger,rows,events=[]]=report,lines=[];
  const latest=resumeTimelines(events).at(-1);
  if(latest&&[6,8].includes(trigger))lines.push(latest.description);
  const gap=Math.max(-1,...rows.filter(r=>r[15]!==4).map(r=>r[4]));
  const wait=Math.max(-1,...rows.filter(r=>r[15]!==4).map(r=>r[57]));
  if(wait>=100)lines.push('Save wait '+wait+' ms'+(gap>=0?' · maximum observed frame gap '+(gap/1000).toFixed(1)+' ms':''));
  if(gap>=100000)lines.push('Frame gap '+(gap/1000).toFixed(1)+' ms · cause unconfirmed');
  const notable={36:'display opportunity',61:'rendering',65:'worker',66:'saving',68:'transport',72:'storage',76:'deferred input',80:'input latency'};
  const recent=events.filter(e=>e[5]!==8&&e[2]!==67).slice(-32);
  const slow=recent.filter(e=>notable[e[2]]&&duration(e)>=100).sort((a,b)=>duration(b)-duration(a))[0];
  if(slow)lines.push('Observed '+notable[slow[2]]+' '+duration(slow)+' ms · association only');
  const causes={16:'no tap handler observed',17:'disabled control',23:'input deferred for acknowledgement',
    31:'storage failure',32:'worker failure',33:'transport failure',34:'rejected target',
    36:'interrupted launch',37:'repeated unhandled taps',38:'exception',39:'rejected promise',
    53:'deferred input timed out',54:'context lost',59:'visible result unverified',61:'worker rejected action'};
  const issue=recent.findLast(e=>causes[e[6]]||[2,4,5].includes(e[5]));
  if(issue)lines.push('Observed '+(causes[issue[6]]||({2:'failure',4:'deferral',5:'rejection'})[issue[5]])+' · stage '+issue[2]);
  if(events.some(e=>e[1]&&!events.some(p=>p[0]===e[1])))lines.push('Incomplete event history');
  return lines.join('\n')||'Cause unresolved · insufficient timing evidence';
}
function saveDiagnosis(file,report){
  ownerOnly(file);
  if(path.basename(file)!==createHash('sha256').update(JSON.stringify(report)).digest('hex')+'.json')
    throw Error('Report digest mismatch');
  const text=diagnosis(report)+'\n',tmp=file+'.summary.tmp';
  try{
    fs.writeFileSync(tmp,text,{flag:'wx',mode:0o600});
    fs.renameSync(tmp,file+'.summary');
  }finally{fs.rmSync(tmp,{force:true})}
}
// Only the negotiated numeric trace crosses into this store. Content-addressing
// makes retries (including cancellation after the write) idempotent.
function receivePerformance(dir,q,schema){
  const r=q.report;
  if(Object.keys(q).length!==3||q.v!==1||!validPerformance(r)||r[0]>schema)
    throw Error('Invalid trace');
  const bytes=JSON.stringify(r);
  const name=createHash('sha256').update(bytes).digest('hex')+'.json';
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  ownerOnly(dir,true);
  const target=path.join(dir,name);
  if(fs.existsSync(target)){
    ownerOnly(target);
    if(fs.readFileSync(target,'utf8')!==bytes)throw Error('Bad receipt');
  }else{
    const tmp=path.join(dir,'.pending');
    fs.rmSync(tmp,{force:true});
    fs.writeFileSync(tmp,bytes,{flag:'wx',mode:0o600,flush:true});
    fs.renameSync(tmp,target);
  }
  const others=fs.readdirSync(dir).filter(f=>f!==name&&/^[0-9a-f]{64}\.json$/.test(f));
  if(others.length>63){
    const history=others.map(f=>path.join(dir,f)).map(file=>({file,time:ownerOnly(file).mtimeNs}));
    history.sort((a,b)=>a.time>b.time?-1:a.time<b.time?1:0);
    for(const entry of history.slice(63)){
      fs.unlinkSync(entry.file);
      try{fs.rmSync(entry.file+'.summary',{force:true})}catch{}
    }
  }
  // A missing or failed summary can be rebuilt from the durable receipt.
  setImmediate(()=>{try{if(!fs.existsSync(target+'.summary'))saveDiagnosis(target,r)}catch{}});
  return {status:'performance',received:1};
}
function serve(c,session,available,dm=null,packs=null,offline=null,expeditions=null){
  const validPeer=socket=>socket.localAddress===c.address&&socket.remoteAddress===c.peer&&available();
  let syncPeer=null,expeditionPeer=null,performancePeer=null,performanceSchema=1;
  const host=tls.createServer({key:c.key,cert:c.cert,minVersion:'TLSv1.2',handshakeTimeout:6000},socket=>{
    socket.on('error',()=>socket.destroy());
    socket.setTimeout(8000,()=>socket.destroy());
    if(!validPeer(socket))return socket.destroy();
    const chunks=[];
    let size=0;
    async function input(chunk){
      size+=chunk.length;
      if(size>65536)return socket.destroy();
      chunks.push(chunk);
      const end=chunk.indexOf(10);
      if(end<0)return;
      socket.off('data',input);
      if(end!==chunk.length-1||!validPeer(socket))return socket.destroy();
      try{
        const {id,token,request:q}=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
        if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id)||
           typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||!q||typeof q!=='object')return socket.destroy();
        const reply=body=>socket.end(JSON.stringify({id,...body})+'\n');
        const hello=q.op==='hello'&&q.version===44;
        if(!accept(c.dir,token,hello))return reply({status:'denied'});
        const peer=()=>createHash('sha256').update(socket.remoteAddress+'\0'+token).digest('hex');
        if(hello){
          const graphics=q.magic===1?{magic:1}:{};
          performancePeer=null;
          if(c.performanceDir&&q.performance===1){
            performancePeer=peer();graphics.performance=1;
            performanceSchema=q.perfSchema===2?2:1;
            if(performanceSchema===2)graphics.perfSchema=2;
          }
          if(q.orbit===1)graphics.orbit=1;
          if(q.routine===1)graphics.routine=1;
          if(q.rolls===1)graphics.rolls=1;
          if(q.ruleEffects===1&&session.ruleEffects===true)graphics.ruleEffects=1;
          if(q.orbit===1&&q.floor===1)graphics.floor=1;
          if(graphics.floor&&q.stride===1)graphics.stride=1;
          Object.assign(graphics,mapMagic.negotiate(q));
          if(packs&&q.packs===1){
            graphics.packs=1;
          }
          expeditionPeer=null;
          if(expeditions&&q.expeditionBackup===1){
            expeditionPeer=peer();graphics.expeditionBackup=1;
            if(q.expeditionRead===1)graphics.expeditionRead=1;
          }
          syncPeer=null;
          if(offline&&q.sync===2){
            let manifest;
            try{manifest=await offline.hello()}catch{/* Hosted play remains available. */}
            if(socket.destroyed||!validPeer(socket))return socket.destroy();
            if(!accept(c.dir,token,false))return reply({status:'denied'});
            if(manifest&&Buffer.byteLength(JSON.stringify(manifest))<=65536){
              syncPeer=peer();
              graphics.sync=2;graphics.batch=1;graphics.manifest=manifest;
              if(q.snapshot===1)graphics.snapshot=1;
            }
          }
          if(q.reasoning===1&&q.dm===48&&dm?.reasoning===1)graphics.reasoning=1;
          if(typeof session.rules==='boolean')graphics.rules=Number(session.rules);
          if(dm&&q.dm===48)return reply({status:'ready',...graphics,dm:48,plan:dm.capability()||'signed-out'});
          const plan=dm&&q.dm===47?dm.capability():null;
          return reply(plan?{status:'ready',...graphics,dm:47,plan}:{status:'ready',...graphics});
        }
        if(q.op==='performance'){
          if(!c.performanceDir||performancePeer!==peer())return reply({status:'unavailable'});
          try{return reply(receivePerformance(c.performanceDir,q,performanceSchema))}
          catch{return reply({status:'unavailable'})}
        }
        if(q.op==='expedition-backup'){
          if(!expeditions||q.v!==1||expeditionPeer!==peer())return reply({status:'unavailable'});
          try{return reply(expeditions.handle(expeditionPeer,q))}
          catch{return reply({status:'unavailable'})}
        }
        if(q.op==='house-read'||q.op==='sync'){
          if(!offline||q.v!==2||syncPeer!==peer())return reply({status:'unavailable'});
          // A replay may take longer than initial request framing. Stay
          // within the native TLS read timeout and bound every batch.
          socket.setTimeout(40000);
          let body;
          try{body=await offline.handle(q)}catch{/* Let the phone retain its unconfirmed work. */}
          if(socket.destroyed||!validPeer(socket))return socket.destroy();
          if(!accept(c.dir,token,false))return reply({status:'denied'});
          if(!body||syncPeer!==peer())return reply({status:'unavailable'});
          const line=JSON.stringify({id,...body});
          if(Buffer.byteLength(line)>1024*1024)return reply({status:'unavailable'});
          return socket.end(line+'\n');
        }
        if(dm&&require('./ask-dm47.cjs').commands.includes(q.op)){
          try{return reply({status:'dm',dm:dm.handle(peer(),q)})}
          catch{return reply({status:'dm',dm:{state:'unknown',used:q.op!=='dm-review'}})}
        }
        if(packs&&(require('./content-packs/transfer.cjs').commands.includes(q.op))){
          try{return reply({status:'content',content:(packs).handle(peer(),q)})}
          catch{return reply({status:'unavailable'})}
        }
        if(q.op==='update'||q.op==='update-receipt')return update(c.dir,socket,id,q);
        if(!['new','resume','choose','rules'].includes(q.op)||q.op==='new'&&q.draft?.creator!==2)
          return reply({status:'unavailable'});
        let line;
        try{line=playReply(session,id,q)}catch{return reply({status:'unavailable'})}
        socket.end(line+'\n');
      }catch{socket.destroy()}
    }
    socket.on('data',input);
  });
  host.maxConnections=8;
  host.on('connection',socket=>{
    socket.on('error',()=>socket.destroy());
    if(!validPeer(socket))socket.destroy();
  });
  return host;
}
function main(){
  process.umask(0o077);
  const root=path.resolve(__dirname,'../private');
  const c=endpoint(path.join(root,'zerotier44'));
  c.performanceDir=path.join(root,'phone-performance');
  const packs=require('./content-packs/transfer.cjs').open(path.join(root,'phone-content'));
  const directory=path.join(root,'phone-campaigns');
  const session=require('./session-desktop40.cjs').openPlaytest(directory);
  let server,dm=null,offline=null,expeditions=null;
  try{expeditions=require('./party73-sync.cjs').open(path.join(root,'phone-expeditions'))}
  catch{/* A missing backup destination must never block the existing service. */}
  try{offline=require('./offline/transport.cjs').open({directory})}
  catch{/* An unavailable offline adapter leaves the hosted service usable. */}
  try{
    const adapter=require('./chatgpt47.cjs').open({root});
    if(adapter)dm=require('./ask-dm47.cjs').create(session,adapter);
  }catch{/* Optional desktop service. Ordinary play requires no grant. */}
  function check(){
    if(!present(c)){
      if(server){server.close();server=null;console.log('Waiting for ZeroTier.')}
      return;
    }
    if(server)return;
    const next=server=serve(c,session,()=>present(c),dm,packs,offline,expeditions);
    next.on('error',()=>{next.close();if(next===server)server=null;console.error('Game listener unavailable. Retrying.')});
    next.listen({host:c.address,port:c.port,exclusive:true},()=>console.log('ANDND ready on ZeroTier with signed updates.'));
  }
  const timer=setInterval(check,10000);
  check();
  const stop=async()=>{
    clearInterval(timer);server?.close();dm?.close();packs.close();
    await offline?.close();session.close();process.exit(0);
  };
  process.once('SIGTERM',stop);process.once('SIGINT',stop);
}
if(require.main===module){
  try{main()}catch{console.error('ANDND cannot open the local endpoint or campaign.');process.exitCode=1}
}
module.exports={serve,endpoint,present,playReply,validPerformance,resumeLabels,resumeTimelines,diagnosis,saveDiagnosis};
