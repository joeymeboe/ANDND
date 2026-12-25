// One foreground WebView. Only the native, authenticated exchange supplies
// tickets. The cache is for browsing public definitions, never for grants.
var ContentPackInstaller=(()=>{
 'use strict';
 const locks=new WeakSet();
 return function ContentPackInstaller(A,{exchange,storage}){
  const C=(typeof ContentPackCompat==='function'?ContentPackCompat:require('./compat.js'))(A);
  const {check,limits}=C,root='andnd.content.v1',page=12288;
  const client=['catalog-v1',...Object.values(C.capabilities).map(pair=>pair[0])];
  const key=p=>root+'.'+p.set+'.'+p.indexDigest;
  const same=(a,b)=>a&&b&&a.set===b.set&&a.indexDigest===b.indexDigest&&a.campaign===b.campaign;
  const valid=p=>p&&C.sha(p.set)&&C.sha(p.indexDigest)&&C.slug(p.campaign);
  const ticket=p=>({set:p.set,indexDigest:p.indexDigest,campaign:p.campaign,client});
  let latest=null,transfer=null;
  function write(k,data){
    try{storage.setItem(k,data)}
    catch{check(false,'quota')}
    check(storage.getItem(k)===data,'storage');
  }
  function pointers(){
    const raw=storage.getItem(root);
    if(raw===null)return {active:null,previous:null,pending:null};
    const state=A.parse(raw,2048);
    C.fields(state,'active previous pending');
    for(const pin of Object.values(state))check(pin===null||valid(pin),'storage');
    return state;
  }
  function commit(state){write(root,JSON.stringify(state))}
  function total(index){return index.entries.reduce((n,e)=>n+e.bytes,0)}
  function decode(part){
    try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
        .decode(Uint8Array.from(part,c=>c.charCodeAt(0)))}
    catch{check(false,'encoding')}
  }
  function unpack(index,bytes){
    check(bytes.length===total(index),'length');
    let start=0;
    const objects={};
    for(const e of index.entries){
      const part=bytes.slice(start,start+=e.bytes);
      objects[e.sha256]=decode(part);
    }
    return objects;
  }
  // A staging row occupies its final space from the first request. Persist
  // the exact received prefix, including an unfinished UTF-8 sequence.
  function store(pin,index,bytes,complete){
    const data=btoa(bytes),length=4*Math.ceil(total(index)/3);
    const raw=JSON.stringify({index,data,checksum:A.hash(data),complete});
    write(key(pin),raw.padEnd(raw.length+length-data.length,' '));
  }
  function load(pin){
    check(valid(pin),'storage');
    let raw;
    try{raw=storage.getItem(key(pin))}catch{check(false,'storage-access')}
    check(typeof raw==='string','missing');
    const row=A.parse(raw,limits.total*2);
    C.fields(row,'index data checksum complete');
    const text=A.canonical(row.index);
    const index=C.verifyIndex(text,ticket(pin));
    check(typeof row.complete==='boolean'&&typeof row.data==='string'&&
      row.data.length<=4*Math.ceil(total(index)/3)&&A.hash(row.data)===row.checksum,'storage');
    const bytes=atob(row.data);
    check(btoa(bytes)===row.data&&bytes.length<=total(index),'storage');
    if(!row.complete)return {bytes};
    return {verified:C.verify(text,unpack(index,bytes),ticket(pin))};
  }
  function cached(pin){
    try{return pin&&load(pin).verified||null}
    catch(e){if(e.code==='storage-access')throw e;return null}
  }
  function read(){
    try{
      const {active,previous}=pointers();
      return cached(active)||cached(previous);
    }catch{return null}
  }
  function previous(){
    try{
      const s=pointers();
      return s.pending||!cached(s.active)?null:cached(s.previous);
    }catch{return null}
  }
  async function exclusive(run){
    check(!locks.has(storage),'busy');
    locks.add(storage);
    try{return await run()}finally{locks.delete(storage);transfer=null}
  }
  async function ask(request){
    let r;
    try{r=await exchange(request)}catch(e){
      if(['denied','unapproved','stale','revoked'].includes(e?.code))return {state:e.code};
      check(false,['busy','version','capability'].includes(e?.code)?e.code:'offline');
    }
    check(r&&typeof r.state==='string','offline');
    return r;
  }
  function stale(r){return ['stale','denied','unapproved','revoked'].includes(r.state)}
  async function status(pin,op='content-status'){
    const {set,indexDigest}=pin;
    const r=await ask({op,set,indexDigest});
    if(stale(r))return 'stale';
    check(r.set===set&&r.indexDigest===indexDigest&&
      (r.state==='installed'||op==='content-status'&&r.state==='pending'),'receipt');
    return r.state;
  }
  function remove(s,pin){
    if(same(s.active,pin)){s.active=s.previous;s.previous=null}
    if(same(s.previous,pin))s.previous=null;
    if(same(s.pending,pin))s.pending=null;
    storage.removeItem(key(pin));
    commit(s);
  }
  function activate(s,pin){
    const result=cached(pin);
    check(result,'storage');
    if(!same(s.active,pin)){
      if(cached(s.active))s.previous=s.active;
      else if(same(s.previous,pin))s.previous=null;
      s.active=pin;
    }
    s.pending=null;
    commit(s);
    return result;
  }
  // Persist an intent before requesting acknowledgment. A cold check first
  // asks about that exact pair and never sends a second acknowledged write.
  async function finish(s,pin){
    check(cached(pin),'storage');
    let state=await status(pin);
    // An earlier installation can still be available for pinned saves.
    // Confirm it is also today's offer before taking the download path.
    if(state==='installed'&&!s.pending){
      const r=await ask({op:'content-index'});
      if((r.state==='empty'||r.state==='offer'&&valid(r.ticket)&&!same(pin,r.ticket))&&same(pin,stagePin()))
        storage.removeItem(root+'.stage');
      check(r.state==='offer'&&same(pin,r.ticket)&&!r.ticket.revoked,'stale');
      C.verifyIndex(r.index,ticket(pin));
    }
    if(state==='pending'){
      if(!s.pending){s.pending=pin;commit(s)}
      state=await status(pin,'content-receipt');
    }
    if(state==='stale'){
      remove(s,pin);
      if(same(pin,stagePin()))storage.removeItem(root+'.stage');
      return null;
    }
    const result=activate(s,pin);
    if(same(pin,stagePin()))storage.removeItem(root+'.stage');
    return result;
  }
  function stagePin(){
    const raw=storage.getItem(root+'.stage');
    if(raw)try{
      const pin=A.parse(raw,512);
      C.fields(pin,'set indexDigest campaign');
      if(valid(pin))return pin;
    }catch{/* Abandon bad metadata only. */}
    return null;
  }
  function clearStage(s,keep){
    const pin=stagePin();
    if(pin){
      if(same(pin,keep))return;
      if(![s.active,s.previous,s.pending].some(p=>same(pin,p))&&!cached(pin))
        storage.removeItem(key(pin));
    }
    storage.removeItem(root+'.stage');
  }
  // Reconnect only an installation the player already requested. A completed
  // download survives interruption before its first status request. Partial
  // bytes, a missing set and a new offer never authorize a receipt here.
  function reconcile(){return exclusive(async()=>{
    const s=pointers(),pin=s.pending||stagePin();
    if(!pin||!cached(pin))return;
    if(!s.pending&&same(s.active,pin)){storage.removeItem(root+'.stage');return}
    await finish(s,pin);
  })}
  function inspect(){return exclusive(async()=>{
    latest=null;
    check(typeof exchange==='function','offline');
    const s=pointers(),reconciling=s.pending;
    if(s.pending){
      if(cached(s.pending))await finish(s,s.pending);
      else remove(s,s.pending);
    }
    const pending=[];
    for(const pin of [s.active,s.previous]){
      if(!pin||same(pin,reconciling))continue;
      const state=await status(pin);
      if(state==='stale')remove(s,pin);
      else if(state==='pending')pending.push(pin);
    }
    const r=await ask({op:'content-index'});
    if(r.state==='empty'||stale(r))clearStage(s,null);
    if(r.state==='empty')return {state:'empty'};
    check(r.state==='offer',stale(r)?'stale':r.state==='update'?'version':'offline');
    check(valid(r.ticket)&&!r.ticket.revoked,'unapproved');
    const pin={set:r.ticket.set,indexDigest:r.ticket.indexDigest,campaign:r.ticket.campaign};
    const index=C.verifyIndex(r.index,{...pin,client:r.ticket.client??client});
    clearStage(s,pin);
    // A restored desktop can lack the receipt for a still valid local
    // installation. Offer an explicit retry only for its current exact set.
    const reconnect=pending.some(p=>same(p,pin))&&!!cached(pin);
    latest=A.freeze({state:'offer',ticket:pin,index,total:total(index),...(reconnect?{reconnect:true}:{})});
    return latest;
  })}
  async function download(offer,progress){
    const {ticket:pin,index}=offer;
    const job=transfer={cancelled:false};
    const running=()=>check(!job.cancelled,'cancelled');
    let bytes='';
    try{bytes=load(pin).bytes||''}
    catch(e){if(e.code==='storage-access')throw e}
    function report(){progress({received:bytes.length,total:offer.total});running()}
    write(root+'.stage',JSON.stringify(pin));
    store(pin,index,bytes,false);
    report();
    let start=0;
    for(const e of index.entries){
      const end=start+e.bytes;
      while(bytes.length<end){
        const offset=bytes.length-start;
        let r;
        try{r=await ask({op:'content-read',set:pin.set,digest:e.sha256,offset})}
        finally{running()}
        check(!stale(r),'stale');
        check(r.state==='chunk'&&r.set===pin.set&&r.digest===e.sha256&&
          r.offset===offset&&typeof r.data==='string'&&r.data.length<=page*4/3,'chunk');
        let part;
        try{part=atob(r.data)}catch{check(false,'chunk')}
        check(part.length>0&&part.length<=Math.min(page,end-bytes.length)&&
          btoa(part)===r.data,'chunk');
        bytes+=part;
        store(pin,index,bytes,false);
        report();
      }
      C.verifyObject(decode(bytes.slice(start,end)),e);
      start=end;
    }
    store(pin,index,bytes,true);
  }
  function install(offer,onProgress=()=>{}){return exclusive(async()=>{
    check(latest&&latest===offer,'stale');
    const s=pointers(),pin=offer.ticket;
    check(!s.pending,'busy');
    if(!cached(pin)){
      try{await download(offer,onProgress)}
      catch(e){
        if(!['offline','quota','busy','storage-access'].includes(e.code)){
          storage.removeItem(key(pin));storage.removeItem(root+'.stage');
        }
        throw e;
      }finally{transfer=null}
    }
    const result=await finish(s,pin);
    check(result,'stale');
    return result;
  })}
  function cancel(){
    if(!transfer)return false;
    transfer.cancelled=true;return true;
  }
  function rollback(){return exclusive(async()=>{
    const s=pointers(),pin=s.previous;
    check(!s.pending,'busy');
    check(cached(pin),'missing');
    const state=await status(pin);
    if(state==='stale')remove(s,pin);
    check(state==='installed','stale');
    // Keep partial bytes resumable. An explicit rollback supersedes the
    // automatic activation of a different, previously completed download.
    if(cached(stagePin()))storage.removeItem(root+'.stage');
    latest=null;
    return activate(s,pin);
  })}
  return Object.freeze({read,previous,check:inspect,install,cancel,rollback,reconcile});
 }
})();
if(typeof module!=='undefined')module.exports=ContentPackInstaller;
