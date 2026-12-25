'use strict';
// Private disposable host. Source-specific facts and trial states must never
// be sent to players, imported as scenes or handed to an untrusted narrator.
const {createModifiers}=require('../rules-expansion/modifiers.cjs');
const {check,key,fields,list,plain,wire,digest,parse,journal}=require('../rules-expansion/record.cjs');
const hex=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const token=v=>typeof v==='string'&&v.length>=2&&v.length<=64&&/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(v);
function bind(C,text,head){
  check(typeof text==='string'&&text.length<=524288&&text.endsWith('\n')&&digest(text)===head);
  const batch=parse(text.slice(0,-1));
  fields(batch,['basis','format','items','scope','reportable','trained']);
  check(batch.format==='andnd.private.outcomes.2'&&batch.scope==='disposable-only'&&hex(batch.basis));
  const decisions=new Map(),triggers=new Set(),facts=new Set(),proofs=new Set();
  const rules=createModifiers(C);
  list(batch.items,16,128);
  for(const item of batch.items){
    fields(item,['all','check','id','onPass','onFail','proof','trigger']);
    check(typeof item.id==='string'&&/^[a-d][0-9]{2}$/.test(item.id)&&!decisions.has(item.id));
    check(hex(item.proof)&&!proofs.has(item.proof)&&token(item.trigger)&&!triggers.has(item.trigger));
    proofs.add(item.proof);
    triggers.add(item.trigger);
    const spec=item.check;
    fields(spec,['kind','ability','dc',...(['skill','passive'].includes(spec.kind)?['skill']:[])]);
    rules.preview(C.intro('wizard'),spec);
    for(const fact of [item.onPass,...(item.onFail?[item.onFail]:[])]){
      fields(fact,['fact','audience']);
      check(['actor','present'].includes(fact.audience)&&token(fact.fact)&&fact.fact.startsWith(item.id[0]+'-'));
      check(!facts.has(fact.fact));
      facts.add(fact.fact);
    }
    check(item.onFail===null||typeof item.onFail==='object');
    list(item.all,1,8);
    const seen=new Set();
    for(const p of item.all){
      fields(p,['subject','key','is']);
      check(['actor','scene'].includes(p.subject)&&token(p.key)&&typeof p.is==='boolean');
      const pair=wire([p.subject,p.key]);
      check(!seen.has(pair));
      seen.add(pair);
    }
    decisions.set(item.id,item);
  }
  list(batch.reportable,3,3);
  list(batch.trained,1,1);
  const trained=decisions.get(batch.trained[0]);
  check(trained&&trained.check.kind==='ability'&&trained.all.filter(p=>p.subject==='actor'&&p.is).length>=2);
  trained.trainedTool=true;
  check(new Set(batch.reportable).size===3);
  for(const id of batch.reportable){
    const item=decisions.get(id);
    check(item&&item.onPass.audience==='actor'&&item.onFail===null&&item.check.kind!=='save');
  }
  return Object.freeze({journey:scope=>journey(C,rules,decisions,head,batch.reportable,scope)});
}

function journey(C,rules,decisions,head,reportable,source){
  fields(source,['id','actors','visits']);
  check(key(source.id));
  list(source.actors,1,8);
  plain(source.visits);
  list(source.visits,1,128);
  const scope=structuredClone(source),roster=new Map(),visits=new Map(),planned=new Set();
  for(const actor of scope.actors){
    C.validate(actor);
    check(key(actor.id)&&actor.hp>0&&!roster.has(actor.id));
    roster.set(actor.id,actor);
  }
  for(const v of scope.visits){
    fields(v,['id','decision','actor','present','witnesses','adjustment','reports']);
    check(key(v.id)&&!visits.has(v.id)&&decisions.has(v.decision)&&!planned.has(v.decision));
    for(const ids of [v.present,v.witnesses]){
      list(ids,1,roster.size);
      check(ids.includes(v.actor)&&new Set(ids).size===ids.length&&ids.every(id=>roster.has(id)));
    }
    check(v.witnesses.every(id=>v.present.includes(id)));
    // Adjustments exist only to exercise passive thresholds on synthetic sheets.
    const task=decisions.get(v.decision);
    check(v.adjustment===0||task.check.kind==='passive'&&[-1,1].includes(v.adjustment));
    list(v.reports,0,8);
    const distinct=new Set();
    for(const permit of v.reports){
      fields(permit,['source','from','to']);
      const origin=visits.get(permit.source);
      check(origin&&origin.actor===permit.from&&permit.from!==permit.to);
      check(v.present.includes(permit.from)&&v.present.includes(permit.to));
      check(reportable.includes(origin.decision));
      const pair=wire([permit.source,permit.to]);
      check(!distinct.has(pair));
      distinct.add(pair);
    }
    visits.set(v.id,v);
    planned.add(v.decision);
  }
  const specFor=(v,item)=>v.adjustment?
    {...item.check,[v.adjustment===1?'advantage':'disadvantage']:1}:item.check;
  const common=['verb','request','revision','visit','actor'];
  const initial=()=>({pending:null,current:null,settled:[],memories:[],effects:[]});
  function step(state,c){
    const v=visits.get(c.visit);
    check(v);
    const item=decisions.get(v.decision),actor=roster.get(v.actor),spec=specFor(v,item);
    const effects=item.trainedTool?{trainedTool:true}:{};
    if(c.verb==='report'){
      fields(c,[...common,'source','to']);
      check(!state.pending&&state.current===v.id);
      check(v.reports.some(p=>p.source===c.source&&p.to===c.to&&p.from===c.actor));
      const origin=visits.get(c.source);
      const label=decisions.get(origin.decision).onPass.fact;
      check(state.memories.some(m=>m.owner===c.actor&&m.fact===label&&m.via==='direct'));
      check(!state.memories.some(m=>m.owner===c.to&&m.fact===label));
      state.memories.push({owner:c.to,fact:label,via:'report',from:c.actor,visit:v.id});
      return null;
    }
    check(c.actor===v.actor);
    if(c.verb==='prepare'){
      fields(c,common);
      check(!state.pending&&state.revision<=510&&!state.settled.includes(v.id));
      state.current=v.id;
      state.pending={visit:v.id,plan:rules.preview(actor,spec,effects)};
      return null;
    }
    check(state.pending?.visit===v.id);
    if(c.verb==='cancel'){
      fields(c,common);
      state.pending=null;
      state.current=null;
      return null;
    }
    fields(c,[...common,'faces']);
    check(c.verb==='confirm');
    const result=rules.resolve(actor,spec,effects,{faces:c.faces});
    const f=result.success?item.onPass:item.onFail;
    if(f){
      // Mechanical save classifications are not observations or dialogue.
      if(spec.kind==='save')state.effects.push({target:v.actor,visit:v.id,fact:f.fact});
      else for(const owner of f.audience==='actor'?[v.actor]:v.witnesses)
        state.memories.push({owner,fact:f.fact,via:'direct',visit:v.id});
    }
    state.pending=null;
    state.settled.push(v.id);
    return result;
  }
  const log=journal(['andnd.visits.2',head,scope],initial,step);
  // Require a fresh, host-only attestation at each step. Replay reuses the
  // sealed visit definition, never a client-supplied success or witness list.
  function send(state,context,command){
    plain(command);
    plain(context);
    const v=visits.get(command.visit);
    check(v&&context.visit===v.id&&context.play===scope.id);
    const d=decisions.get(v.decision);
    if(command.verb==='report'){
      fields(context,['play','revision','visit','actor','present','source','to','proof']);
      check(context.revision===command.revision&&context.proof===d.proof);
      check(context.actor===command.actor&&context.source===command.source&&context.to===command.to);
      check(wire(context.present)===wire(v.present));
      return log.send(state,command);
    }
    check(context.actor===v.actor);
    // Cancellation is always safe if the authority has withdrawn eligibility.
    if(command.verb==='cancel'){
      fields(context,['play','revision','visit','actor','proof']);
      check(context.revision===command.revision&&context.proof===d.proof);
      return log.send(state,command);
    }
    fields(context,['play','revision','visit','actor','present','witnesses','trigger','proof','evidence']);
    check(context.revision===command.revision&&context.proof===d.proof&&context.trigger===d.trigger);
    check(wire(context.present)===wire(v.present)&&wire(context.witnesses)===wire(v.witnesses));
    list(context.evidence,d.all.length,d.all.length);
    const seen=new Set();
    for(const fact of context.evidence){
      fields(fact,['subject','id','key','value']);
      check(fact.id===(fact.subject==='actor'?v.actor:v.id));
      const i=d.all.findIndex(p=>p.subject===fact.subject&&p.key===fact.key&&p.is===fact.value);
      check(i!==-1&&!seen.has(i));
      seen.add(i);
    }
    return log.send(state,command);
  }
  function observations(state,owner){
    check(roster.has(owner));
    const cp=log.checkpoint(state);
    return JSON.parse(cp.text).memories.filter(m=>m.owner===owner);
  }
  return Object.freeze({...log,send,observations});
}
module.exports={bind};
