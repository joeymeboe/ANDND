'use strict';
// Only the numeric retention and scheduling settings of the reviewed sender
// may vary. Never execute an unrecognized source in the test context.
const assert=require('node:assert/strict'),vm=require('node:vm');
const {hash}=require('../../../campaign/offline/sync/common.cjs');
function settings(source){
 const limit=Number(source.match(/,limit=(\d+);/)?.[1]);
 const delay=Number(source.match(/kick\(delay=(\d+)\)/)?.[1]);
 const retry=Number(source.match(/retry=(\d+);/)?.[1]);
 if(!(limit>=2&&limit<=6&&delay>=1000&&delay<=10000&&retry>=2000&&retry<=30000))return;
 const normalized=source.replace(',limit='+limit+';',',limit=6;')
  .replace('kick(delay='+delay+')','kick(delay=2000)').replaceAll('retry='+retry+';','retry=4000;');
 if(hash(normalized)==='43c4bf74ea9d892b3e91acd2d99eb0c34bf9f9065ed42a27f77c663fc233db05')
  return {limit,delay,retry};
}
function exercise(source){
 const options=settings(source);
 assert(options);
 const {limit,delay,retry}=options;
 const storage=new Map(),key='andnd.performance.v1';
 function boot(){
  const c=vm.createContext({storage},{microtaskMode:'afterEvaluate'});
  const run=text=>vm.runInContext(text,c,{timeout:1000});
  run(`const document={hidden:false,addEventListener(){}};
   const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
   let task,wait,ack=false;
   function setTimeout(fn,d){task=fn;wait=d;return 1}
   function clearTimeout(){task=null}
   `+source+`
   const out=PerfDelivery,sent=[];
   out.attach(r=>{sent.push(r[2][0][0]);return ack});
   out.enabled(true);`);
  return run;
 }
 const first=boot();
 assert.equal(first('out.enqueue([1,2,[["invalid"]]])'),false);
 first('for(let i=0;i<'+(limit+1)+';i++)out.enqueue([1,2,[Array(80).fill(i)]])');
 assert.equal(JSON.parse(storage.get(key)).length,limit);
 const run=boot();
 assert.equal(run('out.status().pending'),limit);
 assert.equal(run('wait'),delay);
 run('task()');
 assert.equal(run('wait'),retry*2);
 assert.equal(run('out.status().pending'),limit);
 run('ack=true;task()');
 assert.equal(run('sent.join()'),'1,1');
 assert.equal(run('wait'),retry);
 assert.equal(run('out.status().pending'),limit-1);
 run('out.enabled(false)');
 assert.equal(storage.size,0);assert.equal(run('task'),null);
 return options;
}
module.exports={settings,exercise};
