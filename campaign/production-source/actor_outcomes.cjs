'use strict';
// An editor can compare an exact clause to a private rehearsal. No text,
// visibility rule, event permission, spending or terminal state is returned.
const {check,digest,wire}=require('../rules-expansion/record.cjs');
const {load:regional}=require('./regions-v2.cjs');
const {load:profiles}=require('./actor-specials.cjs');
const {prepare}=require('./outcome-review.cjs');
const writers=require('./outcome-clock-writers.cjs');
const PIN='d1de51d33a20cc6a851fcf1d6e47ef59dddfde4311c50138c99b46229e0b9c21';
function review(role,raw,sources){
  check(role==='editor'&&typeof raw==='string'&&digest(raw)===PIN);
  const packet=JSON.parse(raw),clocks=prepare(sources),parent=JSON.parse(sources);
  check(!packet.permissions.length&&!packet.approvedEndings.length&&packet.authority==='comparison-only');
  const projected=(head,id,status,revision)=>Object.freeze({
    reference:id?digest(wire([PIN,head,id,status,revision])):null,
    status,revision,permissions:Object.freeze([]),terminal:false
  });
  function regionalReader(files){
    const owner=regional(files);
    check(digest(files.regional)===parent.parents['regions-v2']);
    return (scope,text,head)=>{
      const s=owner.tour(scope).restore(text,head);
      check(!s.closed&&!s.pending&&s.boundary&&s.boundary===s.current);
      const v=scope.visits.find(z=>z.id===s.current),result=s.results.at(-1);
      check(v.variant===0&&v.participants.length===1&&result.source===v.id&&typeof result.success==='boolean');
      check(result.effectsApplied===false&&result.terminal===false&&
        (!result.classification||result.classification.target===v.participants[0].actor));
      const rows=packet.verdicts.filter(z=>z.binding?.decision===v.decision&&z.binding.stage!=='repeat');
      check(rows.length&&rows.every(z=>z.binding.record===result.record&&
        parent.markers.some(m=>m.id===z.id&&m.region===v.region)));
      const chosen=rows.filter(q=>q.direction===(result.success?'pass':'fail'));
      check(chosen.length<=1);
      return projected(head,chosen[0]?.id,chosen.length?'compare':'unknown',s.revision);
    };
  }
  function actorReader(files){
    const owner=profiles(files);
    const cases=JSON.parse(files.specials).cases;
    return (cfg,text,head)=>{
      // One isolated event lets us distinguish the original save from a
      // renewed attempt. A hold or pending release has no result to borrow.
      const s=owner.open(cfg).restore(text,head);
      check(!s.pending&&cfg.events.length===1&&s.rolls.length>0);
      const ev=cfg.events[0],member=cfg.members.find(x=>x.id===ev.source);
      const effect=cases.find(c=>c.source===member.profile);
      check(effect?.result.kind==='repeat'&&s.rolls.every(r=>r.event===ev.id));
      const rows=packet.records.filter(z=>z.lifecycle.some(v=>v.owner===member.profile&&v.decision===effect.decision));
      const direction=packet.verdicts.find(v=>v.binding?.decision===effect.decision&&v.binding.stage==='repeat');
      check(direction?.binding.record===effect.record&&direction.direction==='pass'&&rows.length===2);
      const active=s.effects.find(x=>x.event===ev.id);
      check(active&&active.source===ev.source&&active.recipient===ev.actor&&!s.rolls[0].success);
      const history=s.entries.map((entry,j)=>({rev:j+1,...entry}));
      const started=history.find(t=>t.command.verb==='confirm'&&t.result.success===false);
      check(started);
      const released=history.find(t=>t.command.verb==='confirm'&&t.result.ended===true);
      const status=active.active?'ongoing':released?(s.rolls.at(-1).success?'repeat':'early'):'elapsed';
      let revision=started.rev;
      if(released)revision=released.rev;
      if(status==='elapsed'){
        let seconds=0;
        const due=history.find(t=>{
          if(t.command.verb==='elapsed')seconds+=t.command.seconds;
          return seconds>=active.end;
        });
        check(due&&active.ended===active.end);
        revision=due.rev;
      }
      check(status!=='repeat'||s.rolls.length>1);
      const clause=rows.find(z=>z.lifecycle.some(x=>x.stage===(status==='early'?'expiry':'repeat')));
      check(clause);
      return projected(head,[clause.id,status==='repeat'?direction.id:null],status,revision);
    };
  }
  function clock(id){
    const row=packet.records.find(z=>z.id===id);
    check(row&&row.clocks.length===1&&row.clocks[0].fixed);
    const token=row.clocks[0],m=parent.times.find(x=>x.id===token.id);
    check(m&&wire(m.amount)===wire(token.fixed));
    const api=clocks.schedule([{id:m.id,region:m.region,repeats:1}]);
    function observe(text,head){
      const s=api.restore(text,head);
      check(s.started.length===1&&s.started[0]===m.id);
      const due=s.due[0];
      if(!due)check(s.pending.length===1);
      else check(due.entries.length===1&&due.entries[0].id===m.id&&due.clock===m.amount.clock);
      const first=due?s.entries.findIndex(x=>x.result===1)+1:null;
      check(!due||first>0);
      return projected(head,id,due?'reached':'before',first);
    }
    return Object.freeze({api,observe});
  }
  function writerClock(id,extension,comparison){
    const row=packet.records.find(z=>z.id===id);
    check(row&&row.clocks.length===1);
    const {id:token,region,unit}=parent.times.find(z=>z.id===row.clocks[0].id);
    const compare=writers.comparisons({base:sources,extension,comparison},
      {revision:packet.revision,rows:[{id:token,region,unit}]});
    return (origin,current)=>{
      // Only writer-sealed traces with a common prefix are comparable.
      // Calendar quantities have no position on an elapsed-second clock.
      const {results}=compare(origin,current);
      const [{unit:domain,position}]=results;
      check(['second','month'].includes(domain));
      if(position===null)return projected(current.head,null,'unpositioned',null);
      check(domain==='second'&&row.clocks[0].fixed?.clock===domain);
      const first=current.steps.findIndex((v,i)=>i>=origin.steps.length&&
        v.time-origin.time>=row.clocks[0].fixed.ticks);
      check((first===-1)===(position<0));
      return projected(current.head,[id,origin.head],['before','at','after'][position+1],first<0?null:first+1);
    };
  }
  return Object.freeze({regionalReader,actorReader,clock,writerClock});
}
module.exports=Object.freeze({review});
