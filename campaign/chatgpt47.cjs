// The authenticated desktop coordinator calls this module. There is exactly one
// inference entry point. Reviews, status reads, restarts and cancellation cannot send.
'use strict';
const {storage,check,sha,hex}=require('./chatgpt-store47.cjs');
const {sessions}=require('./chatgpt-auth47.cjs');
const {prepare,infer,streamStages,mediaKinds}=require('./chatgpt-stream47.cjs');
const DEADLINE=40000,KEEP=300000;
// Opt in on this desktop. Existing installations have no flag and are uncapped.
const limits=config=>config.localLimits===true?{play:3,total:12}:null;
// The only diagnostic values recorded for failed submissions. Never store
// raw provider messages, stream data, questions or response identifiers.
const failures=new Set(['limit','invalid','sign-in-required','unavailable','unknown',
  'rejected','stream-error','incomplete','refused']);
const answer=(state,used=false)=>({state,used});
const digest=(...values)=>sha(JSON.stringify(['andnd.dm47.v1',...values]));
function open({root,vault,fetcher,now=Date.now}){
  const store=storage(root),auth=sessions({store,vault,fetcher,now});
  const cache=new Map();
  let active,closed=false;
  function ledger(){
    const log=store.attempts();
    check(log.version===1&&log.host===store.config().host&&Array.isArray(log.rows));
    const seen=new Set();
    for(const row of log.rows){
      check(hex(row.play)&&hex(row.op)&&hex(row.review)&&!seen.has(row.op)&&
        ['reserved','sent','complete','failed','cancelled','unknown'].includes(row.state));
      seen.add(row.op);
    }
    return log;
  }
  function status(){
    if(closed)return {state:'unavailable',binding:''};
    const s=auth.status();
    if(s.state==='ready'){
      try{
        const caps=limits(store.config()),count=ledger().rows.length;
        if(caps&&count>=caps.total)s.state='limit';
      }
      catch{s.state='unavailable'}
    }
    return s;
  }
  function sweep(){
    for(const [id,item] of cache)if(now()>=item.expiry)cache.delete(id);
  }
  function read(operation){
    sweep();
    if(closed||!hex(operation,32))return answer('unknown',true);
    const op=digest(operation);
    if(active?.op===op)return active.cancelled?answer('cancelled',active.sent):answer('pending',active.sent);
    const found=cache.get(op);
    if(found&&found.binding===auth.status().binding)return structuredClone(found.reply);
    // After restart the proof is gone. A durable receipt fences off replay,
    // even when the network outcome was unknown. No content is persisted.
    try{return answer('unknown',ledger().rows.some(r=>r.op===op))}
    catch{return answer('unknown',true)}
  }
  function cancel(operation){
    if(!hex(operation,32))return answer('invalid');
    const op=digest(operation);
    if(active?.op===op){
      active.cancelled=true;
      active.controller.abort();
      return answer('cancelled',active.sent);
    }
    const old=read(operation);
    cache.delete(op);
    return answer('cancelled',old.used);
  }
  async function run(job,log,row,unlock,current,packet){
    let out=answer('unavailable');
    const {binding,controller}=job;
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(DEADLINE)]);
    function valid(){
      return !signal.aborted&&!closed&&!job.cancelled&&binding===auth.status().binding&&current()===true;
    }
    try{
      if(!valid()){out=answer('cancelled');return}
      const access=await auth.access(binding);
      if(!valid()){out=answer('cancelled');return}
      // This sync commit precedes all network I/O for generation. If we die
      // between the commit and sending, account conservatively for the request.
      row.state='sent';store.saveAttempts(log);
      job.sent=true;
      const result=await infer({packet,access,signal,fetcher});
      out=valid()?{...answer('complete',true),result}:answer('cancelled',true);
    }catch(e){
      const state=failures.has(e?.state)?
        e.state:job.sent?'unknown':'unavailable';
      out=answer(state,job.sent);
      if(job.sent&&state==='stream-error'&&streamStages.includes(e?.stage))row.stage=e.stage;
      if(job.sent&&mediaKinds.includes(e?.media))row.media=e.media;
      if(state==='sign-in-required'&&job.sent)await auth.invalidate(binding).catch(()=>{});
    }finally{
      if(job.cancelled||closed)out=answer('cancelled',job.sent);
      if(!job.sent)log.rows.pop();
      else{
        row.state=['complete','unknown','cancelled'].includes(out.state)?out.state:'failed';
        if(row.state==='failed')row.reason=out.state;
        if(row.state==='failed'||row.state==='unknown'){
          out.attempt=log.rows.filter(item=>item.play===row.play).length;
          if(job.caps)out.maxAttempts=job.caps.play;
        }
      }
      try{store.saveAttempts(log)}catch{out=answer(job.sent?'unknown':'unavailable',job.sent)}
      unlock();active=null;
      if(!closed){
        const entry={binding,review:row.review,reply:out,expiry:now()+KEEP};
        cache.set(row.op,entry);
        if(packet.reasoning===1)setTimeout(()=>{
          if(cache.get(row.op)===entry)cache.delete(row.op);
        },KEEP).unref();
      }
    }
  }
  function send(q){
    let input;
    try{
      check(!closed&&hex(q.operation,32)&&hex(q.play,32)&&['hero','ally'].includes(q.actor)&&
        hex(q.stamp)&&hex(q.binding,48)&&typeof q.current==='function');
      input=prepare(q.packet);
      if(q.reasoning===1)input.reasoning=1;
    }catch{return answer('invalid')}
    const {operation,play,actor,stamp,binding,current}=q,op=digest(operation);
    const review=digest(play,actor,stamp,binding,input.content,...(input.reasoning?[1]:[]));
    sweep();
    const old=cache.get(op)??(active?.op===op?active:null);
    if(old)return old.review===review?read(operation):answer('invalid',true);
    if(active)return answer('unavailable');
    const state=auth.status();
    if(state.state!=='ready')return answer(state.state);
    if(state.binding!==binding)return answer('invalid');
    let unlock;
    try{
      if(current()!==true)return answer('invalid');
      unlock=store.lock('dispatch');
      const log=ledger(),session=digest(play);
      if(log.rows.some(r=>r.op===op))return answer('unknown',true);
      // Only an exclusive holder may reclaim a proven pre-dispatch reservation.
      log.rows=log.rows.filter(r=>r.state!=='reserved');
      for(const row of log.rows)if(row.state==='sent')row.state='unknown';
      const caps=limits(store.config());
      if(caps&&log.rows.length>=caps.total)return answer('limit');
      if(caps&&log.rows.filter(r=>r.play===session).length>=caps.play)return answer('play-limit');
      const row={op,play:session,review,state:'reserved'};
      log.rows.push(row);store.saveAttempts(log);
      const job=active={op,review,binding,caps,controller:new AbortController(),sent:false,cancelled:false};
      const release=unlock;unlock=null;
      queueMicrotask(()=>run(job,log,row,release,current,input));
      return answer('pending');
    }catch{return answer('unavailable')}
    finally{unlock?.()}
  }
  function close(){
    closed=true;cache.clear();
    if(active){active.cancelled=true;active.controller.abort()}
  }
  return {status,send,read,cancel,close};
}
module.exports={open,limits};
