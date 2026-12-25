// Only submitted questions and allowlisted observations/actions enter a packet.
// Never include drafts, raw scenes, party records or internal instructions.
'use strict';
const {randomBytes,createHash,createHmac,timingSafeEqual}=require('node:crypto');
const version=47;
const questions=new Map([
  ['What can I see?','scene'],['What should I do next?','next'],
  ['Can I open the door?','door'],['Where can I go?','route']
]);
const allowed={
  inspect:['Open the door','Open the panel','Examine the open passage','Search for ammunition · 1 min',
    'Point out the opening','Lower the bars','Raise the bars'],
  check:['Pick the lock · Thieves','Search this wall · Perception'],
  ability:['Light · Action · 1 hour'],
  tactic:['Dodge · Action','Escape the hold · Action','Drink a healing potion · Action','Second Wind · Bonus action']
};
const clue='A single brass token lies in plain sight on the pier.';
const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[0-9a-f]+$/.test(v);
const commands=['dm-review','dm-send','dm-status','dm-cancel'];
const common=['op','play','actor','stamp'];
function allowedLabel(a){
  if(a.verb==='go')return /^(Go|Return) · (Stairs|Door|Passage)( [1-9][0-9]?)?$/.test(a.label);
  return Object.hasOwn(allowed,a.verb)&&allowed[a.verb].includes(a.label);
}
function typedQuestion(text){
  return typeof text==='string'&&text.length<=400&&text.trim().length>0&&text===text.trim()&&
    text.isWellFormed()&&!/[\p{Cc}\p{Cf}]/u.test(text);
}
// Match the active actor's visible view exactly. A changed description, missing
// contact or obscured scene cannot authorize the outdoor observation. The
// original lines, names and digests never enter a provider packet.
const fingerprint=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const childrenInSight='99051d6c6420c4092f6d1d553e9ef0b9526b8a09b75830321ae0ab336cd71658';
const youngerWitness='fd8ca0d1c4561e4811f488618cdd752f9cf52ea150de0b0db2e6d475962a9932';
function sceneFacts(v){
  if(v.encounter)return [];
  if(v.text==='You cannot make out this space in the dark.')return ['It is too dark to see details.'];
  if(v.text==='Thick smoke blocks your view.')return ['Smoke keeps you from seeing details.'];
  if(!Array.isArray(v.people)||v.people.length!==2||
     fingerprint([v.place,v.text,v.people])!==childrenInSight)return [];
  // A companion's memory or a matching journal entry alone cannot reveal
  // this detail to a character who has yet to observe it.
  const witnessed=Array.isArray(v.facts)&&v.facts.some(f=>typeof f==='string'&&fingerprint(f)===youngerWitness);
  return ['Two children stand outside the dark house, one older than the other. Mist gathers behind them. '+
    (witnessed?'The younger child sobs and clutches a doll.':'You can’t make out finer details from here.')];
}
function project(v,actor,stamp,question,typed=false){
  // Routing is explicit even if the player types a preset verbatim.
  const intent=typed?(typedQuestion(question)?'typed':null):questions.get(question);
  if(!intent||!['hero','ally'].includes(actor)||!hex(stamp,64)||!v||v.actor!==actor||
     v.stamp!==stamp||v.sheet?.creator!==2||v.paused||v.outcome||v.pending||
     !Array.isArray(v.actions)||!v.actions.length||v.actions.length>512)return null;
  const facts=typed?sceneFacts(v):[],actions=[],choices=[],seen=new Set();
  const offers=v.actions.filter(a=>typeof a.label==='string'&&typeof a.id==='string'&&allowedLabel(a));
  const door=a=>a.label==='Open the door'||a.label==='Pick the lock · Thieves'||
    a.verb==='go'&&a.label.includes(' · Door');
  const routes=a=>a.verb==='go'||door(a)||['Open the panel','Examine the open passage'].includes(a.label);
  for(const a of offers){
    if(intent==='door'&&!door(a)||intent==='route'&&!routes(a))continue;
    if(seen.has(a.id))return null;
    seen.add(a.id);
    // Identically named interactions must be disambiguated in the game.
    if(offers.some(b=>b!==a&&b.label===a.label))continue;
    if(v.actions.some(b=>b!==a&&b.id===a.id))return null;
    if(intent!=='scene'&&choices.length<24){actions.push(a.label);choices.push(a.id)}
  }
  if(offers.some(door))facts.push('A door is within reach.');
  if(intent!=='door'){
    if(offers.some(a=>a.verb==='go'&&a.label.includes(' · Stairs')))facts.push('Stairs are available.');
    if(offers.some(a=>a.verb==='go'&&a.label.includes(' · Passage')))facts.push('A passage is available.');
    if(offers.some(a=>a.label==='Examine the open passage'))facts.push('An open passage can be examined.');
    if(intent!=='route'){
      // Only the active actor's witnessed facts can match this public example.
      if(Array.isArray(v.facts)&&v.facts.includes(clue))facts.push('A brass token is visible on the pier.');
      if(v.together===true)facts.push('Your companion is here.');
      if(v.encounter===true)facts.push('An encounter is under way.');
      if(v.actions.some(a=>a.verb==='step'&&/^Step (north|south|east|west)$/.test(a.label)))
        facts.push('There is space to move.');
    }
  }
  const packet={question,facts,actions};
  if(!typed&&!facts.length&&!actions.length||facts.length>16||facts.some(f=>f.length>240)||
     actions.some(a=>a.length>120)||[question,...facts,...actions].some(s=>/[\p{Cc}]/u.test(s))||
     Buffer.byteLength(JSON.stringify(packet))>8192)return null;
  return {packet,choices};
}
function resolve(r,result){
  const {packet,choices}=r;
  if(result?.kind==='clarify'&&exact(result,['kind']))return {kind:'clarify'};
  if(result?.kind==='action'&&exact(result,['kind','index'])){
    const i=result.index;
    if(Number.isSafeInteger(i)&&i>=0&&i<choices.length)
      return {kind:'action',choice:choices[i],label:packet.actions[i]};
  }
  if(result?.kind==='facts'&&exact(result,['kind','indices'])){
    const list=result.indices;
    if(Array.isArray(list)&&list.length>=1&&list.length<=4&&new Set(list).size===list.length&&
       list.every(i=>Number.isSafeInteger(i)&&i>=0&&i<packet.facts.length))
      return {kind:'facts',facts:list.map(i=>packet.facts[i])};
  }
  return null;
}
function create(session,adapter,{now=Date.now,evidence}={}){
  const key=randomBytes(32),records=new Map();
  const dialogue=typeof session.dmSnapshot==='function'?
    require('./dm-reasoning/answer.cjs').create({now,evidence}):null;
  let closed=false;
  const answer=(state,used=false)=>({state,used});
  function status(){
    try{
      const s=adapter.status();
      if(['ready','signed-out','sign-in-required','limit','unavailable'].includes(s.state)&&
         (s.state!=='ready'||typeof s.binding==='string'&&s.binding.length))return s;
    }catch{}
    return {state:'unavailable'};
  }
  function snapshot(r){
    const snap=session.dmSnapshot(r.play,r.routine===true);
    if(!snap||['play','actor','stamp'].some(k=>snap.scope[k]!==r[k]))throw Error('Stale decision');
    return snap;
  }
  function fresh(r){
    if(r.reasoning){
      const snap=snapshot(r);
      const selection=dialogue.prepare(snap,r.question,{peer:r.peer,follow:r.anchor});
      // A deliberate new question is still a typed submission when there
      // is no supporting observation. Only clarification can be returned.
      return selection??(r.anchor?null:{scope:snap.scope,refs:[],actionRefs:[],choices:[],
        packet:{question:r.question,facts:[],actions:[]}});
    }
    const v=session.handle({op:'resume',play:r.play,width:320});
    if(v?.stamp!==r.stamp||v.actor!==r.actor)throw Error('Stale decision');
    return project(v,r.actor,r.stamp,r.question,r.typed);
  }
  function proof(r,p){
    return createHmac('sha256',key).update(JSON.stringify([version,r.peer,r.play,r.actor,r.stamp,
      r.binding,r.operation,r.expires,r.typed,p.packet,p.choices,
      ...(r.reasoning?[1,r.follow,p.scope,p.refs,p.actionRefs]:[])])).digest('hex');
  }
  function check(r,dispatch=false){
    if(closed||records.get(r.operation)!==r||now()>=r.expires)return 'expired';
    try{
      const s=status();
      if(s.state!=='ready'&&(s.state!=='limit'||dispatch||!r.sent))return s.state;
      if(s.binding!==r.binding)return 'stale';
      const p=fresh(r);
      if(!p||proof(r,p)!==r.review)return 'stale';
      if(r.reasoning&&r.result?.kind==='explain'&&!dialogue.recheck(r.selection,r.result,snapshot(r)))return 'stale';
      if(now()>=r.expires)return 'expired';
      return null;
    }catch{return 'stale'}
  }
  function cancel(r,state){
    clearTimeout(r.timer);
    if(r.state==='pending'){
      r.state=state;
      try{r.used=adapter.cancel(r.operation)?.used!==false}catch{r.used=true}
    }
    r.state=state;r.result=null;
    if(r.typed){r.question=null;r.packet=null;r.choices=null;r.selection=null;r.ticket=null}
    return answer(state,r.used);
  }
  function review(peer,q){
    const typed=q.typed===true;
    if(typed?!typedQuestion(q.question):!questions.has(q.question))return answer('invalid');
    const s=status();
    if(s.state!=='ready')return answer(s.state);
    const r={peer,play:q.play,actor:q.actor,stamp:q.stamp,question:q.question,typed,binding:s.binding,
      operation:randomBytes(16).toString('hex'),expires:now()+300000,state:'reviewed',sent:false,used:false};
    let p;
    try{
      if(q.reasoning===1){
        r.reasoning=true;r.routine=q.routine===1;
        if(q.follow){
          // Only an explicit follow-up from a displayed result can create
          // a reference. Polling and recovery do not advance the subject.
          const prior=Array.from(records.values()).find(x=>x.ticket===q.follow);
          if(!prior||prior.state!=='complete'||prior.peer!==peer||prior.binding!==r.binding||
             prior.stamp!==q.stamp||prior.play!==q.play||prior.actor!==q.actor||check(prior))
            return answer('stale');
          r.follow=q.follow;
          r.anchor=dialogue.remember(prior.selection,prior.result,{peer,expires:prior.expires});
          if(!r.anchor)return answer('no-context');
          r.expires=Math.min(r.expires,prior.expires);
        }
      }
      p=fresh(r);
    }catch{return answer('stale')}
    if(!p)return answer('no-context');
    for(const old of records.values()){
      if(old.state==='reviewed'&&old.peer===peer&&old.play===r.play)cancel(old,'cancelled');
    }
    if(records.size>=64){
      // Capacity bounds temporary recovery data only. Completed operations
      // remain fenced by the durable ledger even after their replies expire.
      const idle=Array.from(records.values()).find(i=>i.state!=='pending'&&i.state!=='reviewed');
      if(!idle)return answer('unavailable');
      clearTimeout(idle.timer);
      records.delete(idle.operation);
    }
    r.packet=p.packet;r.choices=p.choices;
    if(r.reasoning)r.selection=p;
    r.review=proof(r,p);
    records.set(r.operation,r);
    if(typed){
      // Discard typed content on schedule, even if the phone never reconnects.
      r.timer=setTimeout(()=>{
        if(records.has(r.operation))cancel(r,'expired');
      },Math.max(1,r.expires-now()));
      r.timer.unref();
    }
    return {...answer('reviewed'),operation:r.operation,review:r.review,packet:structuredClone(p.packet)};
  }
  function accept(r,out){
    if(r.state!=='pending')return;
    r.used=out?.used!==false;
    if(r.used&&Number.isSafeInteger(out?.attempt)&&out.attempt>0){
      r.receipt={attempt:out.attempt};
      if(Number.isSafeInteger(out.maxAttempts)&&out.attempt<=out.maxAttempts)r.receipt.maxAttempts=out.maxAttempts;
    }
    if(out?.state==='complete'){
      if(r.reasoning){
        try{
          r.result=dialogue.resolve(r.selection,out.result,snapshot(r));
          if(r.result?.kind==='explain')r.ticket=randomBytes(16).toString('hex');
        }catch{return cancel(r,'stale')}
      }else r.result=resolve(r,out.result);
      r.state=r.result?'complete':'invalid';
    }else if(['pending','invalid','cancelled','limit','play-limit','unknown','sign-in-required','unavailable',
      'signed-out','rejected','incomplete','refused','stream-error'].includes(out?.state)){
      r.state=out.state;
    }else r.state='unknown';
  }
  function handle(peer,q){
    const starting=q?.op==='dm-review';
    const enhanced=starting&&q.typed===true&&q.reasoning===1;
    if(enhanced&&(!dialogue||Object.hasOwn(q,'follow')&&!hex(q.follow,32)))return answer('invalid');
    if(closed||!peer||typeof peer!=='string'||!commands.includes(q?.op)||
       !exact(q,common.concat(enhanced?['question','typed','reasoning',...(q.routine===1?['routine']:[]),...(q.follow?['follow']:[])]:
         starting?(q.typed===true?['question','typed']:['question']):['operation','review']))||
       !hex(q.play,32)||!['hero','ally'].includes(q.actor)||!hex(q.stamp,64))return answer('invalid');
    const t=now();
    for(const r of records.values()){
      if(t>=r.expires&&r.state!=='expired')cancel(r,'expired');
      if(t>=r.expires+600000)records.delete(r.operation);
    }
    if(starting)return review(peer,q);
    const r=records.get(q.operation);
    if(!r||!hex(q.review,64)||r.peer!==peer||r.play!==q.play||r.actor!==q.actor||
       r.stamp!==q.stamp||!timingSafeEqual(Buffer.from(r.review),Buffer.from(q.review)))
      return answer('unknown',true);
    if(q.op==='dm-cancel')return cancel(r,'cancelled');
    if(r.state==='reviewed'&&q.op==='dm-status'){
      // A read after a lost acknowledgment fences off a delayed original send.
      return cancel(r,'cancelled');
    }
    if(r.state==='reviewed'||r.state==='pending'||r.state==='complete'){
      const failure=check(r);
      if(failure)return cancel(r,failure);
    }
    if(r.state==='reviewed'&&q.op==='dm-send'){
      r.sent=true;r.state='pending';r.used=true;
      const {operation,play,actor,stamp,binding}=r;
      const current=()=>r.state==='pending'&&!check(r);
      try{accept(r,adapter.send({operation,play,actor,stamp,binding,packet:structuredClone(r.packet),current,
        ...(r.reasoning?{reasoning:1}:{})}))}
      catch{r.state='unknown'}
    }else if(r.state==='pending'&&q.op==='dm-status'){
      try{accept(r,adapter.read(r.operation))}catch{return answer('unknown',true)}
    }
    if(r.state==='complete'){
      const failure=check(r);
      if(failure)return cancel(r,failure);
      return {...answer('complete',r.used),result:structuredClone(r.result),...(r.ticket?{follow:r.ticket}:{})};
    }
    return {...answer(r.state,r.used),...r.receipt};
  }
  function close(){
    closed=true;
    for(const r of records.values()){
      clearTimeout(r.timer);
      if(r.state==='pending'||r.typed)cancel(r,'cancelled');
    }
    records.clear();dialogue?.clear();key.fill(0);
    try{adapter.close()}catch{}
  }
  function capability(){
    const s=status();
    return !closed&&typeof s.binding==='string'&&s.binding?s.state:null;
  }
  return {handle,close,capability,reasoning:dialogue?1:0};
}
module.exports={create,project,commands};
