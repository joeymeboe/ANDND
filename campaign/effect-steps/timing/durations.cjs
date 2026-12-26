'use strict';

// Policy names and removal conditions come from data. A channel belongs
// to the maintaining actor. The resulting benefit may affect someone else.
module.exports = function(records,input,host) {
  const {fields,identity,integer,typed,requireValue,list,index} = host.inputs;
  const {policies,active,used,at,steps} = fields(input,['policies','active','used','at','steps'],'duration');
  const byId=index(policies,'duration.policy');
  const slots=new Map();
  for (const p of policies) {
    fields(p,['id','slot','mode','ends'],'duration.policy');
    identity(p.slot,'duration.slot');
    requireValue(['exclusive','stack'].includes(p.mode),'duration.mode');
    requireValue(!slots.has(p.slot) || slots.get(p.slot)===p.mode,'duration.mixed');
    slots.set(p.slot,p.mode);
    for (const key of list(p.ends,'duration.ends')) identity(key,'duration.event');
  }
  const expired=new Set(list(used,'duration.used').map(id=>identity(id,'duration.used')));
  requireValue(expired.size===used.length,'duration.duplicate');
  const running=new Map();
  let time=integer(at,'duration.at',0);
  const frames=[];
  function check(entry) {
    fields(entry,['id','policy','owner','source','subject','due','balance'],'duration.entry');
    integer(entry.balance,'duration.balance',0);
    const rule=byId.get(entry.policy);
    requireValue(rule,'duration.unknown');
    identity(entry.source,'duration.source');
    identity(entry.id,'duration.id');
    for (const id of [entry.owner,entry.subject]) typed(records,'Value',{kind:'ref',id});
    requireValue(!running.has(entry.id) && !expired.has(entry.id),'duration.reused');
    if (entry.due!==null) integer(entry.due,'duration.due',time+1);
    if (rule.mode==='stack') return [];
    return Array.from(running.values()).filter(e=>e.owner===entry.owner &&
      byId.get(e.policy).slot===rule.slot).map(e=>e.id);
  }
  for (const current of list(active,'duration.active')) {
    requireValue(!check(current).length,'duration.conflict');
    running.set(current.id,current);
  }
  function open() {return Array.from(running.values()).sort((a,b)=>a.id<b.id ? -1 : a.id>b.id ? 1 : 0);}
  for (const step of list(steps,'duration.steps')) {
    requireValue(step && typeof step.kind==='string','duration.step');
    const ended=[];
    function stop(id) {
      ended.push(id);
      expired.add(id);
      running.delete(id);
    }
    if (step.kind==='advance') {
      fields(step,['kind','at'],'duration.advance');
      time=integer(step.at,'duration.next',time);
      for (const e of open().filter(e=>e.due!==null && e.due<=time).sort((a,b)=>a.due-b.due)) stop(e.id);
    } else if (step.kind==='begin') {
      const {entry,decision}=fields(step,['kind','entry','decision'],'duration.begin');
      const collisions=check(entry);
      requireValue(['keep','replace','cancel'].includes(decision),'duration.choice');
      if (decision==='replace' || (!collisions.length && decision==='keep')) {
        for (const id of collisions) stop(id);
        running.set(entry.id,entry);
      }
    } else {
      const {owner,key,resolved,source}=fields(step,['kind','owner','key','resolved','source'],'duration.signal');
      requireValue(step.kind==='signal' && typeof resolved==='boolean','duration.event');
      typed(records,'Value',{kind:'ref',id:owner});
      if (source!==null) identity(source,'duration.source');
      identity(key,'duration.event');
      if (resolved) {
        for (const e of open()) {
          if (e.owner===owner && (source===null || source===e.source) &&
              list(byId.get(e.policy).ends,'duration.ends').includes(key)) stop(e.id);
        }
      }
    }
    frames.push({at:time,ended,active:open().map(e=>({id:e.id,balance:e.balance}))});
  }
  return {at:time,active:open(),used:Array.from(expired).sort(),frames};
};
