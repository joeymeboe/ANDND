'use strict';
// Private, disposable source rehearsals. A signal is a whole, host-qualified
// proposition. Neither a citation nor a tap alone can satisfy one. No travel,
// encounter completion, public dialogue or production writes are provided.
const {check,fields,plain,list,key,digest,journal,wire,fingerprint}=require('../rules-expansion/record.cjs');
const {review}=require('./outcome-chain.cjs');
const {rules}=require('./decisions.cjs');
const R=require('../../game/dm-rules.js');
const pins=Object.freeze({
  cast:'c4e7cb427f9c5db8f6d27919f7bcf5057672f85a9373a77f1dac75e9f4838487',
  rules:'71ba1e762d55ecd40a25ec654d1908490b188058d059d48e05e04de9a88282ce',
  outcomes:'da32bcdc43c4e85b7aa7c9a9184b7135a66c02ecec271cdf55e13cfe74b5648c'
});
const index=rows=>new Map(rows.map(row=>[row.id,row]));
function load(files){
  fields(files,Object.keys(pins));
  for(const k of Object.keys(pins)){
    check(typeof files[k]==='string'&&files[k].length<4e6&&digest(files[k])===pins[k]);
  }
  const source=JSON.parse(files.cast),events=JSON.parse(files.outcomes);
  check(source.authority==='isolated-rehearsal'&&!source.permissions.length&&
    source.revision===events.revision&&!events.permissions.length);
  const db=rules(files.rules,pins.rules),outcome=review(files.outcomes,files.cast);
  const {chain:{begin,attempt,release},watch,wake}=source;
  const people=index(source.actors),places=index(source.places),encounters=index(source.encounters);
  for(const x of [...source.actors,...source.places,...source.encounters,begin,attempt,release,watch]){
    check(events.records[x.id]?.source===x.source);
  }
  check(wire(release.matches)===wire(events.matches.matches)&&attempt.dismiss.dc===events.attempt.dismiss.dc);
  function lookup(citation){
    plain(citation);
    fields(citation,['site','unit','token','source']);
    const row=source.actors.find(p=>p.references.some(x=>Object.keys(x).every(k=>citation[k]===x[k])));
    check(row);
    return {identity:row.id,placement:null};
  }
  // Only the trusted editor may query the offstage role contract. The
  // event owner authenticates observations. A faction's actual state, an
  // unknown fact or a represented person's knowledge is never imported.
  function role(context){
    plain(context);
    fields(context,['role','identity','play','program','checkpoint']);
    check(context.role==='editor'&&context.play===context.program.play);
    fields(context.checkpoint,['state','head']);
    const x=people.get(context.identity);
    check(x&&!x.absent);
    const writer=outcome.open(context.program);
    const s=writer.restore(wire(context.checkpoint.state),context.checkpoint.head);
    const person=writer.person(s,x.id);
    const traits={};
    for(const k of ['goal','perception','communication','condition','awareness','belief','believes',
      'fear','stance','conduct','response','influence','initial','limit']){
      if(x.traits[k])traits[k]=x.traits[k];
    }
    const service=x.links.advancesAimsOf??null;
    if(service)check(events.records[service]?.kind==='faction');
    return {identity:x.id,traits,attendance:null,member:person.member,serves:service,
      awareness:[...person.awareness],permissions:[]};
  }
  function create(raw){
    plain(raw);
    fields(raw,['id','party','visits','signals']);
    const scope=structuredClone(raw);
    list(scope.party,1,8);list(scope.visits,1,64);list(scope.signals,0,128);
    const party=index(scope.party),visits=index(scope.visits),signals=index(scope.signals);
    check(key(scope.id)&&scope.party.length===party.size&&visits.size===scope.visits.length&&signals.size===scope.signals.length);
    for(const sheet of scope.party){
      check(key(sheet.id)&&!people.has(sheet.id));
      R.preview(sheet,{kind:'ability',ability:'wis',dc:10});
    }
    for(const v of scope.visits){
      fields(v,['id','place','present']);
      list(v.present,1,party.size);
      check(key(v.id)&&places.has(v.place)&&new Set(v.present).size===v.present.length&&v.present.every(p=>party.has(p)));
    }
    const checks=new Map();
    const keys=['id','visit','actor','verb','source'];
    // Scope belongs exclusively to the offline coordinator. Validate each
    // specific subject, term, place and source before accepting commands.
    for(const q of scope.signals){
      const v=visits.get(q.visit);
      check(v&&key(q.id)&&v.present.includes(q.actor));
      const at=v.place;
      if(q.verb==='encounter'){
        fields(q,[...keys,'trigger']);
        const event=encounters.get(q.source);
        check(event&&event.at===at&&event.trigger===q.trigger);
      }else if(q.verb==='contact'){
        fields(q,[...keys,'speaker']);
        check(source.speakers.some(x=>x.at===at&&x.actor===q.speaker&&x.source===q.source));
      }else if(q.verb==='manifest'){
        fields(q,[...keys,'trigger','binding']);
        check(begin.id===q.source&&at===begin.at&&begin.anyOf.includes(q.trigger)&&begin.binding===q.binding);
      }else if(q.verb==='attempt'){
        fields(q,[...keys,'subject','trigger','control']);
        check(at===attempt.at&&attempt.id===q.source&&attempt.attemptBy.includes(q.subject));
        check(attempt.trigger===q.trigger&&attempt.control===q.control);
      }else if(q.verb==='dismiss'){
        fields(q,[...keys,'subject','action','scene','facts']);
        const spec=attempt.dismiss;
        check(attempt.id===q.source&&attempt.attemptBy.includes(q.subject)&&at===attempt.at&&spec.action===q.action);
        const trial=db.prepare({play:scope.id,event:q.id,decision:spec.decision,variant:0,proof:q.scene,
          members:[{sheet:party.get(q.actor),facts:q.facts}]});
        checks.set(q.id,trial);
      }else if(q.verb==='match'){
        fields(q,[...keys,'subject','carry','effect','custodian']);
        check(q.custodian===q.actor&&q.source===release.id&&events.matches.effect===q.effect&&release.matches.some(m=>
          m.subject===q.subject&&q.carry===m.carry&&m.destination===at));
      }else if(q.verb==='watch'){
        fields(q,[...keys,'guard','action']);
        check(q.source===watch.id&&q.guard===watch.guard&&watch.triggers.some(t=>t.at===at&&t.action===q.action));
      }else{
        fields(q,[...keys,'limit','recognition','trigger'],['link']);
        check(q.verb==='wake'&&q.source===wake.actor&&wake.at===at&&q.limit===wake.limit);
        check(q.recognition===wake.recognition&&wake.alternatives.includes(q.trigger));
        // The cast hashes the literal expression. The event owner's
        // independent interpreter resolves references in that same order.
        const row=events.records[wake.actor];
        const expected=row.terms.awakens[wake.alternatives.indexOf(q.trigger)];
        if(expected===q.trigger)check(!Object.hasOwn(q,'link'));
        else{
          check(row.refs.includes(expected)&&events.quest.choices.includes(expected));
          check(events.records[expected].terms.subject===wake.actor&&events.decision.at===at);
          fields(q.link,['scope','state','head']);
          check(q.link.scope.play===scope.id);
          const controller=outcome.open(q.link.scope);
          const receipt=controller.restore(wire(q.link.state),q.link.head);
          check(!receipt.pending&&receipt.progress===3&&receipt.choice===expected&&receipt.owner===q.actor);
          const event=q.link.scope.permits.find(v=>v.id===receipt.used.at(-1));
          check(event?.event===expected&&event.actor===q.actor&&event.at===at);
        }
      }
    }
    const initial=()=>({index:0,current:null,pending:null,committed:[],roles:[],readers:[],attempts:[],
      members:source.actors.map(x=>({id:x.id,location:null,awakened:false,recognized:false,
        retired:false,observations:[],alerts:[]})),completed:null});
    const core=['request','revision','verb','visit'];
    const member=(s,id)=>s.members.find(m=>m.id===id);
    function settle(s,q,faces){
      const at=visits.get(q.visit).place;
      const active=id=>{
        const m=member(s,id);
        check(m&&!m.retired&&m.location===at);
        return m;
      };
      const observe=m=>m.observations.push({signal:q.id,actor:q.actor,visit:q.visit});
      if(q.verb!=='dismiss')check(faces===undefined);
      if(q.verb==='encounter'){
        check(!s.roles.some(r=>r.encounter===q.source));
        const e=encounters.get(q.source);
        const cohort=e.participants.length?[...e.participants]:
          Array.from({length:e.count},(_,i)=>'role-'+digest(wire([scope.id,e.id,i])));
        check(cohort.length===e.count&&new Set(cohort).size===cohort.length);
        for(const id of e.participants)observe(active(id));
        s.roles.push({encounter:e.id,cohort,place:e.at,resolution:null,combat:false});
      }else if(q.verb==='contact'){
        const x=source.speakers.find(v=>v.actor===q.speaker);
        const actor=active(x.actor);
        check(x.other!==actor.id&&!s.readers.some(v=>v.owner===q.actor&&v.speaker===x.actor));
        // Only the pinned reader message can leave the speaker boundary.
        // Beliefs, represented person, creator and private facts never do.
        s.readers.push({owner:q.actor,speaker:x.actor,response:x.message});
        observe(actor);
      }else if(q.verb==='manifest'){
        check(!s.committed.some(n=>signals.get(n).verb==='manifest')&&!begin.subjects.some(id=>member(s,id).retired));
        const remaining=begin.subjects.map(id=>member(s,id)).filter(m=>!m.retired);
        check(remaining.length>0);
        for(const m of remaining){m.location=at;observe(m);}
      }else if(q.verb==='attempt'){
        const m=active(q.subject);
        check(!s.attempts.some(x=>x.subject===q.subject||x.actor===q.actor));
        s.attempts.push({subject:q.subject,actor:q.actor,source:q.id,status:'pending-rule'});
        observe(m);
      }else if(q.verb==='dismiss'){
        const m=active(q.subject);
        const prev=s.attempts.find(x=>x.subject===q.subject&&x.actor===q.actor);
        check(prev?.status==='pending-rule');
        if(faces===undefined)return;
        const trial=checks.get(q.id);
        const offer=trial.send(trial.start(),{verb:'prepare',request:'offer',revision:0,event:q.id});
        const result=trial.send(offer,{verb:'commit',request:'roll',revision:1,event:q.id,faces:[faces]}).outcome;
        check(!result.effectsApplied);
        prev.status=result.success?'dismissed':'unsuccessful';
        prev.receipt={decision:attempt.dismiss.record,total:result.totals[0],success:result.success};
        observe(m);
        return {success:result.success,total:result.totals[0],applied:false};
      }else if(q.verb==='match'){
        const m=member(s,q.subject);
        check(m&&!m.retired);
        m.retired=true;m.location=null;
        for(const a of s.attempts)if(a.subject===q.subject&&a.status==='pending-rule')a.status='expired';
        if(release.matches.every(t=>member(s,t.subject).retired))s.completed=events.matches.whenBoth;
      }else if(q.verb==='watch'){
        const m=member(s,watch.actor);
        check(!m.retired&&!m.alerts.some(a=>a.at===at));
        // Each site can alert this same identity once. The trigger
        // site cannot be used as an inferred physical destination.
        m.alerts.push({visit:q.visit,at,source:q.source,result:watch.result});
        observe(m);
      }else{
        const m=active(wake.actor);
        check(!m.awakened);
        m.awakened=true;m.recognized=true;
        observe(m);
      }
      return null;
    }
    const api=journal(['actor-cast-v1',pins,R.version,scope],initial,(s,c)=>{
      if(c.verb==='arrive'){
        fields(c,core);
        const v=scope.visits[s.index];
        check(v&&v.id===c.visit&&!s.pending);
        s.index++;s.current=v.id;
        for(const m of s.members){
          const actor=people.get(m.id);
          const enabled=!actor.links.manifestation||s.committed.some(id=>signals.get(id).verb==='manifest');
          m.location=enabled&&!m.retired&&!actor.absent&&actor.at===v.place?v.place:null;
        }
        return null;
      }
      check(s.current===c.visit&&s.current!==null);
      if(c.verb==='offer'){
        fields(c,[...core,'signal','actor']);
        const q=signals.get(c.signal);
        check(!s.pending&&q&&q.visit===s.current&&q.actor===c.actor&&!s.committed.includes(q.id)&&s.revision<511);
        settle(structuredClone(s),q);
        s.pending={proposal:c.request,actor:c.actor,signal:q.id};
        return null;
      }
      const pending=s.pending;
      check(pending&&pending.proposal===c.proposal&&pending.actor===c.actor);
      const q=signals.get(pending.signal);
      const allowed=[...core,'proposal','actor'];
      if(c.verb==='commit'&&q.verb==='dismiss')allowed.push('faces');
      fields(c,allowed);
      s.pending=null;
      if(c.verb==='cancel')return null;
      check(c.verb==='commit'&&(q.verb!=='dismiss'||Array.isArray(c.faces)));
      const result=settle(s,q,c.faces);
      s.committed.push(q.id);
      return result;
    });
    const copy=state=>JSON.parse(api.checkpoint(state).text);
    function view(state,id){
      const s=copy(state);
      check(visits.get(s.current)?.present.includes(id));
      return {responses:s.readers.filter(r=>r.owner===id).map(r=>r.response),
        pending:s.pending?.actor===id?s.pending.proposal:null};
    }
    function perspective(state,id){
      const s=copy(state);
      const m=member(s,id),x=people.get(id);
      check(m&&m.location&&!m.retired);
      const traits={};
      for(const label of ['goal','belief','believes','fear','stance','response','conduct','influence','recognition']){
        if(x.traits[label]&&(label!=='recognition'||m.recognized))traits[label]=x.traits[label];
      }
      // Unknown and actual facts are never put in an actor's belief set.
      return {traits,observations:m.observations};
    }
    function send(s,c,stamp){
      plain(stamp);plain(c);plain(s);
      fields(stamp,['play','visit','revision','signal']);
      check(stamp.play===scope.id&&stamp.visit===c.visit&&stamp.revision===c.revision);
      const first=s.entries?.find(e=>e.command.request===c.proposal);
      const q=c.verb==='offer'?signals.get(c.signal):c.verb==='commit'?signals.get(first?.command.signal):null;
      if(c.verb==='offer'||c.verb==='commit')check(q&&wire(q)===wire(stamp.signal));
      else check(stamp.signal===null);
      return api.send(s,c);
    }
    // Rebuild shared event receipts through the event owner's actual writer.
    // The two authoring seats are explicit. Additional observers stay out.
    function crosscheck(state,seats){
      const s=copy(state);
      plain(seats);fields(seats,['hero','ally']);
      check(seats.hero!==seats.ally&&party.has(seats.hero)&&party.has(seats.ally));
      const permits=[];
      for(const id of s.committed){
        const q=signals.get(id),at=visits.get(q.visit).place;
        let claims,data;
        switch(q.verb){
          case 'manifest':
            claims=[q.trigger,q.binding];data={clause:q.trigger};break;
          case 'attempt':
            claims=[q.trigger];data={subject:q.subject};break;
          case 'watch':
            claims=[q.guard,q.action];data={cue:q.action};break;
          case 'match':{
            const pair=release.matches.find(m=>m.subject===q.subject);
            claims=[fingerprint(pair)];data={subject:q.subject,carry:q.carry};
            break;
          }
          default:continue;
        }
        const actor=Object.keys(seats).find(k=>seats[k]===q.actor);
        check(actor);
        if(q.verb==='match')data.custodian=actor;
        permits.push({id,actor,audience:[actor],event:q.source,source:events.records[q.source].source,
          at,testimony:claims.map(claim=>({claim,value:true})),data});
      }
      check(permits.length>0);
      const log=outcome.open({play:scope.id,permits});
      let t=log.start();
      for(const q of permits){
        for(const verb of ['propose','confirm']){
          t=log.send(t,{verb,permit:q.id,revision:t.revision,request:'decision'+t.revision});
        }
      }
      const cp=log.checkpoint(t);
      const confirmed=log.restore(cp.text,cp.head);
      for(const k of Object.keys(seats))check(log.witness(confirmed,k).length===permits.filter(q=>q.actor===k).length);
      check(confirmed.released.length===s.members.filter(m=>m.retired).length&&
        confirmed.released.every(id=>member(s,id).retired));
      check(confirmed.attempted.length===s.attempts.length&&confirmed.attempted.every(id=>s.attempts.some(q=>q.subject===id)));
      check(confirmed.began===s.committed.some(id=>signals.get(id).verb==='manifest'));
      const alerts=member(s,watch.actor).alerts;
      check(wire(confirmed.noticed)===wire(alerts.map(x=>x.at)));
      check(wire(log.person(confirmed,watch.actor).awareness)===wire(alerts.map(x=>x.result)));
      const summary=log.summary(confirmed);
      check(summary.reviewed===permits.length&&summary.permissions.length===0);
      return Object.freeze({count:summary.reviewed,commitment:summary.history});
    }
    return Object.freeze({...api,send,view,perspective,crosscheck});
  }
  return Object.freeze({create,lookup,role});
}
module.exports=Object.freeze({load});
