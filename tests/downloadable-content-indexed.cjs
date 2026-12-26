'use strict';
// Actual IndexedDB, disposable WebView-style storage and the real transfer
// handler. Simulate a browser losing its Web Storage mirror and interrupting
// a strict write. All offers, keys and one temporary profile belong to this run.
const A=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const root=process.cwd(),source=id=>require(path.join(root,id));
const {Area}=source('campaign/game-runtime.cjs');
const {build}=source('tests/overnight-packs-compat-fixture.cjs');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-indexed36-'));
const desk=source('campaign/content-packs/transfer.cjs').open(temp);
const peer=Area.hash('indexed-fixture'),url='https://appassets.androidplatform.net/pack-test.html';
let browser,drop=false,receipts=0;
function approve(revision){
  const {bundle,policy}=build('indexed-fixture',{revision});return desk.approve(bundle,policy).digest;
}
async function run(){
  browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/andnd157/browser',
    args:['--disable-background-networking','--disable-gpu']});
  const p=await browser.newPage({offline:true});
  const read=id=>fs.readFileSync(path.join(root,'game',id+'.js'),'utf8');
  const staged=id=>fs.readFileSync(path.join(__dirname,'../game/content-packs',id+'.js'),'utf8');
  const html='<!doctype html><script>'+[read('area'),staged('compat'),staged('install')].join('\n;')+'</script>';
  await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
  await p.exposeFunction('exchange',q=>{
    const reply=desk.handle(peer,q);
    if(q.op==='content-receipt'){
      receipts++;
      if(drop)throw Error('fixture drop');
    }
    return reply;
  });
  async function boot(legacy=false){
    await p.goto(url);
    await p.evaluate(async old=>{
      // Exercise the old storage interface without constructing a checkpoint.
      const storage=old?{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),
        removeItem:k=>localStorage.removeItem(k)}:localStorage;
      window.app=ContentPackInstaller(Area,{exchange,storage});
      await app.ready();
    },legacy);
  }
  const check=()=>p.evaluate(()=>[app.read()?.digest,app.previous()?.digest]);
  const put=()=>p.evaluate(async()=>{const next=await app.check();await app.install(next)});
  const rollback=()=>p.evaluate(async()=>{await app.rollback()});
  const clear=()=>p.evaluate(()=>localStorage.clear());
  const faults=[];
  async function cut(){
    await p.evaluate(()=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args){
        const req=put.apply(this,args);
        if(this.name==='verified'){
          IDBObjectStore.prototype.put=put;
          window.lastMode=this.transaction.durability;
          req.addEventListener('success',()=>this.transaction.abort());
        }
        return req;
      };
    });
    await A.rejects(rollback);
    A.equal(await p.evaluate(()=>lastMode),'strict');faults.push('abort');
  }
  await boot(true);
  const one=approve(1);await put();const two=approve(2);await put();
  await boot();A.deepEqual(await check(),[two,one]);
  await cut();await boot();A.deepEqual(await check(),[two,one]);
  const old=await p.evaluate(()=>localStorage.getItem('andnd.content.v1'));
  await rollback();A.deepEqual(await check(),[one,two]);
  await p.evaluate(raw=>{
    localStorage.setItem('andnd.content.v1',raw);
    localStorage.setItem('andnd.content.v1.stage',JSON.stringify(JSON.parse(raw).active));
  },old);
  await boot();await p.evaluate(()=>app.reconcile());A.deepEqual(await check(),[one,two]);
  await clear();await boot();A.deepEqual(await check(),[one,two]);
  await cut();await boot();A.deepEqual(await check(),[one,two]);
  const three=approve(3);drop=true;await A.rejects(put);drop=false;
  await clear();await boot();A.equal((await check())[0],one);
  await p.evaluate(()=>app.reconcile());A.deepEqual(await check(),[three,one]);
  A.equal(receipts,3);
  let previous=three;
  for(let i=4;i<=7;i++){
    const current=approve(i);await put();await clear();await boot();
    A.deepEqual(await check(),[current,previous]);previous=current;
  }
  const rows=await p.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('andnd.content.installs.1',1);
    req.onerror=reject;req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('verified','readwrite',{durability:'strict'});
      const table=tx.objectStore('verified'),get=table.get('sets');let count;
      get.onsuccess=()=>{
        const current=get.result,keys=Object.keys(current.rows);
        count=keys.length;
        current.rows[keys.find(k=>k.includes(app.read().digest))]='broken';
        table.put(current,'sets');
      };
      tx.oncomplete=()=>{db.close();resolve(count)};tx.onabort=reject;
    };
  }));
  const prior=(await check())[1];
  A.equal(rows,2);await boot();A.equal((await check())[0],prior);
  await rollback();await boot();A.equal((await check())[0],prior);
  A.equal(receipts,7);
  console.log(JSON.stringify({legacyMigration:true,strictAborts:faults.length,rewoundMirror:true,
    missingMirror:true,ackRetry:true,receipts,completeRows:rows,corruptFallback:true}));
}
run().catch(e=>{console.error(e.message.slice(0,210),e.stack.split('\n').filter(s=>s.includes('indexed.cjs:')).slice(-2));process.exitCode=1})
  .finally(async()=>{await browser?.close();desk.close();fs.rmSync(temp,{recursive:true,force:true})});
