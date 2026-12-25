'use strict';
const {Area:A,DMLink:L}=require('../game-runtime.cjs');
const native=require('./evidence-native.cjs');
const {check}=require('../rules-expansion/record.cjs');
const actor=id=>id==='hero'||id==='ally';
const safe=(text,max)=>typeof text==='string'&&text.length<=max&&text.trim().length>0&&
  text.trim()===text&&text.isWellFormed()&&!/[\p{Cc}\p{Cf}]/u.test(text);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const unique=values=>[...new Set(values)];
const intersects=(a,b)=>a.some(x=>b.includes(x));
const links=r=>[r.subject,...(r.related||[])];
const aliases={
  children:['child','kids','doll','figures'],light:['dark','darkness','smoke','torch','lit'],
  encounter:['fight','combat','enemy','battle'],door:['doors','lock'],stairs:['staircase'],
  passage:['opening','panel','exit'],companion:['partner','friend','healing','together'],
  item:['object','items'],floor:['gap'],travel:['moved','movement']
};
function requested(facts,actions,question){
  const words=question.toLowerCase().match(/[a-z]+/g)||[];
  return unique([...facts.flatMap(links),...actions.map(a=>a.subject)])
    .filter(x=>intersects([x,...(aliases[x]||[])],words)).sort();
}
// Keep the two latest firsthand changes per subject. Reports and retained
// knowledge are independent. A correction replaces only its own source.
function remember(dm,state,context,extra){
  const {scope}=context,{play,actor:k,edition,rules,revision,head}=scope;
  const steps=dm.steps(state),changes=new Map(),retained=new Map();
  check(steps.length===revision&&(!revision||steps.at(-1).head===head));
  for(const [i,step] of steps.entries()){
    check(step.revision===i+1&&L.hex(step.head));
    const rows=dm.resolve(state,{play,edition,rules,revision:i+1,head:step.head});
    for(const row of rows){
      const {kind,cause,target,audience,data}=row;
      if(!['repeat','once'].includes(kind)||!Array.isArray(audience)||!audience.includes(k)||
        !audience.every(actor)||unique(audience).length!==audience.length)continue;
      // No narration, raw row text, stored rolls or private label enters
      // the mapping result. An empty or cancelled step contributes nothing.
      const event={kind,cause,target,audience,data};
      const value=native.event(event,context)??extra?.event?.(event,context);
      if(!value)continue;
      const key=JSON.stringify([value.kind,value.subject,value.predicate,value.speaker]);
      // Never revive an obsolete value if its replacement cannot fit.
      retained.delete(key);
      if(value.revoke)continue;
      if(!safe(value.text,240))continue;
      const ref={...value,revision:i+1,time:'past',source:cause,audience:[...audience]};
      if(ref.kind==='change'){
        const recent=changes.get(ref.subject)||[];
        changes.set(ref.subject,[...recent,ref].slice(-2));
      }else if(ref.kind==='knowledge'||ref.kind==='report'&&ref.speaker)retained.set(key,ref);
    }
  }
  const recent=[];
  for(const rows of changes.values()){
    if(rows.length===2&&rows[0].text!==rows[1].text){
      const first=rows[0],text='Earlier, '+first.text[0].toLowerCase()+first.text.slice(1);
      if(safe(text,240))recent.push({...first,text});
    }
    recent.push(rows.at(-1));
  }
  return [...retained.values(),...recent];
}
const decision=require('../decision-stamp.cjs');
function capture(dm,state,extra,routine,prefs){
  const s=state.play,k=s.actor,head=dm.head(state);
  const v=prefs?.values.quickRitual===true?dm.view(state,1):dm.view(state);
  const {play,revision}=s,edition=dm.revision,rules=dm.rules;
  check(actor(k)&&v.actor===k&&L.hex(play,32)&&L.hex(head)&&L.hex(edition)&&L.hex(rules)&&
    state.revision===edition&&Number.isSafeInteger(revision)&&revision>=0&&revision<=A.maxHistory&&
    v.head===head&&!s.pending&&!v.pending&&!v.outcome&&!v.paused&&s.members[k].status==='alive'&&
    dm.member(state,k).creator===2&&Array.isArray(v.actions)&&v.actions.length&&v.actions.length<=512);
  const scope={play,actor:k,edition,rules,head,revision,stamp:decision(L.digest([play,revision,head]),prefs?.revision)};
  const context={s,v,scope},present=native.current(context);
  check(present);
  if(routine===true&&present.visible&&dm.routine){
    const pickup=require('../routine-actions.cjs').suggestion(v,dm.routine(state));
    if(pickup){present.facts.push(pickup.fact);present.actions.push(pickup.action)}
  }
  // The optional policy is supplied at host construction only. Production
  // binds no fixture. In particular, payloads cannot define new mappings.
  const addon=present.visible&&extra?.current?.(context);
  const facts=[],seen=new Set();
  for(const claim of [...present.facts,...(addon?.facts||[])]){
    const key=JSON.stringify([claim.subject,claim.predicate]);
    if(seen.has(key)||!safe(claim.text,240))continue;
    seen.add(key);
    facts.push({...claim,kind:'sight',revision,time:'current',source:'view',audience:[k]});
  }
  const actions=[];
  for(const a of [...present.actions,...(addon?.actions||[])]){
    if(!safe(a.label,120)||typeof a.choice!=='string'||!a.choice||
      v.actions.filter(b=>b.label===a.label).length!==1||
      v.actions.filter(b=>b.id===a.choice).length!==1||
      !v.actions.some(b=>b.id===a.choice&&b.label===a.label&&b.verb===a.verb))continue;
    if(!actions.some(b=>a.choice===b.choice))actions.push({...a});
  }
  facts.push(...remember(dm,state,context,extra));
  return A.freeze({scope,facts,actions});
}
function packetFor(snapshot,question,subjects){
  if(!safe(question,400)||!Array.isArray(subjects)||subjects.some(x=>typeof x!=='string'))return null;
  const {facts,actions,scope}=snapshot;
  const named=requested(facts,actions,question);
  // A follow-up can narrow an existing snapshot, never manufacture a
  // subject or silently carry an anchor onto a newly named topic.
  if(subjects.length&&(!subjects.every(s=>facts.some(r=>links(r).includes(s)))||
    named.some(s=>!subjects.includes(s))))return null;
  const focus=subjects.length?subjects:named;
  const ask=question.toLowerCase();
  const sight=/\b(?:see|visible|in sight|look like)\b/.test(ask);
  const why=/\b(?:why|matter|keep|explain)\b/.test(ask);
  const recent=/\b(?:happened|changed|recent|previously|before|earlier|last)\b/.test(ask);
  const reports=/\b(?:said|say|told|heard|report|learned|remember|asked)\b/.test(ask);
  const advice=!sight&&/\b(?:should|could|can i|how (?:can|do|to)|options?|suggest|next|available|advice|may i)\b/.test(ask);
  if(!focus.length&&!sight&&!recent&&!reports&&!advice&&!/\b(?:here|around|scene|now|nearby)\b/.test(ask))return null;
  if(!focus.length&&(/^(?:why|which one|how|then)[?.!]*$/.test(ask)||/\b(?:it|him|her|them|that)\b/.test(ask)))return null;
  const topics=unique([...focus,...facts.filter(r=>intersects(links(r),focus)).flatMap(links)]);
  const rank=r=>Number(focus.includes(r.subject))*20+Number(intersects(links(r),focus))*10+
    Number(recent&&r.kind==='change'||(reports||why)&&['report','knowledge'].includes(r.kind))*6+
    Number(r.kind==='sight'&&!recent&&!reports)*3;
  const candidates=facts.filter(r=>(!topics.length||intersects(links(r),topics))&&
    (!sight||r.kind==='sight')&&(!recent||why||r.kind==='change'||r.kind==='report'||focus.length))
    .sort((a,b)=>rank(b)-rank(a)||b.revision-a.revision||cmp(a.subject,b.subject)||cmp(a.predicate,b.predicate));
  if(/\b(?:say|said|told|report|asked)\b/.test(ask)&&!candidates.some(r=>r.kind==='report'))return null;
  const packet={question,facts:[],actions:[]},refs=[],actionRefs=[];
  const fits=()=>Buffer.byteLength(JSON.stringify(packet),'utf8')<=8192;
  for(const ref of candidates){
    if(packet.facts.length===16)break;
    if(packet.facts.includes(ref.text))continue;
    packet.facts.push(ref.text);
    if(!fits()){packet.facts.pop();continue}
    refs.push(ref);
  }
  if(advice)for(const a of actions){
    if(actionRefs.length===24)break;
    if(topics.length&&!topics.includes(a.subject))continue;
    packet.actions.push(a.label);
    if(!fits()){packet.actions.pop();continue}
    actionRefs.push(a);
  }
  if(!refs.length&&!actionRefs.length)return null;
  return A.freeze({scope,packet,refs,choices:actionRefs.map(a=>a.choice),actionRefs});
}
function bind(extra){
  const issued=new WeakSet();
  function snapshot(dm,state,routine=false,prefs){
    try{
      const result=capture(dm,state,extra,routine,prefs);
      issued.add(result);return result;
    }catch{return null}
  }
  function select(current,question,{subjects=[]}={}){
    return issued.has(current)?packetFor(current,question,subjects):null;
  }
  function mentions(current,question){
    return issued.has(current)&&safe(question,400)?requested(current.facts,current.actions,question):[];
  }
  function project(dm,state,request,options){
    const current=snapshot(dm,state);
    if(!current||!request||['play','actor','stamp'].some(k=>request[k]!==current.scope[k])||
      ['rules','revision','edition','head'].some(k=>Object.hasOwn(request,k)&&request[k]!==current.scope[k]))return null;
    return select(current,request.question,options);
  }
  return Object.freeze({snapshot,select,project,mentions});
}
module.exports={bind};
