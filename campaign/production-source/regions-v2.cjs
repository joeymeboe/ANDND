'use strict';
// Private authoring harness. Only the offline coordinator may choose scenes,
// sheets, witnesses or evidence. Journals and projections stay disposable.
const {check,key,list,fields,plain,integer,digest,fingerprint,wire,journal}=require('../rules-expansion/record.cjs');
const R=require('../../game/dm-rules.js');
const {rules}=require('./decisions.cjs');
const PINS=Object.freeze({
  cast:'c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357',
  regional:'afe8897e0e215614dea39bdc06fa161575d50ff5f51c5a9c0d9c9d564b635a4b',
  rules:'71ba1e762d55ecd40a25ec654d1908490b188058d059d48e05e04de9a88282ce'
});
const base=['verb','revision','request'];
function unique(values,min,max){
  list(values,min,max);
  check(new Set(values).size===values.length);
}
function ids(values,min,max,roster){
  unique(values,min,max);
  check(values.every(k=>key(k)&&roster.has(k)));
}
const snapshot=(api,s)=>JSON.parse(api.checkpoint(s).text);
const index=arr=>new Map(arr.map(r=>[r.id,r]));

function load(files){
  fields(files,['regional','cast','rules']);
  for(const [name,pin] of Object.entries(PINS)){
    const raw=files[name];
    check(typeof raw==='string'&&raw.length<4000000&&digest(raw)===pin);
  }
  const book=JSON.parse(files.regional),cast=JSON.parse(files.cast);
  check(book.cast===PINS.cast&&book.basis===cast.basis&&book.authority==='rehearsal-only'
        &&cast.authority==='rehearsal-only');
  const regions=index(book.groups),cases=index(book.tests),timers=index(book.timers);
  const profiles=index(cast.profiles),mentions=index(cast.mentions);
  const db=rules(files.rules,PINS.rules);
  function compile(scope,sheets,v){
    fields(v,['id','region','decision','present','witnesses','participants','scene','trigger','place','variant','reports']);
    const q=cases.get(v.decision),opts=q?.options;
    check(key(v.id)&&q&&q.scope!=='group-member'&&v.region===q.region);
    check(regions.get(v.region).decisions.includes(v.decision));
    check((opts.trigger??null)===v.trigger&&(opts.place??null)===v.place&&integer(v.variant,0,q.checks.length-1));
    ids(v.present,1,8,sheets);
    ids(v.witnesses,1,8,new Set(v.present));
    list(v.participants,1,opts.kind==='group'?8:1);
    const members=v.participants.map(p=>{
      fields(p,['actor','facts']);
      check(v.witnesses.includes(p.actor));
      return {sheet:sheets.get(p.actor),facts:p.facts};
    });
    unique(members.map(m=>m.sheet.id),1,8);
    if(q.scope==='flag'){
      // Keep reviewed multi-member aggregation, child records, alternate
      // skill choices and threshold margins in their original adjudicator.
      const trial=db.prepare({play:scope.id,event:v.id,decision:q.id,members,variant:v.variant,proof:v.scene});
      const pending=trial.send(trial.start(),{verb:'prepare',revision:0,request:'offer',event:v.id});
      return {plans:trial.plans(),resolve(faces){
        const cmd={verb:'commit',request:'resolve',revision:1,event:v.id,faces};
        return trial.send(pending,cmd).outcome;
      }};
    }
    const {sheet,facts}=members[0],spec={...q.checks[0]};
    const mod=opts.modifier;
    for(const subject of ['actor','scene']){
      const proof=subject==='actor'?facts:v.scene, terms=q.requires.filter(p=>p.subject===subject);
      const names=terms.map(t=>t.key);
      if(mod?.subject===subject)names.push(mod.key);
      fields(proof,names);
      for(const t of terms)check(proof[t.key]===t.is);
    }
    if(q.trained)spec.tool='trained-tools';
    if(mod){
      check(mod.subject==='actor'&&mod.mode==='disadvantage'&&typeof facts[mod.key]==='boolean');
      spec.disadvantage=Number(facts[mod.key]===mod.is);
    }
    const plan=R.preview(sheet,spec);
    return {plans:[plan],resolve(faces){
      list(faces,1,1);
      list(faces[0],plan.dice,plan.dice);
      const {success,total}=R.resolve(sheet,spec,faces[0]);
      return {success,totals:[total],severe:false,flags:[],effectsApplied:false};
    }};
  }
  // Selecting a rehearsal frame never traverses a reference. Visits are
  // independently attested, with the same actor sheets throughout a tour.
  function tour(input){
    plain(input);
    fields(input,['id','party','visits']);
    const scope=structuredClone(input);
    check(key(scope.id));
    list(scope.party,1,8);
    list(scope.visits,1,64);
    const sheets=index(scope.party),frames=new Map(),used=new Set();
    check(sheets.size===scope.party.length);
    for(const a of scope.party){
      check(key(a.id));
      R.preview(a,{kind:'ability',ability:'wis',dc:10});
    }
    for(const visit of scope.visits){
      check(!used.has(visit.decision)&&!frames.has(visit.id));
      const trial=compile(scope,sheets,visit);
      const rule=cases.get(visit.decision);
      const actor=visit.participants[0].actor;
      list(visit.reports,0,8);
      const granted=new Set();
      for(const permit of visit.reports){
        fields(permit,['source','from','to']);
        const source=frames.get(permit.source);
        const token=wire([permit.source,permit.to]);
        check(!granted.has(token)&&source?.rule.reportable&&source.actor===permit.from);
        check(permit.to!==permit.from&&visit.present.includes(permit.to)&&visit.present.includes(permit.from));
        granted.add(token);
      }
      used.add(visit.decision);
      frames.set(visit.id,{visit,rule,trial,actor});
    }
    const initial=()=>({position:0,current:null,pending:null,boundary:null,memories:[],results:[],closed:false});
    const api=journal(['regional-rehearsal.2',PINS,R.version,scope],initial,(s,c)=>{
      const core=[...base,'visit','actor'];
      const frame=frames.get(c.visit);
      check(frame&&!s.closed);
      const {visit,trial,actor,rule}=frame;
      if(c.verb==='report'){
        fields(c,[...core,'source','to']);
        check(s.current===c.visit&&!s.pending&&!s.boundary);
        check(visit.reports.some(p=>p.source===c.source&&p.from===c.actor&&p.to===c.to));
        const origin=s.memories.find(m=>m.owner===c.actor&&m.source===c.source&&m.via==='direct');
        check(origin&&!s.memories.some(m=>m.source===c.source&&m.owner===c.to));
        s.memories.push({source:c.source,owner:c.to,via:'report',from:c.actor,fact:origin.fact});
        return null;
      }
      check(c.actor===actor);
      if(c.verb==='close'){
        fields(c,core);
        check(s.position===frames.size&&s.current===c.visit&&!s.pending&&!s.boundary);
        s.closed=true; // end of the sealed test sequence only
        return null;
      }
      if(c.verb==='archive'){
        fields(c,core);
        check(s.boundary===c.visit&&!s.pending&&s.current===c.visit);
        s.boundary=null; // No private effect or campaign resolution.
        return null;
      }
      check(!s.boundary&&scope.visits[s.position]?.id===c.visit);
      if(c.verb==='prepare'){
        fields(c,core);
        check(!s.pending&&s.revision<508);
        s.pending=c.visit;
        return null;
      }
      check(s.pending===c.visit);
      s.pending=null;
      if(c.verb==='cancel'){fields(c,core);return null;}
      check(c.verb==='confirm');
      fields(c,[...core,'faces']);
      const result=trial.resolve(c.faces);
      check(!result.effectsApplied);
      const branch=result.success?rule.passBranch:rule.failBranch;
      const saving=rule.checks[visit.variant].kind==='save';
      const receipt={...result,source:c.visit,region:visit.region,record:rule.record,
        classification:null,discovery:null,terminal:false};
      if(rule.scope==='audience'&&branch){
        if(saving)receipt.classification={target:actor,fact:branch.fact};
        else{
          const owners=branch.audience==='actor'?[actor]:visit.witnesses;
          for(const owner of owners)s.memories.push({source:c.visit,owner,via:'direct',fact:branch.fact});
        }
      }else if(rule.scope==='discovery')receipt.discovery=branch;
      if(saving||result.severe||rule.options.kind==='effect')s.boundary=c.visit;
      s.position++;
      s.current=c.visit;
      s.results.push(receipt);
      return {success:result.success,requiresReview:!!s.boundary};
    });
    // Recheck the independently supplied host snapshot at both prepare and
    // confirmation. A withdrawal can cancel but cannot settle the check.
    function send(s,c,attestation){
      plain(c);
      plain(attestation);
      const frame=frames.get(c.visit);
      check(frame);
      fields(attestation,['play','revision','frame']);
      check(attestation.play===scope.id&&attestation.revision===c.revision);
      if(c.verb==='cancel')check(attestation.frame===null);
      else check(wire(attestation.frame)===wire(frame.visit));
      return api.send(s,c);
    }
    function observations(s,actor){
      check(sheets.has(actor));
      return snapshot(api,s).memories.filter(m=>m.owner===actor);
    }
    return Object.freeze({...api,send,observations});
  }

  // Compare concrete durations without inventing an event predicate, a
  // story consequence or a relationship between distinct source clauses.
  function clock(input){
    plain(input);
    fields(input,['id','items']);
    const scope=structuredClone(input);
    check(key(scope.id));
    list(scope.items,1,128);
    const items=index(scope.items);
    const selected=new Set();
    check(items.size===scope.items.length);
    for(const q of scope.items){
      fields(q,['id','timer','region','count']);
      const t=timers.get(q.timer);
      check(key(q.id)&&t&&t.region===q.region&&!selected.has(t.id));
      check(integer(q.count,1,t.kind==='every'?4:1));
      selected.add(t.id);
    }
    return journal(['timing.2',PINS,scope],()=>({minute:0,round:0,issued:[],active:[],observed:[]}), (s,c)=>{
      if(c.verb==='advance'){
        fields(c,[...base,'clock','amount']);
        check(['minute','round'].includes(c.clock)&&integer(c.amount,1,1e7));
        const end=s[c.clock]+c.amount;
        check(integer(end,1,1e8));
        const due=[];
        for(const x of s.active){
          const q=items.get(x.id), t=timers.get(q.timer);
          if(t.clock!==c.clock)continue;
          while(x.remaining&&x.at<=end){
            due.push({id:x.id,region:t.region,clock:t.clock,at:x.at,index:q.count-x.remaining+1});
            x.at+=t.ticks;
            x.remaining--;
          }
        }
        s[c.clock]=end;
        s.active=s.active.filter(x=>x.remaining);
        due.sort((a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0));
        s.observed.push(...due);
        return due.length;
      }
      fields(c,[...base,'id']);
      const item=items.get(c.id);
      check(item);
      if(c.verb==='arm'){
        const t=timers.get(item.timer);
        check(!s.issued.includes(c.id));
        s.issued.push(c.id);
        s.active.push({id:c.id,at:s[t.clock]+t.ticks,remaining:item.count});
      }else{
        check(c.verb==='cancel'&&s.active.some(q=>q.id===c.id));
        s.active=s.active.filter(q=>q.id!==c.id);
      }
      return null;
    });
  }
  // These are reference handoffs for an editor, never movement intents.
  const links=index(book.links);
  function handoff(edge,region,from,destination){
    const x=links.get(edge);
    check(x&&x.region===region&&x.unit===from&&x.to&&x.destination===destination);
    check(regions.get(x.to).units.includes(destination));
    const target=regions.get(x.to);
    return {proof:x.proof,region:x.to,unit:destination,
      cases:target.decisions.filter(id=>cases.get(id).unit===destination),
      timers:target.timers.filter(id=>timers.get(id).unit===destination),
      mentions:target.mentions.filter(id=>mentions.get(id).unit===destination),
      authority:'reference-only'};
  }
  return Object.freeze({tour,clock,handoff,
    cast:scope=>require('./roster-v2.cjs').cast(scope,{profiles,mentions,regions,cases,pins:PINS})});
}
module.exports={load};
