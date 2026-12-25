// Offline comparison of completed reader journeys. Input is an independently
// reviewed direction list and a disposable app slot. No operation here grants
// a route, changes a slot or writes an observation back into a campaign.
'use strict';
const {createHash}=require('node:crypto');
const {Area:A,AreaPlay:P,AreaStore:V}=require('./game-runtime.cjs');
const {reconcile}=require('./production-world-audit.cjs');
const tag=x=>createHash('sha256').update(A.canonical(x)).digest('hex');
const check=v=>{if(!v)throw Error('Return comparison refused')};
const same=(a,b)=>check(A.canonical(a)===A.canonical(b));
const key=(route,origin)=>route+'/'+origin;
const traveler=['hero','ally'];

// Compare real costs and paused travel separately from untimed changes of
// room. A null duration means no clock transaction and implies no distance.
function elapsed(area,s,r,action){
  if(r.seconds===null)return {spent:0,arrival:true,trip:null,due:[]};
  const out=action.verb==='return'||s.trip?.returning===true;
  const done=s.trip?.done??0;
  const left=out?done:r.seconds-done;
  const changes=area.journey.events.filter(e=>e.at>s.elapsed&&e.at<=s.elapsed+left)
    .sort((a,b)=>a.at-b.at||(a.id<b.id?-1:1));
  const delta=(changes.find(e=>e.stop)?.at??s.elapsed+left)-s.elapsed;
  return {spent:delta,arrival:!out&&delta===left,
    trip:delta===left?null:{route:r.id,returning:out,left:left-delta,done:out?done-delta:done+delta},
    due:changes.filter(e=>e.at<=s.elapsed+delta)};
}

function review(input,reference){
  const area=A.read(A.canonical(input)),ref=A.freeze(A.copy(reference));
  A.keys(ref,'digest rows');
  check(ref.digest===area.digest&&Array.isArray(ref.rows)&&ref.rows.length===area.routes.length*2);
  const directions=new Map(),counts=[],basis=tag(ref);
  for(const row of ref.rows){
    A.keys(row,'id from to permitted needs seconds fare');
    const edge=area.routes.find(r=>r.id===row.id),leg=area.journey?.legs.find(l=>l.route===row.id);
    check(edge&&[edge.from,edge.to].includes(row.from)&&!directions.has(key(row.id,row.from)));
    const forward=row.from===edge.from;
    check(row.to===(forward?edge.to:edge.from)&&row.permitted===(forward||edge.back!==null));
    same(row.needs,[...(edge.needs||[])].sort());
    check(row.seconds===(leg?A.seconds(leg):null)&&row.fare===(leg?.fare??null));
    const id='r'+tag([basis,row]).slice(0,62);
    directions.set(key(row.id,row.from),{...row,obligation:id});
    counts.push({id,kind:row.permitted?'permit':'deny',review:'direction'});
  }

  function trace(slot){
    check(slot.area.digest===area.digest);
    V.inspect(slot,true);
    const p=slot.play,arrivals=[],denials=new Set();
    let s=P.create(area,{play:p.play,seed:p.seed,rng:p.rng,partyBuild:p.partyBuild});
    let paused=0,fares=0,retraced=0;
    function inspectReverse(){
      if(s.pending||s.trip||s.ending||s.writer!=='app')return;
      // A lock, missing prerequisite or consumed fare is no evidence of a
      // one-way rule. Observe the refusal only at an otherwise valid attempt.
      for(const r of directions.values()){
        if(r.permitted||r.from!==s.at[s.actor]||denials.has(r.obligation))continue;
        if(s.closures?.includes(r.id)||r.fare&&s.owners[r.fare]!==s.actor)continue;
        if(!s.sharedRoutes.includes(r.id)&&r.needs.some(f=>!s.known[s.actor].includes(f)))continue;
        check(!P.options(area,s).some(o=>o.verb==='go'&&o.id===r.id));
        const before=tag(s),cmd=P.request(area,s,{verb:'go',id:r.id});
        let denied=false;
        try{P.step(area,s,cmd)}catch(e){denied=e.message==='That action is no longer available.'}
        check(denied&&tag(s)===before);denials.add(r.obligation);
      }
    }
    inspectReverse();
    for(const event of p.history){
      const next=P.replay(area,s,event,slot.board);
      const cmd=event.action,action=cmd.verb==='confirm'?s.pending?.action:cmd;
      if(['go','resume','return'].includes(action?.verb)&&!next.pending){
        const who=s.actor,from=s.at[who],r=directions.get(key(action.id,from));
        check(r?.permitted&&next.actor===who&&s.grouped===next.grouped);
        const group=s.grouped?[who,who==='hero'?'ally':'hero']:[who];
        same(event.audience,group);
        const expected=elapsed(area,s,r,action);
        const owners={...s.owners},shared=[...s.sharedRoutes];
        if(r.fare&&action.verb==='go'){
          check(owners[r.fare]===who);owners[r.fare]=null;fares++;
        }
        if(area.journey){
          check(next.elapsed-s.elapsed===expected.spent);
          same(next.trip,expected.trip);
          same(next.scheduled,[...s.scheduled,...expected.due.map(({id,at,text})=>({id,at,text}))]);
          same(next.closures,[...new Set([...s.closures,...expected.due.flatMap(e=>e.shut||[])])]);
        }
        if(expected.arrival){
          if(s.grouped&&r.needs.length&&!shared.includes(r.id))shared.push(r.id);
          if(area.rooms){
            const target=area.rooms.find(room=>room.place===r.to);
            const [q,t]=target.exits.find(x=>x.route===r.id).from;
            const companion=who==='hero'?'ally':'hero';
            const occupied=!s.lostAlly&&s.at[companion]===r.to&&
              s.positions[companion].q===q&&s.positions[companion].r===t;
            const pos=next.positions[who];
            if(!occupied)same(pos,{q,r:t});
            if(occupied||s.grouped){
              const offset=occupied?pos:next.positions[companion];
              check(Math.max(Math.abs(offset.q-q),Math.abs(offset.r-t))===1);
              check(target.rows[offset.r][offset.q]==='.');
            }
          }
          arrivals.push({obligation:r.obligation,actor:who,party:group.length,turn:event.turn});
        }else if(expected.trip)paused++;
        else retraced++;
        same(next.owners,owners);same(next.sharedRoutes,shared);
        for(const field of ['known','memory','random','rolls','attempts','ending','cleared'])same(next[field],s[field]);
        for(const id of traveler){
          const moved=expected.arrival&&group.includes(id);
          check(next.at[id]===(moved?r.to:s.at[id]));
          if(!moved&&s.positions)same(next.positions[id],s.positions[id]);
          if(s.visits){
            const visit=s.visits[id];
            const known=visit.places.includes(r.to);
            same(next.visits[id],moved?{
              places:known?visit.places:[...visit.places,r.to],returning:known
            }:visit);
          }
        }
      }
      s=next;inspectReverse();
    }
    same(s,p);
    return {basis,arrivals,denials:[...denials],paused,fares,retraced};
  }

  // Reconcile once per direction even when a player revisits it, retries an
  // action, or supplies the same history again after a portable restore.
  function compare(slots){
    const observations=new Map(),traces=slots.map(trace);
    for(const t of traces){
      for(const x of t.arrivals)observations.set(x.obligation,true);
      for(const id of t.denials)observations.set(id,false);
    }
    const coverage=reconcile(basis,counts,Array.from(observations,([id,permitted])=>({id,basis,permitted})));
    return {basis,coverage,traces};
  }
  return Object.freeze({trace,compare});
}
module.exports={review};
