// Disposable receipt storage only. No credentials, provider or player data.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {storage,sha}=require('../campaign/chatgpt-store47.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-receipts-'));
try{
  const file=name=>path.join(root,'chatgpt47',name);
  const store=storage(root),{host}=store.initialize();
  const log=store.attempts();
  assert.deepEqual(log,{version:1,host,rows:[]});
  const unlock=store.lock('dispatch');
  try{
    const add=n=>{
      while(log.rows.length<n){
        const i=log.rows.length;
        log.rows.push({play:sha('example'),op:sha('op'+i),review:sha('review'+i),state:'failed',reason:'stream-error'});
      }
      store.saveAttempts(log);
    };
    add(12);
    assert.deepEqual(storage(root).attempts(),log);
    add(128);
    const original=fs.readFileSync(file('attempts'));
    add(129);
    // Simulate a crash before publication of the first segmented manifest.
    fs.writeFileSync(file('attempts'),original);
    assert.deepEqual(storage(root).attempts().rows,log.rows.slice(0,128));
    add(420);
    assert(Buffer.byteLength(JSON.stringify(log))>65536);
    const reopened=storage(root),restored=reopened.attempts();
    assert.deepEqual(restored,log);
    restored.rows.at(-1).state='complete';
    delete restored.rows.at(-1).reason;
    reopened.saveAttempts(restored);
    assert.deepEqual(storage(root).attempts(),restored);
    for(const name of fs.readdirSync(file('')).filter(n=>n.startsWith('attempts'))){
      const st=fs.statSync(file(name));
      assert(st.size<65536);assert.equal(st.mode&0o777,0o600);
    }
    const previous=JSON.parse(fs.readFileSync(file('attempts'),'utf8').slice(65)).previous;
    const page=file('attempts-'+previous),backup=file('backup');
    fs.renameSync(page,backup);
    assert.throws(()=>reopened.attempts());
    fs.symlinkSync(backup,page);
    assert.throws(()=>reopened.attempts());
    fs.unlinkSync(page);
    // Even a checksum-correct substitution fails the chain commitment.
    const changed=JSON.parse(fs.readFileSync(backup,'utf8').slice(65));
    changed.rows[0].op=sha('different');
    const body=JSON.stringify(changed);
    fs.writeFileSync(page,sha(body)+'\n'+body,{mode:0o600});
    assert.throws(()=>reopened.attempts());
  }finally{unlock()}
  console.log('PASS 420 receipts, original ledger, rollover, interrupted publication, restart, missing page, symlink and substitution.');
}finally{fs.rmSync(root,{recursive:true,force:true})}
