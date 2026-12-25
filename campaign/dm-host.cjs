// Desktop boundary. The only dependency supplied by a model is a proposed
// public index. The adapter never receives a vault, secrets or authority to act.
'use strict';
const {Area:A,AreaPlay:P,AreaDM:D,AreaStore:S,DMLink:L}=require('./game-runtime.cjs');
const {randomBytes}=require('node:crypto');
const digest=x=>A.hash(A.canonical(x));
const head=b=>digest({play:b.play,board:b.board,area:b.area.digest,draft:b.draft});
const token=()=>randomBytes(20).toString('hex');
const refusal=code=>Object.freeze({status:code});
function prepare(b,text){
  A.valid(b&&b.play.digest===b.area.digest&&!b.play.pending&&!S.readerLocked(b)&&A.plain(text,360));
  A.valid(!/[\r\n"“”‘’\u2028\u2029]/u.test(text)&&!/\b(?:ignore|override|system|instructions?|developer|prompt|secret|instructions?|tool|pretend)\b/i.test(text),'Local input only');
  const v=P.view(b.area,b.play),local=D.reply(v,text);
  // Speech belongs to a local witness. Quoted and multi-part commands stay local too.
  A.valid(!local.speak&&!/\b(say|tell|whisper|promise|and|then|instead|or)\b/i.test(text),'Local input only');
  const packet=D.packet(v,token(),text);
  packet.actor=v.actor;
  packet.revision=b.play.revision;
  A.valid(A.size(JSON.stringify(packet))<=12288,'Use offline controls');
  return A.freeze({packet,head:head(b)});
}
function validate(b,task,raw){
  if(head(b)!==task.head)return refusal('expired');
  const p=task.packet;
  let label;
  try{label=D.proposal(p,raw,p.token)}catch{return refusal('invalid')}
  const index=A.parse(raw,1024,3).index;
  const v=P.view(b.area,b.play),o=v.actions[index];
  if(!o||label!==o.label||p.actor!==v.actor||p.revision!==b.play.revision)return refusal('expired');
  // Do not authorize a question as a command, even if its words match a choice.
  const answer=D.reply(v,p.text);
  if(answer.n!==o.n||answer.speak)return refusal('clarify');
  return A.freeze({status:'confirm',label,line:answer.line});
}
function host(options){return makeHost(options)}
function makeHost({provider,timeout=3000}={},lookup=null){
  A.valid(A.integer(timeout,1,30000));
  let live=null;
  function cancel(){if(live){const old=live;live=null;old.abort()}}
  async function suggest(read,text){
    cancel();
    if(typeof provider!=='function')return refusal('offline');
    let task;
    try{task=prepare(read(),text)}catch{return refusal('local')}
    const c=new AbortController();live=c;
    const timer=setTimeout(()=>c.abort('timeout'),timeout);
    try{
      const invoke=async()=>{
        if(c.signal.aborted)return;
        if(!lookup)return provider(task.packet,c.signal);
        const credential=await lookup(c.signal);
        if(c.signal.aborted||live!==c)return;
        // Unlocking a desktop keyring may outlive the scene or the request.
        if(head(read())!==task.head)return;
        if(!validKey(credential))throw Error('No desktop credential');
        return provider({packet:task.packet,signal:c.signal,credential});
      };
      const raw=await Promise.race([
        new Promise(resolve=>c.signal.addEventListener('abort',()=>resolve(null),{once:true})),
        Promise.resolve().then(invoke)
      ]);
      if(c.signal.aborted||live!==c)return refusal(c.signal.reason==='timeout'?'timeout':'cancelled');
      return validate(read(),task,raw);
    }catch{return refusal('unavailable')}
    finally{clearTimeout(timer);if(live===c)live=null}
  }
  return {suggest,cancel};
}
// The original injected adapter remains available for offline fixtures only.
const validKey=key=>typeof key==='string'&&/^[\x21-\x7e]{12,4096}$/.test(key);
function configure({env,transport,consent=false,keyring=false,timeout,openai,fixtureLookup,onFailure}={}){
  if(openai!==undefined){
    if(consent!==true||keyring!==true||transport||env||fixtureLookup)return host();
    return desktop(openai,onFailure);
  }
  if(consent!==true||typeof transport!=='function')return host();
  // An injected classifier is an offline test seam. Only the reserved
  // desktop classifier below can call the actual Secret Service adapter.
  if(keyring===true)return typeof fixtureLookup==='function'?
    makeHost({provider:transport,timeout},fixtureLookup):host();
  if(keyring!==false)return host();
  const key=env?.ANDND_DM_API_KEY;
  if(!validKey(key))return host();
  return host({timeout,provider:(packet,signal)=>transport({packet,signal,credential:key})});
}
// A paid classifier is available only to an explicitly enabled foreground
// desktop. No key lookup at launch, browser-facing secret or unmetered retry.
function desktop(options,onFailure){
  const {CAPS,createTransport,checkBody,failureReason}=require('./dm-openai.cjs');
  const {usage}=require('./dm-usage.cjs');
  A.keys(options,'directory model');
  const transport=createTransport({model:options.model});
  const ledger=usage({directory:options.directory,maxInput:CAPS.inputTokens*3,maxOutput:CAPS.outputTokens*3});
  const model=options.model;
  function allocation({session,operation,mode}){
    A.valid(['story','tactical'].includes(mode)&&L.hex(session)&&L.hex(operation));
    return {session,operation,input:CAPS.inputTokens,output:CAPS.outputTokens};
  }
  function quote(details){
    A.keys(details,'session operation mode');
    return Object.freeze({model,mode:details.mode,allowance:ledger.quote(allocation(details))});
  }
  async function rank(input,signal){
    let ticket,account={status:'unknown'},result=refusal('unavailable');
    let problem='Local request or allowance check failed.';
    try{
      A.keys(input,'request consent review');
      A.valid(input.consent==='one-paid-request'&&signal instanceof AbortSignal&&!signal.aborted);
      const q=A.freeze(L.validate(A.copy(input.request)));
      const packet={token:token(),text:q.text,choices:q.choices};
      checkBody(model,packet);
      A.keys(input.review,'model mode allowance');
      A.valid(input.review.model===model&&q.mode===input.review.mode&&input.review.allowance);
      // Reserve before lookup and permanently consume ambiguous attempts.
      ticket=ledger.reserve(allocation(q),input.review.allowance);
      problem='Desktop credential unavailable. No provider request sent.';
      const credential=await lookupKey(signal);
      if(!validKey(credential)||signal.aborted){
        account.status=signal.aborted?'cancelled':'failed';
      }else{
        problem='Desktop could not validate the action.';
        const {raw,inputTokens,outputTokens}=await transport({packet,signal,credential});
        const response=A.parse(raw,1024,3);
        A.keys(response,'token index');
        A.valid(response.token===packet.token&&A.integer(response.index,-1,q.choices.length-1));
        account={status:'ok',inputTokens,outputTokens};
        result=response.index<0?refusal('clarify'):Object.freeze({status:'suggest',index:response.index});
      }
    }catch(error){
      problem=failureReason(error)??problem;
      if(!ticket&&['duplicate','busy','budget','changed'].includes(error.code))result=refusal(error.code);
      if(ticket&&error.measured)account={status:'failed',...error.measured};
    }
    if(ticket){
      if(signal.aborted)account.status='cancelled';
      try{ledger.finish(ticket,account)}catch{
        result=refusal('unavailable');
        problem='Could not finalize local usage. Check the desktop allowance before continuing.';
      }
    }
    // Reporting cannot change the phone reply, release a ticket, or retry.
    if(result.status==='unavailable'&&!signal?.aborted){
      try{onFailure?.(problem)}catch{}
    }
    return signal?.aborted?refusal('cancelled'):result;
  }
  return Object.freeze({rank,quote,summary:ledger.summary,audit:ledger.audit});
}
// Explicit desktop opt-in only. No shell, caller-selected attributes, cache,
// environment fallback or return of tool output to the UI.
function lookupKey(signal){
  return new Promise(resolve=>{
    require('node:child_process').execFile('/usr/bin/secret-tool',
      ['lookup','application','ANDND','purpose','dm-api'],
      {signal,timeout:3000,maxBuffer:4098,encoding:'utf8',shell:false},
      (err,out)=>resolve(err||signal.aborted?null:out.replace(/\r?\n$/,'')));
  });
}
// An isolated two-party handoff uses one shared authoritative vault. The
// receiving side checks an exact snapshot before an atomic ownership change.
function offer(vault,writer){
  const b=vault.current;
  A.valid(b&&['chat','app'].includes(writer)&&writer!==b.play.writer&&!b.draft&&!b.tacticalDraft&&!b.reserved);
  return A.freeze({version:1,writer,prior:head(b),generation:vault.revision,snapshot:A.copy(b)});
}
function acknowledge(proposal,expectedDigest){
  const q=proposal;
  A.valid(q.version===1&&q.snapshot.area.digest===expectedDigest&&q.prior===head(q.snapshot));
  S.inspect(q.snapshot,true);
  return digest(q);
}
function transfer(vault,q,ack){
  const b=vault.current;
  A.valid(vault.revision===q.generation&&q.prior===head(b)&&ack===acknowledge(q,b.area.digest),'Transfer conflict');
  const cmd=P.request(b.area,b.play,{verb:'handoff',writer:q.writer},'ownership-'+q.prior);
  vault.send(cmd);
  return vault.current.play.epoch;
}
module.exports={host,configure,prepare,validate,offer,transfer,acknowledge};
