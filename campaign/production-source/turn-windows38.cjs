'use strict';
// Read only an independently head-checked rehearsal of the source-defined budget.
// Named turns are neither elapsed world time nor permission for the source actor to act.
const {digest,wire,fields,check,plain}=require('../rules-expansion/record.cjs');
const {review}=require('./actor_review31.cjs');
const timing='985556c282fcbae319f8117ccbe2df3bc21ddccd53788e5120e9bd84a7f884da';

function bind(role,actorText,clockText,scope,scopeHead){
  const actor=review(role,actorText);
  check(typeof clockText==='string'&&digest(clockText)===timing);
  const source=JSON.parse(actorText),b=source.budget,data=JSON.parse(clockText);
  check(data.revision===source.revision&&data.authority==='comparison-only'&&!data.permissions.length);
  const writer=actor.turns(scope,scopeHead);
  const order=structuredClone(scope.order);
  const rules=new Map();
  for(const [index,lane] of [[1,'turn-end'],[2,'turn-start']]){
    const clause=b.clauses[index].position;
    const matches=Object.entries(data.rows).filter(([,x])=>x.unit===b.unit&&x.lane===lane&&
      x.cue.start>clause.start&&x.proof.end===clause.end);
    check(matches.length===1);
    const [id,x]=matches[0];
    check(x.proof.start===x.cue.start&&x.cue.end<x.proof.end&&x.occurrence==='named'&&
      !x.activation&&!x.writer&&!x.audience.length&&!x.checks.length&&!x.permissions.length&&
      x.proof.proof.allOptical&&clause.proof.allOptical);
    const [a,z]=x.proof.proof.indices,[l,r]=clause.proof.indices;
    check(l<a&&a<z&&z===r);
    rules.set(lane,digest(wire([timing,id,x,b.clauses[index],b.source,scopeHead])));
  }
  function load(cp,anchor){
    fields(cp,['text','head']);check(cp.head===anchor);
    return writer.restore(cp.text,anchor);
  }
  return Object.freeze({
    compare(from,to,anchors){
      // Treat the pair of writer heads as host inputs, never fields of a player request.
      plain(anchors);fields(anchors,['from','to']);
      const x=load(from,anchors.from),y=load(to,anchors.to);
      check(x.revision<=y.revision&&wire(x.entries)===wire(y.entries.slice(0,x.revision)));
      let state=x;
      const captured=[];
      for(const e of y.entries.slice(x.revision)){
        const t=order[state.next],cmd=e.command,after=writer.send(state,cmd);
        check(t&&t.id===cmd.turn);
        const owner=t.actor===b.owner;
        const lane=owner&&cmd.verb==='start'?'turn-start':!owner&&cmd.verb==='end'?'turn-end':null;
        if(lane){
          const ready=t.mayAct===true&&t.qualified===true&&state.balance!==null&&state.balance>=b.price;
          if(owner)check(after.balance===b.maximum&&after.refreshes.length===state.refreshes.length+1);
          else check(after.phase==='choice'&&after.balance===state.balance);
          const observed=owner?'refresh':ready?'opportunity':'withheld';
          const id=digest(wire([rules.get(lane),cmd.turn,state.next,after.revision]));
          captured.push({id,lane,observed});
        }
        state=after;
      }
      check(wire(state)===wire(y)&&captured.length<=order.length);
      // An uncommitted choice survives intact. No offline auto-choice or simulated loss.
      return {captured,paused:['choice','pending'].includes(y.phase),pending:y.phase==='pending',
        proof:digest(wire([timing,scopeHead,anchors,captured])),permissions:[],effect:null,elapsed:null,audience:[]};
    }
  });
}
module.exports=Object.freeze({bind});
