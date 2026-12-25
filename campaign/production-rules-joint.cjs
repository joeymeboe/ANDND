'use strict';
// One owner stages the whole group. Child previews and roll validation happen
// on disposable copies of the same prior ledger. Only a successful confirmation
// can publish the debit and the outcome together.
const {fields,list,plain,check,key,journal}=require('./rules-expansion/record.cjs');
const R=require('../game/dm-rules.js');

function collective(session,sheet,source,rounds){
  const core=session(source),initial=core.start();
  plain(rounds);
  list(rounds,1,8);
  list(source.decisions,2,32);
  const actors=new Map(source.actors.map(a=>[a.id,sheet(a,source.traits?.[a.id])]));
  const decisions=new Map(structuredClone(source.decisions).map(d=>[d.id,d]));
  const schedule=new Map(),assigned=new Set();
  const send=(state,d,verb,payload={})=>core.send(state,{...payload,verb,decision:d.id,actor:d.actor,
    revision:state.revision,request:'op'+state.revision});
  function preview(state,entries,kind){
    const actions=new Set();
    const plans=entries.map(d=>send(state,d,'prepare').pending.plan);
    for(const plan of plans){
      check(['skill','ability'].includes(plan.kind));
      if(kind==='contest')check(!plan.autoFail);
      else check(['kind','ability','skill','tool','dc'].every(k=>plan[k]===plans[0][k]));
      for(const cost of plan.costs){
        const id=JSON.stringify([cost.actor,cost.id]);
        check(!actions.has(id));actions.add(id);
      }
    }
    return plans;
  }
  for(const round of rounds){
    fields(round,['id','kind','decisions']);
    const {id,kind}=round;
    check(key(id)&&!schedule.has(id)&&['group','contest'].includes(kind));
    list(round.decisions,2,kind==='contest'?2:8);
    const entries=round.decisions.map(name=>{
      check(decisions.has(name)&&!assigned.has(name));
      assigned.add(name);return decisions.get(name);
    });
    check(new Set(entries.map(d=>d.actor)).size===entries.length);
    preview(initial,entries,kind);
    schedule.set(id,{kind,entries});
  }
  check(assigned.size===decisions.size);
  const base=['request','revision','round','verb'];
  function step(state,c){
    const {round,verb}=c;
    check(schedule.has(round)&&!state.finished.includes(round));
    const {kind,entries}=schedule.get(round);
    if(verb==='prepare'){
      fields(c,base);check(!state.pending&&state.revision<=509);
      state.pending={round,plans:preview(state.ledger,entries,kind),rolls:null};
      return null;
    }
    const p=state.pending;
    check(p?.round===round);
    if(verb==='cancel'){
      fields(c,base);check(!p.rolls);state.pending=null;return null;
    }
    fields(c,[...base,'members']);
    list(c.members,entries.length,entries.length);
    if(verb==='roll'){
      check(!p.rolls);
      p.rolls=entries.map((d,i)=>{
        const m=c.members[i];
        fields(m,['actor','roll']);check(m.actor===d.actor);
        fields(m.roll,['faces'],['reroll']);
        send(send(state.ledger,d,'prepare'),d,'roll',m.roll);
        return m.roll;
      });
      return null;
    }
    check(verb==='confirm'&&p.rolls);
    let next=state.ledger;
    const resolved=entries.map((d,i)=>{
      const m=c.members[i];
      fields(m,['actor','bonus']);check(m.actor===d.actor);
      const prepared=send(next,d,'prepare');
      const request={...d.request,effects:prepared.pending.effects};
      if(request.helper)request.helper={...request.helper,actor:actors.get(request.helper.actor)};
      next=send(send(prepared,d,'roll',p.rolls[i]),d,'confirm',{bonus:m.bonus});
      return {actor:actors.get(d.actor),request,faces:{...p.rolls[i],...m.bonus}};
    });
    const outcome=kind==='contest'?R.contest(...resolved):R.group(resolved);
    for(const [i,result] of outcome.results.entries()){
      const committed=next.entries[state.ledger.entries.length+3*i+2].result;
      check(committed.actor===result.actor&&committed.total===result.total);
    }
    state.ledger=next;state.finished.push(round);state.pending=null;
    return outcome;
  }
  return Object.freeze(journal(['andnd.joint.1',initial.basis,rounds],
    ()=>({ledger:structuredClone(initial),pending:null,finished:[]}),step));
}
module.exports={collective};
