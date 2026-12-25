'use strict';
// Only a disposable desktop browser context. No device, saves or listeners.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const P=require('../campaign/offline/pack/index.cjs'),pack=P.compile(),m=pack.manifest;
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const script=__dirname+'/../campaign/offline/pack/install.js';
const indexPin=hash(JSON.stringify(m.files.map(f=>[f.key,f.offset,f.size,f.sha256])));
const rows=[];
for(let at=0;at<m.size;at+=m.chunkSize)rows.push(P.chunk(pack,m.generation,at));
const pins=Buffer.concat(rows.map(r=>Buffer.from(r.sha256,'hex'))).toString('base64');
if(process.argv.includes('--pins')){
 console.log(indexPin);console.log(pins);process.exit(0);
}
const installer=fs.readFileSync(script,'utf8');
assert(installer.includes("'"+indexPin+"'")&&installer.includes("'"+pins+"'"));
function driver(){
 onmessage=async({data:{op,manifest,parts}})=>{
  const api=HouseInstall;
  try{
   if(op==='load'){
    const app=await api.load();const ok=app?.revision===manifest.revision&&app.rules===manifest.rules;
    app?.close();return postMessage(ok);
   }
   if(op==='offset')return postMessage(await api.offset(manifest));
   if(op==='abort'){
    // Fault injection only in this disposable worker. Interrupt the actual
    // activation transaction after its verified copy has been queued.
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
     const result=put.call(this,value,key);
     if(key[1]==='verified'){this.transaction.abort();IDBObjectStore.prototype.put=put}
     return result;
    };
   }
   const {offset,runtime}=await api.append(manifest,parts);
   const ready=!!runtime&&runtime.revision===manifest.revision&&runtime.rules===manifest.rules;
   runtime?.close();postMessage([offset,ready]);
  }catch{postMessage('rejected')}
 };
}
async function run(){
 const source=require('../campaign/offline/runtime/bundle.cjs').build()+'\n'+installer+'\n;('+driver+')()';
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--disable-background-networking','--no-sandbox']});
 try{
  const ctx=await browser.newContext({offline:true,serviceWorkers:'block'}),page=await ctx.newPage();
  // Synthetic secure origin provides IndexedDB and Web Crypto. No network.
  const url='https://offline.invalid/';
  await ctx.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:'<!doctype html>'}):r.abort());
  await page.goto(url);
  await page.evaluate(s=>{window.workerURL=URL.createObjectURL(new Blob([s],{type:'text/javascript'}))},source);
  const restart=()=>page.evaluate(()=>{window.worker?.terminate();window.worker=new Worker(window.workerURL)});
  const send=(op,parts,manifest=m)=>page.evaluate(data=>new Promise((resolve,reject)=>{
   worker.onmessage=e=>resolve(e.data);worker.onerror=()=>reject(Error('Worker failed'));worker.postMessage(data);
  }),{op,manifest,parts});
  const eq=assert.deepEqual,bad='rejected';
  await restart();
  eq(await send('load'),false);
  const wrong=structuredClone(m);wrong.files[4].sha256='a'.repeat(64);
  eq(await send('offset',null,wrong),bad);
  eq(await send('append',rows.slice(0,2)),[2*m.chunkSize,false]);
  await restart();
  eq(await send('load'),false);
  eq(await send('offset'),2*m.chunkSize);
  eq(await send('append',[rows[0]]),bad);
  const bytes=Buffer.from(rows[3].data,'base64');bytes[1]^=1;
  const fake={...rows[3],data:bytes.toString('base64'),sha256:hash(bytes)};
  eq(await send('append',[rows[2],fake]),bad);
  eq(await send('offset'),2*m.chunkSize);
  let i=2;
  while(i+16<rows.length){
   eq(await send('append',rows.slice(i,i+16)),[(i+16)*m.chunkSize,false]);i+=16;
  }
  eq(await send('abort',rows.slice(i)),bad);
  await restart();
  eq(await send('offset'),i*m.chunkSize);
  eq(await send('load'),false);
  eq(await send('append',rows.slice(i)),[m.size,true]);
  eq(await send('append',[rows[0]]),bad);
  eq(await send('append',[rows[0]],{...m,reader:40}),bad);
  await restart();
  eq(await send('load'),true);eq(await send('offset'),m.size);
  const result={task:'2.3',origin:'disposable offline Chromium classic worker',version:browser.version(),
   generation:m.generation,bytes:m.size,chunks:rows.length,resume:2*m.chunkSize,abortResume:i*m.chunkSize,
   interrupted:true,changedIndexDenied:true,rehashDenied:true,staleDenied:true,wrongReaderDenied:true,
   atomicActivation:true,coldReopen:true,installer:hash(installer)};
  if(process.argv.includes('--record'))fs.writeFileSync(__dirname+'/../evidence/production/death-house-offline/r2/chat3/install.json',JSON.stringify(result,null,1)+'\n');
  console.log(JSON.stringify(result));
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.message.slice(0,140),e.stack.split('\n').filter(x=>x.includes('offline-pack-install.cjs:')).map(x=>x.slice(-72)));process.exitCode=1});
