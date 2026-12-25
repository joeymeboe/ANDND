// Desktop only. Files contain registration metadata and usage receipts, never OAuth tokens.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash,randomBytes,randomUUID}=require('node:crypto');
const {spawnSync,execFile}=require('node:child_process');
const {O_RDONLY,O_CLOEXEC=0,O_NOFOLLOW,O_NONBLOCK,O_DIRECTORY}=fs.constants;
const sha=value=>createHash('sha256').update(value).digest('hex');
const random=()=>randomBytes(24).toString('hex');
const hex=(s,n=64)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const check=ok=>{if(!ok)throw Error('ANDND connection unavailable')};
const clientId=s=>typeof s==='string'&&s!=='dynamic_agent_client'&&/^[a-zA-Z0-9_.-]{1,256}$/.test(s);
function owner(fd,dir=false){
  const st=fs.fstatSync(fd);
  check(st.uid===process.getuid()&&(st.mode&0o7777)===(dir?0o700:0o600));
  check(dir?st.isDirectory():st.isFile()&&st.nlink===1&&st.size<=65536);
}
function storage(root){
  check(typeof root==='string'&&path.isAbsolute(root));
  const folder=path.join(root,'chatgpt47');
  function directory(create=false){
    if(create)try{fs.mkdirSync(folder,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
    const fd=fs.openSync(folder,O_DIRECTORY|O_NOFOLLOW|O_RDONLY);
    try{owner(fd,true);return fd}catch(e){fs.closeSync(fd);throw e}
  }
  function lock(name){
    const dir=directory();
    let fd;
    try{
      fd=fs.openSync('/proc/self/fd/'+dir+'/'+name+'.lock',
        O_RDONLY|O_NOFOLLOW|O_NONBLOCK|O_CLOEXEC|fs.constants.O_CREAT,0o600);
      owner(fd);
      // Linux flock is held on the inherited file description until we close it.
      check(spawnSync('/usr/bin/flock',['-n','3'],{env:{},stdio:['ignore','ignore','ignore',fd],timeout:1500}).status===0);
      return ()=>{if(fd!==undefined){fs.closeSync(fd);fd=undefined}};
    }catch(e){if(fd!==undefined)fs.closeSync(fd);throw e}finally{fs.closeSync(dir)}
  }
  function read(name,expected){
    const dir=directory();
    try{
      const fd=fs.openSync('/proc/self/fd/'+dir+'/'+name,O_RDONLY|O_NOFOLLOW|O_NONBLOCK);
      try{
        owner(fd);
        const s=fs.readFileSync(fd,'utf8');
        const digest=s.slice(0,64);
        check(s[64]==='\n'&&sha(s.slice(65))===digest&&(expected===undefined||digest===expected));
        return JSON.parse(s.slice(65));
      }finally{fs.closeSync(fd)}
    }finally{fs.closeSync(dir)}
  }
  function write(name,data){
    const body=JSON.stringify(data);
    check(Buffer.byteLength(body)<65000);
    const dir=directory(),base='/proc/self/fd/'+dir+'/',tmp=base+'.'+random();
    try{
      const fd=fs.openSync(tmp,'wx',0o600);
      try{fs.writeFileSync(fd,sha(body)+'\n'+body);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
      fs.renameSync(tmp,base+name);
      fs.fsyncSync(dir);
    }finally{fs.closeSync(dir)}
  }
  // Keep the mutable tail and sealed receipt pages below the same per-file
  // bound. Only the atomic rename of "attempts" publishes a new chain.
  // Older installations still read as v1. On disk v2 prevents older hosts
  // from accidentally treating only the most recent receipts as the ledger.
  const pageSize=128,knownPages=new WeakMap();
  function attempts(){
    const head=read('attempts');
    if(head?.version===1&&!Object.hasOwn(head,'previous'))return head;
    check(head?.version===2&&Array.isArray(head.rows)&&head.rows.length>0&&head.rows.length<=pageSize);
    const chunks=[head.rows],seen=new Set();
    let previous=head.previous;
    do{
      check(hex(previous)&&!seen.has(previous));
      seen.add(previous);
      const page=read('attempts-'+previous,previous);
      check(page?.version===2&&page.host===head.host&&Array.isArray(page.rows)&&page.rows.length===pageSize);
      chunks.push(page.rows);
      previous=page.previous;
    }while(previous!==null);
    const log={version:1,host:head.host,rows:chunks.reverse().flat()};
    knownPages.set(log,seen);
    return log;
  }
  function saveAttempts(log){
    // The caller holds the dispatch lock across reserve, send and finish.
    check(log?.version===1&&Array.isArray(log.rows));
    const {host,rows}=log,seen=knownPages.get(log)??new Set();
    let previous=null,start=0;
    while(rows.length-start>pageSize){
      const page={version:2,host,previous,rows:rows.slice(start,start+pageSize)};
      previous=sha(JSON.stringify(page));
      if(!seen.has(previous)){
        write('attempts-'+previous,page);
        seen.add(previous);
      }
      start+=pageSize;
    }
    write('attempts',previous?{version:2,host,previous,rows:rows.slice(start)}:log);
    knownPages.set(log,seen);
  }
  function config(){
    const c=read('registration');
    check(c?.version===1&&/^urn:uuid:[a-f0-9-]{36}$/.test(c.host)&&hex(c.binding,48));
    check(c.localLimits===undefined||typeof c.localLimits==='boolean');
    check(Array.isArray(c.profiles)&&c.profiles.length<=16&&typeof c.welcomed==='boolean');
    check(c.profiles.every(p=>clientId(p.client)&&hex(p.subject)&&hex(p.slot,48)&&
      ['ready','identity','signed-out','expired'].includes(p.mode)));
    check(new Set(c.profiles.map(p=>p.client)).size===c.profiles.length);
    check(Number.isInteger(c.selected)&&c.selected>=-1&&c.selected<c.profiles.length);
    return c;
  }
  function initialize(){
    fs.closeSync(directory(true));
    const release=lock('session');
    try{
      if(fs.existsSync(path.join(folder,'registration')))return config();
      // Never recreate a lost ledger underneath an existing registration.
      check(!fs.existsSync(path.join(folder,'attempts')));
      const c={version:1,host:'urn:uuid:'+randomUUID(),profiles:[],selected:-1,binding:random(),welcomed:false};
      write('attempts',{version:1,host:c.host,rows:[]});
      write('registration',c);
      return config();
    }finally{release()}
  }
  return {lock,initialize,config,save:c=>write('registration',c),attempts,saveAttempts};
}
// Only the ANDND subscription entry. No default credential or environment-key fallback.
// Secret Service takes the secret on stdin. Never propagate utility output in errors.
function tool(verb,slot,input){
  check(hex(slot,48));
  const args=[verb,...(verb==='store'?['--label=ANDND · ChatGPT sign-in']:[]),
    'application','andnd-chatgpt47','registration',slot];
  return new Promise((resolve,reject)=>{
    const child=execFile('/usr/bin/secret-tool',args,{timeout:10000,maxBuffer:131072},(err,out)=>{
      if(err)reject(Error('Desktop keyring unavailable'));
      else resolve(out);
    });
    child.stdin.on('error',()=>{});
    child.stdin.end(input);
  });
}
const keyring={
  async get(slot){return JSON.parse(await tool('lookup',slot))},
  async put(slot,tokens){await tool('store',slot,JSON.stringify(tokens))},
  async clear(slot){await tool('clear',slot)}
};
module.exports={storage,keyring,sha,random,hex,check,clientId};
