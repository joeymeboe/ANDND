'use strict';
// The regional clock and actor rehearsal have independent owners. Their
// verified receipts may share a recovery boundary, never an implied trigger,
// budget, permission to report, or authority to act for another member.
const {Area:A}=require('../game-runtime.cjs');
const {check,digest,fields,wire}=require('../rules-expansion/record.cjs');
const {review}=require('./outcome-chain.cjs');
const {load}=require('./actor-cast.cjs');
const {area,monitor}=require('./outcome-clock-writers.cjs');
const hash=v=>A.hash(A.canonical(v));
const same=(a,b)=>A.canonical(a)===A.canonical(b);
const prefix=(a,b)=>a.length<=b.length&&same(a,b.slice(0,a.length));

function cluster(files,initial){
  const host=load({cast:files.actors,outcomes:files.program,rules:files.rules});
  const program=JSON.parse(files.program),actors=JSON.parse(files.actors);
  const context=structuredClone(initial);
  fields(context,['region','origin','scope','config','receipt']);
  const {region,scope,config,receipt,origin}=context;
  fields(origin,['slot','head']);fields(receipt,['text','head']);
  check(config.play===scope.id&&origin.slot.play.play===scope.id);
  const writer=review(files.program,files.actors).open(config);
  const record=writer.restore(receipt.text,receipt.head);
  const root=area(origin.slot,region,origin.head);
  const observe=monitor(files,config,receipt,root);
  const desk=host.create(scope);
  const controls=Object.entries(program.records).filter(([,v])=>v.kind==='faction');
  check(controls.length===1);
  const [[group,body]]=controls;
  // These four terms carry no response table. Re-review if a policy is
  // added. The hidden situation and collective knowledge stay offstage.
  fields(body.terms,['name','goal','knowledge','actual']);
  const link=new Map(program.memberships.map(m=>[m.subject,m]));
  check(link.size===program.memberships.length&&[...link.values()].every(m=>m.membership===group));
  const seats=actors.encounters.filter(e=>e.participants.some(id=>link.has(id)));
  check(seats.length===1);
  const [meeting]=seats;
  check(meeting.participants.length===link.size&&meeting.participants.every(id=>link.has(id)));
  const roster=new Map(actors.actors.map(v=>[v.id,v]));
  const services=new Set();
  for(const person of actors.actors){
    const role=writer.person(record,person.id);
    check((link.get(person.id)?.membership??null)===role.member);
    if(person.links.advancesAimsOf===group){
      check(!link.has(person.id));
      services.add(person.id);
    }
    if(link.has(person.id)){
      const source=program.records[person.id];
      check(source.source===person.source&&!person.absent&&source.terms.condition===person.traits.condition);
      check(source.assignments.some(a=>a.place===meeting.at)&&person.at===meeting.at);
      check(program.records[link.get(person.id).id].refs.includes(person.id));
    }
  }
  // A membership lookup does not admit relation references, a service link,
  // or personal awareness as substitute witnesses for the actual cohort.
  check(scope.signals.length===1);
  const [signal]=scope.signals;
  check(signal.verb==='encounter'&&signal.source===meeting.id&&signal.trigger===meeting.trigger);
  const basis=hash(['clock-cluster.1',region,origin.head,scope,receipt.head,config,body.source,
    body.terms.goal,meeting.source,program.memberships]);
  const retained=new WeakMap();
  function recover(slotHead,castHead){
    fields(slotHead,['slot','head']);fields(castHead,['text','head']);
    const {slot,head}=slotHead;
    check(slot.play.play===scope.id);
    const trajectory=area(slot,region,head);
    const timer=observe(trajectory);
    const state=desk.restore(castHead.text,castHead.head);
    const current=scope.visits.find(v=>v.id===state.current);
    const cohort=state.roles.find(v=>v.encounter===meeting.id);
    check(!!cohort===state.committed.includes(signal.id));
    if(cohort)check(same(cohort.cohort,meeting.participants)&&cohort.place===meeting.at);
    const witnesses=new Set(),present=new Set();
    for(const person of state.members){
      const sees=person.observations.filter(v=>v.signal===signal.id);
      check(sees.length===Number(!!cohort&&link.has(person.id)));
      if(sees.length){
        check(sees[0].actor===signal.actor&&sees[0].visit===signal.visit);
        witnesses.add(person.id);
      }
      if(link.has(person.id)&&!person.retired&&current?.place===meeting.at&&person.location===meeting.at)
        present.add(person.id);
    }
    const observations=state.members.reduce((n,m)=>n+m.observations.length,0);
    check(observations===witnesses.size);
    const resources=hash([slot.play.owners,slot.play.rolls,slot.board?.actors??null]);
    const summary=A.freeze({seconds:trajectory.time,paused:!!slot.play.trip,choice:!!state.pending,
      notices:trajectory.steps.reduce((n,v)=>n+v.events.length,0),resources,observations,
      members:link.size,present:present.size,serviceOnly:services.size,interval:timer.active,
      elapsed:timer.elapsed,claims:timer.claims,permissions:[]});
    const packet={basis,slotHead,castHead};
    const text=wire(packet);
    check(text.length<=4*1024*1024);
    const checkpoint=Object.freeze({text,head:digest(text)});
    const eligible=id=>{
      check(roster.has(id));
      // The only positive capability is evidence that this exact person
      // attended this one scene. There is no collective authority receipt.
      return A.freeze({member:link.has(id),direct:witnesses.has(id),here:present.has(id),
        response:null,report:null,resources:null,permissions:[]});
    };
    const view=id=>{
      const v=desk.view(state,id);
      check(v.responses.length===0);
      return A.freeze({pending:v.pending!==null});
    };
    const out=Object.freeze({summary,checkpoint,eligible,view});
    retained.set(out,{slot,state});
    return out;
  }
  function restore(text,expected){
    check(typeof text==='string'&&text.length<=4*1024*1024&&digest(text)===expected);
    const packet=JSON.parse(text);
    fields(packet,['basis','slotHead','castHead']);
    check(packet.basis===basis&&wire(packet)===text);
    const receipt=recover(packet.slotHead,packet.castHead);
    check(receipt.checkpoint.head===expected);
    return receipt;
  }
  function start(){return recover(origin,desk.checkpoint(desk.start()))}
  function next(prior,slotHead,actorHead){
    const last=retained.get(prior);
    check(last);
    const after=recover(structuredClone(slotHead),structuredClone(actorHead));
    const now=retained.get(after);
    check(prefix(last.slot.play.history,now.slot.play.history)&&
          prefix(last.slot.board?.history??[],now.slot.board?.history??[])&&
          prefix(last.state.entries,now.state.entries));
    // Each decision and each interruption gets its own boundary. A held
    // observation cannot be overtaken by even one additional clock grant.
    const reader=now.slot.play.revision-last.slot.play.revision;
    const actor=now.state.revision-last.state.revision;
    check(reader+actor===1&&(!last.state.pending||!reader));
    if(actor)check(same(last.slot,now.slot));
    return after;
  }
  // Storage belongs to the rehearsal owner. Publication and head advance
  // happen through one compare-and-swap. Retry recovers the same record.
  function publish(storage,prior,slotHead,actorHead){
    const result=next(prior,slotHead,actorHead);
    const held=storage.head();
    if(held!==result.checkpoint.head){
      check(held===prior.checkpoint.head);
      check(storage.replace(held,result.checkpoint)===true);
    }
    const latest=storage.head();
    check(latest===result.checkpoint.head);
    return restore(storage.read(),latest);
  }
  return Object.freeze({start,restore,next,publish});
}

module.exports={cluster};
