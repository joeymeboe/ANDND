// Internal owner API. Only the verified rules host can supply a compiled member
// and the current grant, trigger, observer, source start time and witnessed facts.
function Contributions74(core,records) {
  'use strict';
  const {identity,integer,requireValue:need,typed}=core.inputs;
  const stamp=atoms=>({unit:'clock.second',atoms:integer(atoms,'clock',0)});
  function project(channel,ledger,steps,subject,amount){
    const condition=amount.kind==='flag';
    return core.lifecycle(records,{
      base:condition?{kind:'flag',value:false}:{kind:'measure',value:{unit:amount.value.unit,atoms:0}},
      rule:condition?'any':'sum',ledger:ledger??{subject,channel,time:stamp(0),entries:[],retired:[]},steps
    });
  }
  // Each book belongs to one subject and one observer's set of outcomes.
  // Conditions and magnitudes share the existing source-aware expiry ledger.
  function update(book,now,removed=[]){
    need(now>=book.now,'time moved backwards');
    const time=stamp(now);
    const pages=book.pages.map(p=>{
      const steps=[{kind:'advance',time},...removed.map(source=>({kind:'lose-source',source}))];
      const {ledger,current}=project(p.ledger.channel,p.ledger,steps,book.subject,p.value);
      return {ledger,value:current.value};
    });
    return {subject:book.subject,pages,now};
  }
  function apply(book,definition,owner){
    const no=reason=>({status:'refused',reason,book});
    if(!definition||definition.prices.length||definition.conflict!=='mode.channel')return no('unsupported');
    const {grant,event,subject,at,started,facts}=owner;
    if(subject!==book.subject||grant.holder!==owner.actor||grant.definition!==definition.id||
      grant.kind!==definition.grantType||grant.active!==true||grant.subject!==subject)return no('grant');
    if(event.type!==definition.trigger||event.at!==at||at!==book.now)return no('event');
    const source=identity(grant.source,'source');
    const originEvent=identity(event.id,'event');
    integer(started,'start',0);
    if(started>at)return no('start');
    const expiry=definition.expiry;
    const until=expiry==='expiry.source'?null:stamp(started+Number(expiry.slice('expiry.s'.length)));
    if(until&&at>=until.atoms)return no('expired');
    const values=new Map();
    for(const n of definition.nodes){
      if(n.kind==='literal')values.set(n.id,n.value);
      else if(n.kind==='pick'&&n.option==='pick.subject')
        values.set(n.id,typed(records,'Value',{kind:'ref',id:subject}));
      else if(n.kind==='read'){
        const answer=facts.get(n.fact);
        if(answer?.at!==at||answer.event!==originEvent||answer.source!==source||
          answer.subject!==subject||typeof answer.value!=='boolean')return no('evidence');
        values.set(n.id,{kind:'flag',value:answer.value});
      }else if(n.kind==='operation'&&n.operation==='flag.and')
        values.set(n.id,{kind:'flag',value:n.inputs.every(k=>values.get(k).value===true)});
      else return no('operation');
    }
    if(values.get(definition.predicate).value!==true)return no('condition');
    const pages=new Map(book.pages.map(p=>[p.ledger.channel,p]));
    for(const c of definition.changes){
      const channel=c.operation;
      if(c.authority!=='rules'||values.get(c.subject).id!==subject||
         !values.get(c.condition).value||c.arguments.length!==1)return no('shape');
      const amount=values.get(c.arguments[0]);
      const page=pages.get(channel);
      if(page?.ledger.entries.some(r=>r.effect.definition===definition.id&&r.effect.source===source))
        return no('active');
      const id='instance.h'+Area.hash(JSON.stringify([definition.id,originEvent,channel,source]));
      if(page?.ledger.retired.includes(id))return no('duplicate');
      const effect={id,definition:definition.id,source,subject,originEvent,amount,expiry,...(until?{until}:{})};
      const steps=[{kind:'advance',time:stamp(at)},{kind:'attach',entry:{effect,blocks:[]}}];
      const {ledger,current}=project(channel,page?.ledger,steps,subject,amount);
      pages.set(channel,{ledger,value:current.value});
    }
    return {status:'applied',book:{...book,pages:[...pages.values()]}};
  }
  return Object.freeze({apply,update});
}
