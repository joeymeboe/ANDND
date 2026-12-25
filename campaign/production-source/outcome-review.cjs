'use strict';
// Host-only projections from sealed review extracts. Lexical cues never issue
// encounters, reveal story text, choose a faction response or close a campaign.
const {check,fields,integer,plain,digest,fingerprint,journal,list}=require('../rules-expansion/record.cjs');
const {Area:A}=require('../game-runtime.cjs');
const {load:loadRegional}=require('./regions-v2.cjs');
const SEAL='b61c99d728e0d29657cfc4f93a63ddffbd2870c023d846f8221223b7a4395eaa';
const stamp=x=>digest(A.canonical(x));
const EXTENSION='0d7ed855afcb76f46ece43d2bbf38dfff61c6d882eef8f8390c1143ad5458770';
function prepare(raw,extension){
  check(typeof raw==='string'&&digest(raw)===SEAL);
  const authored=JSON.parse(raw);
  check(!authored.permissions.length&&authored.authority==='authoring-only');
  const measures=new Map(authored.times.map(t=>[t.id,t]));
  const additions=new Map();
  if(extension!==undefined){
    check(typeof extension==='string'&&extension.length<100000&&digest(extension)===EXTENSION);
    const extra=JSON.parse(extension);
    check(extra.parent===SEAL&&extra.authority==='duration-only'&&!extra.permissions.length);
    for(const [id,row] of Object.entries(extra.approved)){
      const original=measures.get(id);
      check(original&&!original.amount&&original.region===row.region);
      additions.set(id,row.measure);
    }
  }
  const linked=authored.markers.filter(m=>m.binding);
  const actors=['hero','ally'];
  function resolve(files){
    const regional=loadRegional(files);
    check(digest(files.regional)===authored.parents['regions-v2']);
    return (scope,text,head)=>{
      plain(scope);
      const host=regional.tour(scope);
      const restored=host.restore(text,head);
      check(!restored.closed&&!restored.pending&&restored.boundary&&restored.boundary===restored.current);
      const result=restored.results.at(-1);
      const visit=scope.visits.find(v=>v.id===restored.current);
      check(visit.variant===0&&result.source===visit.id&&result.terminal===false&&
        result.effectsApplied===false&&visit.participants.length===1&&typeof result.success==='boolean');
      const branches=linked.filter(m=>m.binding.decision===visit.decision);
      check(branches.length&&branches.every(m=>m.binding.record===result.record&&m.region===visit.region));
      const direct=branches.filter(m=>m.direction===(result.success?'pass':'fail'));
      check(direct.length<=1);
      // A missing opposite cue is unknown. A nearby earlier clause is never
      // borrowed. The returned handle is useful only inside this review.
      const target=visit.participants[0].actor;
      check(!result.classification||result.classification.target===target);
      return A.freeze({target,disposition:direct.length?'compare':'unresolved',
        reference:direct.length?stamp([SEAL,head,direct[0],target]):null,
        effects:[],terminal:false});
    };
  }

  // Compare finite elapsed amounts supplied explicitly by a fixture owner.
  // No implicit activation, wall time, round conversion or indefinite repeats.
  function schedule(items){
    plain(items);
    check(Array.isArray(items)&&items.length>0&&items.length<=128);
    const rows=structuredClone(items).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    const scope=new Map();
    for(const row of rows){
      const fresh=additions.get(row?.id);
      fields(row,fresh?.number?['id','region','repeats','faces']:['id','region','repeats']);
      const measure=measures.get(row.id);
      check(measure&&measure.region===row.region&&!scope.has(row.id));
      let a=measure.amount;
      if(fresh){
        let count=fresh.constant;
        if(fresh.number){
          list(row.faces,fresh.number,fresh.number);
          count=0;
          for(const face of row.faces){
            check(integer(face,1,fresh.sides));
            count+=face;
          }
        }
        const ticks=count*fresh.scale;
        check(integer(ticks,1,1e10));
        a={operator:fresh.operator,clock:fresh.clock,ticks};
      }
      check(a);
      check(integer(row.repeats,1,a.operator==='every'?4:1));
      scope.set(row.id,{...a,count:row.repeats});
    }
    const core=['verb','revision','request'];
    const basis=rows.some(r=>additions.has(r.id))?['amounts',SEAL,EXTENSION,rows]:['amounts',SEAL,rows];
    return journal(basis,()=>({second:0,round:0,started:[],pending:[],due:[]}), (s,cmd)=>{
      if(cmd.verb==='advance'){
        fields(cmd,[...core,'clock','ticks']);
        check(['second','round'].includes(cmd.clock)&&integer(cmd.ticks,1,1e10));
        const stop=s[cmd.clock]+cmd.ticks;
        check(Number.isSafeInteger(stop));
        const reached=[];
        for(const t of s.pending){
          const m=scope.get(t.id);
          if(m.clock!==cmd.clock)continue;
          while(t.next<=stop&&t.index<=m.count){
            reached.push({id:t.id,at:t.next,index:t.index,clock:m.clock});
            t.index++;
            t.next+=m.ticks;
          }
        }
        s.pending=s.pending.filter(x=>x.index<=scope.get(x.id).count);
        s[cmd.clock]=stop;
        reached.sort((a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0));
        // Simultaneous entries are an unordered review set, never a policy.
        for(const row of reached){
          const last=s.due.at(-1);
          if(!last||last.at!==row.at||last.clock!==row.clock)
            s.due.push({clock:row.clock,at:row.at,entries:[]});
          s.due.at(-1).entries.push({id:row.id,index:row.index});
        }
        return reached.length;
      }
      fields(cmd,[...core,'id']);
      const m=scope.get(cmd.id);
      check(m);
      if(cmd.verb==='begin'){
        check(!s.started.includes(cmd.id));
        s.started.push(cmd.id);
        s.pending.push({id:cmd.id,next:s[m.clock]+m.ticks,index:1});
      }else{
        check(cmd.verb==='cancel'&&s.pending.some(x=>x.id===cmd.id));
        s.pending=s.pending.filter(x=>x.id!==cmd.id);
      }
      return null;
    });
  }

  // The trusted preparer supplies the already verified intro service. Read a
  // complete, independently pinned checkpoint. No submitted derived time,
  // delivery, destruction or audience is accepted as a command.
  function local(host,text,head){
    check(typeof text==='string'&&digest(text)===head);
    const final=host.restore({text,head});
    let current=host.begin();
    const elapsed={hero:0,ally:0},deliveries=[],changes=[],costs=[],seen=new Set();
    const spec=authored.local;
    for(const cmd of final.entries){
      const next=host.send(current,cmd);
      check(next.entries.length===current.entries.length+1&&!seen.has(cmd.id));
      seen.add(cmd.id);
      const paid=cmd.action.type==='resolve'&&current.pending?.procedure===spec.action;
      if(paid){
        check(next.rolls.length===current.rolls.length+1&&next.rolls.at(-1).action===spec.action);
        elapsed[cmd.actor]+=spec.ticks;
        costs.push({actor:cmd.actor,id:cmd.id,ticks:spec.ticks,turn:next.entries.length});
      }
      check(stamp(elapsed)===stamp(next.elapsed));
      for(const signal of next.signals.slice(current.signals.length)){
        const present=actors.filter(k=>next.reader.at[k]===signal.place);
        check(signal.id===cmd.id&&stamp(present)===stamp(signal.audience));
        deliveries.push({turn:next.entries.length,audience:present});
      }
      check(next.objects.length===current.objects.length);
      for(let i=0;i<next.objects.length;i++){
        const before=current.objects[i],after=next.objects[i];
        check(before.unit===after.unit);
        if(before.change!==after.change){
          check(!before.change&&after.change&&actors.includes(after.owner)&&before.owner===after.owner&&
            current.reader.at[after.owner]!==next.reader.at[after.owner]);
          check(!changes.some(change=>change.unit===after.unit));
          changes.push({turn:next.entries.length,unit:after.unit,actor:after.owner});
        }
      }
      current=next;
    }
    check(stamp(final)===stamp(current));
    const receipt=fingerprint([SEAL,head,costs,deliveries,changes]);
    function view(who){
      check(actors.includes(who));
      return A.freeze({minutes:elapsed[who],heard:deliveries.filter(d=>d.audience.includes(who)).length,
        movedEffects:changes.filter(d=>d.actor===who).length});
    }
    return Object.freeze({view,receipt,actions:costs.length,notifications:deliveries.length,changes:changes.length});
  }
  // A reader-only digest cannot distinguish a paid procedure from a cancel.
  // Require both host heads, and bind the returned ordinary host command to
  // the full history. The rehearsal owner must retain both heads independently.
  function joint(host,ledger,checkpoint,slot,head){
    fields(checkpoint,['text','head']);
    fields(slot,['area','play','board','draft']);
    check(slot.draft===''&&stamp(slot)===head);
    const state=host.restore(checkpoint),hostHead=checkpoint.head;
    check(stamp(slot.play)===stamp(state.reader)&&stamp(slot.board)===stamp(state.board));
    const time=local(host,checkpoint.text,checkpoint.head),stop=ledger.open(slot,head);
    const receipt=stamp([SEAL,head,checkpoint.head,time.receipt,stop.receipt]);
    const blocked=!!state.pending||state.onBoard;
    const phase=state.pending?'procedure':state.onBoard?'board':stop.phase;
    const view=who=>A.freeze({...time.view(who),...stop.view(who),...(blocked?{choices:[]}:{})});
    function command(request,current){
      plain(request);plain(current);
      fields(current,['reader','host']);
      check(!blocked&&current.reader===head&&current.host===hostHead&&request.receipt===receipt);
      const action=stop.command({...request,receipt:stop.receipt},head);
      return host.issue(state,{type:'reader',command:action.action});
    }
    return Object.freeze({receipt,phase,view,command});
  }
  return Object.freeze({resolve,schedule,local,joint});
}
module.exports=Object.freeze({prepare});
