'use strict';
// One lazily prepared House per desktop process. Compile the fixed, approved
// data and replay transactions off the foreground game listener. The worker
// receives neither TLS credentials nor a directory chosen by a phone.
const {Worker,parentPort,workerData}=require('node:worker_threads');

function run(directory){
  const pack=require('./pack/index.cjs');
  const {check,keys,token}=require('./sync/common.cjs');
  const house=pack.compile(),{manifest}=house;
  const dm=require('../dm-house43.cjs').open();
  check(dm.revision===manifest.revision&&dm.rules===manifest.rules);
  const sync=require('./sync/desktop.cjs').open({directory,dm,generation:manifest.generation});
  function answer(q){
    check(q.v===2);
    if(q.op==='sync'){
      // The sync reader verifies generation, rules, journal owner and
      // command history. Only the enrolled phone's specific play ID enters.
      check(token(q.play));
      return {status:'sync',sync:sync.handle(q)};
    }
    keys(q,['op','v','generation','offset'],['count']);
    const {generation,offset,count=1}=q;
    check(q.op==='house-read'&&generation===manifest.generation&&
      Number.isSafeInteger(offset)&&offset>=0&&offset<manifest.size&&
      Number.isSafeInteger(count)&&count>=1&&count<=16);
    // Amortize the TLS handshake while preserving the pack's individual
    // hashes and byte offsets. A cancelled read may resume at any byte.
    const chunks=[];
    for(let at=offset;chunks.length<count&&at<manifest.size;at+=manifest.chunkSize)
      chunks.push(pack.chunk(house,generation,at));
    return Object.hasOwn(q,'count')?{status:'house',chunks}:{status:'house',chunk:chunks[0]};
  }
  parentPort.on('message',q=>{
    if(q===null){sync.close();parentPort.close();return}
    try{parentPort.postMessage(answer(q))}
    catch{parentPort.postMessage(null)}
  });
  parentPort.postMessage(manifest);
}

function open({directory}){
  let thread,ready,pending,closed=false,validating=null,finished=null;
  function start(){
    const worker=thread=new Worker(__filename,{workerData:{directory}});
    ready=new Promise(resolve=>{
      worker.once('message',manifest=>{
        resolve(manifest);
        worker.on('message',body=>{
          pending?.(body);pending=null;
        });
      });
      // A missing generation, unavailable disk or failed adapter must not
      // break authenticated hosted play. Retry on the next v2 hello.
      worker.on('error',()=>{});
      worker.once('exit',()=>{
        resolve(null);thread=null;
        pending?.(null);pending=null;
      });
    });
  }
  async function hello(){
    if(closed)return null;
    if(!thread)start();
    // Leave the original foreground hello usable even on a very slow cold
    // start. The next probe can advertise an already prepared generation.
    let timeout;
    try{return await Promise.race([ready,new Promise(resolve=>{timeout=setTimeout(()=>resolve(null),5000)})])}
    finally{clearTimeout(timeout)}
  }
  function handle(q){
    // The native bridge permits one foreground exchange. In particular an
    // interrupted upload cannot leave more work queued behind its commit.
    if(closed||!thread)return null;
    const last=q.op==='sync'&&q.kind==='snapshot'&&typeof q.data==='string'&&q.offset+q.data.length===q.total;
    const identity=last?JSON.stringify(q):null;
    const waiting={status:'sync',sync:{state:'checking',play:q.play,transfer:q.transfer}};
    if(last&&finished?.identity===identity){
      const {body}=finished;finished=null;return body;
    }
    if(pending)return validating&&q.op==='sync'?waiting:null;
    return new Promise(resolve=>{
      thread.postMessage(q);
      if(!last){pending=resolve;return}
      // A cold restore can outlive the TLS deadline. Keep one validation
      // running and let the phone come back for its exact durable result.
      validating=true;
      let detached=false;
      const timer=setTimeout(()=>{detached=true;resolve(waiting)},12000);
      pending=body=>{
        clearTimeout(timer);validating=false;
        if(detached&&body?.sync?.state==='held')finished={identity,body};
        else resolve(body);
      };
    });
  }
  function close(){
    closed=true;
    if(thread)return new Promise(resolve=>{
      thread.once('exit',resolve);
      thread.postMessage(null);
    });
  }
  return {hello,handle,close};
}

if(require.main===module&&parentPort)run(workerData.directory);
module.exports={open};
