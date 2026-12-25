'use strict';
// Desktop only. No transport, execution, session mutation or transcript.
const {randomBytes,createHash}=require('node:crypto');
const {isDeepStrictEqual:same}=require('node:util');
const {explain,infer,sight,report,visibility}=require('./answer-language.cjs');
const clarify=Object.freeze({kind:'clarify'});
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&
  Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const index=(n,a)=>Number.isSafeInteger(n)&&n>=0&&n<a.length;
const unique=a=>[...new Set(a)];
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const linked=(r,s)=>r.subject===s||r.related?.includes(s);
const duration=300000;
function goal(question){
  const q=question.toLowerCase();
  if(/\b(?:why|describe|changed|happened|past|earlier|previously|before|saw|see|seen|said|told|remember|report|asked)\b/.test(q)||
     !/\b(?:should|could|can i|how (?:can|do|to)|options?|suggest|next|available|advice|may i)\b/.test(q))return;
  if(/\b(?:ask|speak|talk)\b/.test(q))return 'talk';
  if(/\b(?:take|pick up) (?:the )?(?:wine )?glasses\b/.test(q))return 'take';
  if(/\b(?:pick|unlock|lock)\b/.test(q))return 'lock';
  if(/\bopen\b/.test(q))return 'open';
  if(/\b(?:go|leave|through|route|way|travel)\b/.test(q))return 'go';
  if(/\b(?:dodge|escape|drink|heal|healing)\b/.test(q))return 'tactic';
  if(/\b(?:light|dark|darkness)\b/.test(q))return 'light';
  if(/\b(?:inspect|examine|search)\b/.test(q))return 'inspect';
  if(/\b(?:options?|suggest|next|available|advice|what (?:can|could|should|may) i do)\b/.test(q))return 'general';
}
function relevant(a,ref,q){
  const g=goal(q);
  if(!g||!sight(ref)||ref.subject!==a.subject)return false;
  switch(a.verb){
    case 'take':return a.label==='Take wine glasses'&&a.subject==='glasses'&&
      ref.predicate==='available'&&ref.value===true&&['take','general'].includes(g);
    case 'talk':return (g==='talk'||g==='general')&&ref.predicate==='presence'&&ref.value===true;
    case 'go':return (g==='go'||g==='general')&&ref.predicate==='route';
    case 'inspect':
      if(a.label==='Open the door')return ref.predicate==='reach'&&['open','general'].includes(g);
      return a.label==='Examine the open passage'&&ref.predicate==='open'&&['inspect','general'].includes(g);
    case 'check':return g==='lock'&&ref.predicate==='reach'&&a.label==='Pick the lock · Thieves';
    case 'ability':return ['light','general'].includes(g)&&a.label==='Light · Action · 1 hour'&&
      visibility(ref)&&ref.value==='dark';
    case 'tactic':return ref.predicate==='active'&&ref.value===true&&(
      g==='general'&&a.label==='Dodge · Action'||g==='tactic'&&
      /^(Dodge|Escape|Drink)\b/.test(a.label)&&q.toLowerCase().split(/[^a-z]+/).includes(a.label.split(' ')[0].toLowerCase()));
    default:return false;
  }
}
function reason(selection,i,refs,topic){
  const {packet,actionRefs,choices}=selection;
  if(!index(i,actionRefs))return null;
  const a=actionRefs[i];
  if(choices[i]!==a.choice||packet.actions[i]!==a.label||
    actionRefs.filter(x=>x.label===a.label||x.choice===a.choice).length!==1)return null;
  if(topic&&a.subject!==topic&&!refs.some(r=>r.subject===a.subject&&report(r)&&r.related?.includes(topic)))return null;
  return refs.find(r=>relevant(a,r,packet.question));
}
function answer(selection,proposal,topic){
  const {packet,refs,actionRefs}=selection,{question}=packet;
  let used,relation,draft,action;
  if(proposal?.kind==='action'&&exact(proposal,['kind','index'])){
    action=proposal.index;
    const basis=reason(selection,action,refs,topic);
    if(!basis)return;
    used=[basis];
    const reports=refs.filter(r=>report(r)&&r.subject===basis.subject);
    if(reports.length===1&&actionRefs[action].verb==='talk')used.push(reports[0]);
    relation=infer(used);
  }else{
    if(proposal?.kind==='facts'&&exact(proposal,['kind','indices'])){
      // Legacy providers select indices. All wording is produced locally.
    }else if(proposal?.kind==='explain'&&exact(proposal,['kind','relation','indices','text',
      ...(Object.hasOwn(proposal,'action')?['action']:[])])){
      if(typeof proposal.text!=='string'||typeof proposal.relation!=='string')return;
      draft=proposal.text;relation=proposal.relation;
      if(proposal.action!==null&&Object.hasOwn(proposal,'action')){
        if(!index(proposal.action,actionRefs))return;
        action=proposal.action;
      }
    }else return;
    const ids=proposal.indices;
    if(!Array.isArray(ids)||!ids.length||ids.length>4||new Set(ids).size!==ids.length||
      !Array.from(ids).every(i=>index(i,refs)))return;
    used=ids.map(i=>refs[i]);
    // The older selector returns relevance order, often newest first.
    // An explicit sequence proposal must itself be chronological.
    if(!relation&&used.length===2&&used.every(r=>r.kind==='change'))
      used.sort((a,b)=>a.revision-b.revision);
    relation??=infer(used);
    if(action!==undefined&&!reason(selection,action,used,topic))return;
  }
  if(topic&&!used.some(r=>linked(r,topic)))return;
  const text=explain(used,relation,draft,question);
  if(!text)return;
  const result={kind:'explain',text};
  if(action!==undefined){
    const {choice,label}=actionRefs[action];
    Object.assign(result,{choice,label});
  }
  return {used,relation,result:Object.freeze(result)};
}
function create({evidence=require('./evidence.cjs'),now=Date.now}={}){
  const handles=new Map(),prepared=new WeakMap();
  function prune(){
    const t=now();
    for(const [id,h] of handles)if(t>=h.expires)handles.delete(id);
    return t;
  }
  function authorized(h,snapshot,peer){
    return h&&peer===h.peer&&same(h.scope,snapshot?.scope)&&
      h.keys.every(key=>snapshot.facts.some(r=>digest(r)===key));
  }
  function prepare(snapshot,question,{peer,follow}={}){
    try{
      prune();
      if(!snapshot||typeof question!=='string')return null;
      const named=evidence.mentions(snapshot,question);
      let topic=named.length===1?named[0]:null,anchor=null;
      // Explicit corrections start from current evidence alone. Don't
      // resolve an unknown named correction to a previous subject.
      if(!named.length&&follow!=null){
        const h=handles.get(follow);
        if(!authorized(h,snapshot,peer)||/\b(?:meant|mean|instead|actually)\b/i.test(question))return null;
        if(!/^(?:why|how|what|which|can|may|should|could|is|are|do|does|did|then|and|where|when|tell|explain|it|he|she|they)\b/i.test(question))return null;
        const person=/\b(?:him|her|he|she|them|they)\b/i.test(question);
        topic=person?h.person:h.topic;
        if(!topic)return null;
        anchor=follow;
      }
      const subjects=anchor?[topic]:[];
      const p=evidence.select(snapshot,question,{subjects});
      if(!p)return null;
      prepared.set(p,{peer,topic,subjects,anchor});
      return p;
    }catch{return null}
  }
  function fresh(p,snapshot){
    const state=prepared.get(p);
    prune();
    if(!state)return false;
    const handle=state.handle||state.anchor;
    if(handle&&!authorized(handles.get(handle),snapshot,state.peer))return false;
    return same(p,evidence.select(snapshot,p.packet.question,{subjects:state.subjects}));
  }
  function resolve(p,proposal,snapshot){
    try{
      if(!fresh(p,snapshot))return clarify;
      const state=prepared.get(p),out=answer(p,proposal,state.topic);
      if(!out)return clarify;
      state.answer=out;
      return out.result;
    }catch{return clarify}
  }
  function recheck(p,result,snapshot){
    try{
      const out=prepared.get(p)?.answer;
      return !!out&&same(out.result,result)&&fresh(p,snapshot);
    }catch{return false}
  }
  function remember(p,result,{peer,expires}={}){
    const state=prepared.get(p),out=state?.answer,t=prune();
    if(!out||!same(out.result,result)||typeof peer!=='string'||!peer||peer!==state.peer||
      !Number.isSafeInteger(expires)||expires<=t)return null;
    if(state.handle)return handles.has(state.handle)?state.handle:null;
    if(state.anchor&&!handles.has(state.anchor))return null;
    const subjects=unique(out.used.map(r=>r.subject));
    const topic=subjects.includes(state.topic)?state.topic:subjects.length===1?subjects[0]:null;
    const people=unique(out.used.flatMap(r=>report(r)?[r.subject,r.speaker]:
      r.predicate==='presence'?[r.subject]:[]));
    // A display acknowledgment supersedes the prior focus, including
    // when the answer has no single antecedent. A status poll never does.
    for(const [id,h] of handles)if(h.peer===peer&&h.scope.play===p.scope.play)handles.delete(id);
    if(!topic)return null;
    if(handles.size>=64)handles.delete(handles.keys().next().value);
    const handle=randomBytes(16).toString('hex');
    handles.set(handle,{peer,scope:p.scope,expires:Math.min(t+duration,expires),topic,
      person:people.length===1?people[0]:null,relation:out.relation,keys:out.used.map(digest)});
    state.handle=handle;
    return handle;
  }
  function clear(){handles.clear()}
  return Object.freeze({prepare,resolve,recheck,remember,clear});
}
module.exports=Object.freeze({create});
