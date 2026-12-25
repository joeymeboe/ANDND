'use strict';
// Offline only. Never print a failed assertion's values, a slot, or a source key.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const directory=path.resolve(__dirname,'../../private/campaigns/production-source');
const stats={
  21:{profiles:0,individuals:0,templates:0,replicas:0,abilityThresholds:0,heldScores:0,passiveTrials:0,
      pairedMentions:0,otherRegions:0,stationary:0,resourceOffers:0,verifiedTraits:0,placementsGranted:0},
  22:{groups:0,decisionGroups:0,testSequences:0,seatTransfers:0,crossRegionObservations:0,authorizedReports:0,
      referenceHandoffs:0,otherGroups:0,withheld:0,reachDecisionFrames:0,travelPermissions:0},
  23:{timers:0,minute:0,round:0,beforeDue:0,atDue:0,interrupted:0,repeated:0,delayedMarkers:0,
      literalOverlaps:0,calendarComparisons:0,ties:0,authoredEventsApplied:0},
  24:{markers:0,positive:0,negative:0,successful:0,failed:0,passive:0,severe:0,classifiedSaves:0,
      pendingBoundaries:0,flagBranches:0,witnessedFacts:0,discoveries:0,finishedSequences:0,storyEndings:0},
  25:{primary:0,attached:0,branches:0,terms:0,tools:0,advantage:0,disadvantage:0,groupChecks:0,
      alternativeModes:0,typedThresholds:0,exercisedRecords:0,sessions:0,withdrawals:0,pairOrders:0,
      savesLoaded:0,productionApprovals:0}
};
for(const r of Object.values(stats))Object.assign(r,{restores:0,refusals:0,retries:0});
let phase=25,stage='inputs';
function denied(fn){assert.throws(fn);stats[phase].refusals++;}
function read(name){
  const full=path.join(directory,name+'.json');
  for(const f of [path.resolve(directory,'../..'),path.dirname(directory),directory,full]){
    const s=fs.lstatSync(f);
    assert.equal(s.uid,process.getuid());
    assert(!(s.mode&0o077));
    assert(f===full?s.isFile()&&s.nlink===1:s.isDirectory());
  }
  return fs.readFileSync(full,'utf8');
}
const next=(s,verb,more={})=>({verb,revision:s.revision,request:'n'+s.revision,...more});
function retry(api,s,cmd){
  const out=api.send(s,cmd);
  assert.deepEqual(api.send(out,cmd),out);
  stats[phase].retries++;
  return out;
}
function restore(api,s,fresh){
  const cp=api.checkpoint(s);
  const next=fresh().restore(cp.text,cp.head);
  assert.deepEqual(next,s);
  const bad=structuredClone(s);bad.entries.at(-1).result={forged:true};
  const forged=JSON.stringify(bad);
  denied(()=>api.restore(forged,digest(forged)));
  denied(()=>api.restore(cp.text,'0'.repeat(64)));
  stats[phase].restores++;
  return next;
}
function fixture(q,{variant=0,modified=false,pass=true,id='visit'}={}){
  const spec=q.checks[variant],o=q.options,passive=spec.kind==='passive';
  const party=[],faces=[],expected=[];
  const v={id,region:q.region,decision:q.id,present:['hero','friend','nearby'],witnesses:['hero','friend'],
    participants:[],scene:{},trigger:o.trigger??null,place:o.place??null,variant,reports:[]};
  for(const actor of ['hero','friend','nearby','absent']){
    const trained=q.trained;
    const success=pass&&(o.kind!=='group'||actor==='friend');
    const target=spec.dc-(success?0:1);
    const bonus=passive?target-10:spec.dc>20?5:2;
    const skills=passive&&bonus>5?[spec.skill]:[];
    const scores={str:10,dex:10,con:10,int:10,wis:10,cha:10};
    scores[spec.ability]+=2*(bonus-(trained||skills.length?2:0));
    party.push({id:actor,level:1,scores,skills,saves:[],tools:trained?['trained-tools']:[]});
    if(actor!=='hero'&&(actor!=='friend'||o.kind!=='group'))continue;
    const facts={};
    for(const p of q.requires){
      const dest=p.subject==='scene'?v.scene:facts;
      dest[p.key]=o.variantGate&&variant===1&&p.key==='on-shore'?false:p.is;
    }
    if(o.variantGate)v.scene[o.variantGate]=variant===1;
    if(o.advantage)facts[o.advantage]=modified;
    if(o.modifier)facts[o.modifier.key]=modified?o.modifier.is:!o.modifier.is;
    v.participants.push({actor,facts});
    const normal=target-bonus;
    faces.push(passive?[]:modified?[o.advantage?1:20,normal]:[normal]);
    expected.push(target);
  }
  return {scope:{id:'sample',party,visits:[v]},v,faces,expected};
}
function issue(api,state,frame,verb,payload={}){
  const cmd=next(state,verb,{visit:frame.id,actor:'hero',...payload});
  const context={play:'sample',revision:state.revision,frame:verb==='cancel'?null:frame};
  const out=api.send(state,cmd,context);
  assert.deepEqual(api.send(out,cmd,context),out);
  stats[phase].retries++;
  return out;
}
function trial(world,book,q,variant,modified,pass){
  const {scope,v,faces,expected}=fixture(q,{variant,modified,pass});
  const open=()=>world.tour(scope);
  const api=open();
  if(pass){
    const fault=fn=>{const t=structuredClone(scope);fn(t.visits[0],t);denied(()=>world.tour(t));};
    fault(f=>f.region='wrong');
    fault(f=>f.witnesses.push('absent'));
    fault(f=>f.present.push('hero'));
    fault(f=>f.witnesses.shift());
    fault(f=>f.participants.push(f.participants[0]));
    fault(f=>f.scene.extra=true);
    fault((_,s)=>s.party.push(s.party[0]));
    fault((_,s)=>s.visits.push({...s.visits[0],id:'again'}));
    fault(f=>f.trigger='forged');
    if(q.trained)fault((_,s)=>s.party[0].tools=[]);
    for(const term of q.requires){
      const select=f=>term.subject==='actor'?f.participants[0].facts:f.scene;
      fault(f=>delete select(f)[term.key]);
      fault(f=>select(f)[term.key]=!select(f)[term.key]);
      fault(f=>select(f)[term.key]=1);
      stats[25].terms++;
    }
  }
  const started=issue(api,api.start(),v,'prepare');
  const pending=restore(api,started,open);
  const withdrawn={...v,witnesses:['hero']};
  const request=next(pending,'confirm',{visit:v.id,actor:'hero',faces});
  denied(()=>api.send(pending,request,{play:scope.id,revision:pending.revision,frame:withdrawn}));
  const cancelled=issue(api,pending,v,'cancel');
  assert.equal(cancelled.results.length+cancelled.memories.length,0);
  denied(()=>issue(api,cancelled,v,'confirm',{faces}));
  denied(()=>issue(api,pending,v,'confirm',{faces,success:pass}));
  denied(()=>issue(api,pending,v,'confirm',{faces:[[0]]}));
  stats[25].withdrawals++;
  if(q.options.margin&&!pass){
    const severe=issue(api,pending,v,'confirm',{faces:[[1]]});
    assert(severe.results[0].severe&&severe.boundary);
    denied(()=>issue(api,severe,v,'close'));
    assert(!issue(api,severe,v,'archive').boundary);
    stats[24].severe++;
  }
  const settled=issue(api,pending,v,'confirm',{faces});
  const result=settled.results[0];
  assert.equal(result.success,pass);
  assert.deepEqual(result.totals,expected);
  assert.equal(result.record,q.record);
  assert(!result.effectsApplied&&!result.terminal&&!result.severe);
  assert.deepEqual(api.observations(settled,'absent'),[]);
  assert.deepEqual(api.observations(settled,'nearby'),[]);
  denied(()=>api.observations(settled,'anonymous'));
  const sib=book.tests.filter(r=>r.options.linked===q.id);
  const select=r=>pass?r.passBranch:r.failBranch;
  const branch=select(q);
  const saving=q.checks[variant].kind==='save';
  const flags=q.scope==='flag'?[q,...sib].map(select).filter(Boolean):[];
  assert.deepEqual(result.flags,flags);
  assert.deepEqual(result.discovery,q.scope==='discovery'?branch:null);
  assert.deepEqual(result.classification,q.scope==='audience'&&saving&&branch?{target:'hero',fact:branch.fact}:null);
  const known=q.scope==='audience'&&branch&&!saving;
  const who=!known?[]:branch.audience==='actor'?['hero']:['hero','friend'];
  assert.deepEqual(settled.memories,who.map(owner=>({source:v.id,owner,via:'direct',fact:branch.fact})));
  stats[24].witnessedFacts+=who.length;
  stats[24].flagBranches+=flags.length;
  stats[24].classifiedSaves+=Number(!!result.classification);
  stats[24].discoveries+=Number(!!result.discovery);
  stats[24][pass?'successful':'failed']++;
  stats[24].passive+=Number(q.checks[variant].kind==='passive');
  stats[25].typedThresholds+=expected.length;
  stats[25].branches++;
  phase=24;
  let s=restore(api,settled,open);
  denied(()=>issue(api,s,v,'prepare'));
  denied(()=>issue(api,s,v,'confirm',{faces}));
  assert.equal(!!s.boundary,saving||q.options.kind==='effect');
  if(s.boundary){
    denied(()=>issue(api,s,v,'close'));
    s=issue(api,s,v,'archive');
    denied(()=>issue(api,s,v,'archive'));
    stats[24].pendingBoundaries++;
  }
  s=restore(api,issue(api,s,v,'close'),open);
  denied(()=>issue(api,s,v,'prepare'));
  denied(()=>issue(api,s,v,'confirm',{faces}));
  denied(()=>issue(api,s,v,'close'));
  stats[24].finishedSequences++;
  phase=25;
}
function decisions(world,book){
  for(const q of book.tests){
    if(q.scope==='group-member'){
      denied(()=>world.tour(fixture(q).scope));
      assert(book.tests.some(r=>r.id===q.options.linked&&r.options.kind==='group'));
      stats[25].attached++;
      continue;
    }
    stats[25].primary++;
    stats[25].tools+=Number(q.trained);
    stats[25].groupChecks+=Number(q.options.kind==='group');
    stats[25].advantage+=Number(!!q.options.advantage);
    stats[25].disadvantage+=Number(!!q.options.modifier);
    for(const variant of q.checks.keys()){
      for(const modified of q.options.modifier||q.options.advantage?[false,true]:[false]){
        if(modified||variant)stats[25].alternativeModes++;
        for(const pass of [true,false])trial(world,book,q,variant,modified,pass);
      }
    }
    stats[25].exercisedRecords+=1+book.tests.filter(x=>x.options.linked===q.id).length;
  }
  assert.equal(stats[25].exercisedRecords,book.tests.length);
}
function references(world,book,cast){
  phase=22;
  stats[22].groups=book.groups.length;
  stats[22].decisionGroups=book.groups.filter(g=>g.decisions.length).length;
  for(const e of book.links){
    const use=(from=e.unit,to=e.destination)=>world.handoff(e.id,e.region,from,to);
    if(!e.to){
      denied(()=>use());stats[22].withheld++;
      continue;
    }
    const target=use();
    assert.equal(target.authority,'reference-only');
    assert.equal(target.region,e.to);
    assert.deepEqual(target.cases,book.tests.filter(q=>q.unit===e.destination&&q.scope!=='group-member').map(x=>x.id));
    assert.deepEqual(target.mentions,cast.mentions.filter(q=>q.unit===e.destination&&q.identity).map(x=>x.id));
    assert.deepEqual(target.timers,book.timers.filter(q=>q.unit===e.destination).map(x=>x.id));
    if(target.cases.length)stats[22].reachDecisionFrames++;
    denied(()=>use('forged'));
    denied(()=>use(e.unit,'forged'));
    denied(()=>world.handoff(e.id,'forged',e.unit,e.destination));
    stats[22].referenceHandoffs++;
    if(e.region!==e.to)stats[22].otherGroups++;
  }
}
function multi(world,book){
  const rows=book.tests.filter(q=>q.scope!=='group-member');
  // A constant, trained synthetic sheet allows a whole sequence in one log.
  const party=fixture(rows[0]).scope.party;
  for(const a of party){
    a.tools=['trained-tools'];
    for(const k in a.scores)a.scores[k]=20;
  }
  const series=[];
  for(const pair of book.pairs){
    const seq=pair.map(k=>rows.find(q=>q.id===k));
    series.push(seq,[...seq].reverse());
    stats[25].pairOrders+=2;
  }
  for(const origin of rows.filter(q=>q.reportable)){
    series.push([origin,rows.find(q=>q.region!==origin.region),rows.find(q=>q.region===origin.region&&q.id!==origin.id)]);
  }
  // Interleave all approved decision scopes, including the largest batches.
  const queues=book.groups.map(g=>rows.filter(q=>q.region===g.id));
  const order=[];
  while(queues.some(g=>g.length)){
    for(const g of queues)if(g.length)order.push(g.shift());
  }
  for(let i=0;i<order.length;i+=12)series.push(order.slice(i,i+12));
  for(const [number,seq] of series.entries()){
    const visits=seq.map((q,i)=>fixture(q,{id:'v'+i}).v);
    const permit=number>=4&&number<7;
    if(permit)visits[1].reports=[{source:'v0',from:'hero',to:'friend'}];
    const scope={id:'sample',party,visits};
    const open=()=>world.tour(scope);
    const api=open();
    let s=api.start();
    for(const [i,v] of visits.entries()){
      const rule=seq[i],q=rule.checks[0];
      const prev=structuredClone(s.memories);
      s=issue(api,s,v,'prepare');
      const faces=v.participants.map(()=>q.kind==='passive'?[]:[20]);
      s=issue(api,s,v,'confirm',{faces});
      assert.deepEqual(s.memories.slice(0,prev.length),prev);
      if(s.boundary)s=issue(api,s,v,'archive');
      if(i&&visits[i-1].region!==v.region){
        s=restore(api,s,open);stats[22].seatTransfers++;
        if(prev.length)stats[22].crossRegionObservations++;
      }
      if(permit&&i===1){
        assert(s.results[0].success);
        const payload={source:'v0',to:'friend'};
        denied(()=>issue(api,s,v,'report',{...payload,to:'absent'}));
        denied(()=>issue(api,s,v,'report',{...payload,actor:'friend'}));
        s=issue(api,s,v,'report',payload);
        assert(api.observations(s,'friend').some(m=>m.source==='v0'&&m.via==='report'));
        assert(!api.observations(s,'nearby').length);
        denied(()=>issue(api,s,v,'report',payload));
        stats[22].authorizedReports++;
      }
      assert.deepEqual(api.observations(s,'absent'),[]);
    }
    s=issue(api,s,visits.at(-1),'close');
    assert.equal(s.position,seq.length);
    restore(api,s,open);
    if(!permit&&seq.length>1&&!seq[0].reportable){
      const altered=structuredClone(scope);
      altered.visits[1].reports=[{source:'v0',from:'hero',to:'friend'}];
      denied(()=>world.tour(altered));
    }
    stats[22].testSequences++;
    stats[25].sessions++;
  }
}
function time(world,book){
  phase=23;
  const totals=stats[23];
  const items=book.timers.map(t=>({id:t.id,timer:t.id,region:t.region,count:t.kind==='every'?3:1}));
  const markers=book.obligations.filter(m=>m.kind==='delayed');
  totals.delayedMarkers=markers.length;
  totals.literalOverlaps=markers.filter(m=>m.literal).length;
  const outcomes=book.obligations.filter(m=>m.kind==='outcome');
  stats[24].markers=outcomes.length;
  stats[24].positive=outcomes.filter(m=>m.direction==='pass').length;
  stats[24].negative=outcomes.filter(m=>m.direction==='fail').length;
  for(const [i,t] of book.timers.entries()){
    const item=items[i],open=()=>world.clock({id:'sample',items:[item]});
    const api=open();
    let s=api.start();
    const action=(s,verb,more)=>retry(api,s,next(s,verb,more));
    const step=(s,amount,clock=t.clock)=>action(s,'advance',{amount,clock});
    const arm=()=>action(s,'arm',{id:item.id});
    s=arm();
    denied(arm);
    s=step(s,t.ticks,t.clock==='minute'?'round':'minute');
    if(t.ticks>1)s=step(s,t.ticks-1);
    s=restore(api,s,open);
    assert(!s.observed.length);totals.beforeDue++;
    const revoked=action(s,'cancel',{id:item.id});
    assert(!step(revoked,t.ticks+1).observed.length);
    denied(()=>action(revoked,'arm',{id:item.id}));
    totals.interrupted++;
    s=step(s,1);
    assert.equal(s.observed[0].at,t.ticks);
    assert.equal(s.observed[0].region,t.region);
    totals.atDue++;
    if(item.count>1){
      const cut=action(s,'cancel',{id:item.id});
      assert.equal(step(cut,3*t.ticks).observed.length,1);
      totals.repeated++;
    }
    s=step(s,3*t.ticks);
    assert.deepEqual(s.observed.map(o=>o.at),Array.from({length:item.count},(_,n)=>(n+1)*t.ticks));
    denied(()=>action(s,'cancel',{id:item.id}));
    denied(()=>world.clock({id:'sample',items:[{...item,region:'wrong'}]}));
    denied(()=>world.clock({id:'sample',items:[item,{...item,id:'second'}]}));
    totals.timers++;totals[t.clock]++;
  }
  for(const k of ['minute','round']){
    const expected=book.timers.filter(t=>t.clock===k).flatMap(t=>
      Array.from({length:t.kind==='every'?3:1},(_,i)=>[t.ticks*(i+1),t.id]));
    expected.sort((a,b)=>a[0]-b[0]||(a[1]<b[1]?-1:1));
    totals.ties+=expected.filter((q,i)=>i&&expected[i-1][0]===q[0]).length;
    const end=expected.at(-1)[0]+1;
    for(const split of [false,true]){
      const selected=split?items:items.slice().reverse();
      const open=()=>world.clock({id:'batch',items:selected});
      const api=open();
      let s=api.start();
      for(const q of selected)s=api.send(s,next(s,'arm',{id:q.id}));
      s=restore(api,s,open);
      for(const amount of split?[1,end-1]:[end]){
        s=retry(api,s,next(s,'advance',{amount,clock:k}));
      }
      assert.deepEqual(s.observed.map(x=>[x.at,x.id]),expected);
      totals.calendarComparisons++;
    }
  }
}
function actors(world,book,cast){
  phase=21;
  const totals=stats[21];
  for(const p of cast.profiles){
    const refs=cast.mentions.filter(m=>m.identity===p.id);
    const other=refs.find(m=>m.region!==refs[0].region);
    const visit=(id,m,include)=>({id,region:m.region,participants:[
      {actor:'first',mention:m.id},...(include?[{actor:'second',mention:m.id}]:[])
    ],witnesses:['first']});
    const extra=p.category==='template';
    const a={id:'first',definition:p.id};
    const scope={id:'cast',actors:[a],visits:[visit('one',refs[0],extra),visit('two',other||refs[0],false),
      visit('three',refs[0],extra)],failures:[]};
    if(extra){
      scope.actors.push({...a,id:'second'});
      totals.templates++;totals.replicas++;
    }else{
      denied(()=>world.cast({...scope,actors:[a,{...a,id:'second'}]}));
      totals.individuals++;
    }
    if(p.resistance){
      for(let i=0;i<p.resistance.value+3;i++){
        scope.failures.push({id:'f'+i,actor:'first',visit:'one',day:i===p.resistance.value+2?2:1,
          kind:'save',total:9,dc:10});
      }
    }
    const open=()=>world.cast(scope);
    const wrong=structuredClone(scope);
    wrong.visits[0].participants[0].mention=cast.mentions.find(m=>!m.identity).id;
    denied(()=>world.cast(wrong));
    const api=open();
    const act=(s,verb,more={},visit='one')=>retry(api,s,next(s,verb,{visit,...more}));
    const use=(s,verb,more={})=>act(s,verb,{actor:'first',...more});
    const init=act(api.start(),'stage');
    const turn=act(init,'round');
    if(p.speed){
      const moved=use(turn,'walk',{feet:p.speed});
      denied(()=>use(moved,'walk',{feet:1}));
      assert.equal(api.view(moved,'first').actor.feet,0);
      if(extra)assert.equal(api.view(moved,'second').actor.feet,p.speed);
    }else{
      denied(()=>use(turn,'walk',{feet:1}));totals.stationary++;
    }
    for(const item of p.scores){
      const test=dc=>use(turn,'ability',{ability:item.ability,dc,face:10});
      if(item.score===null){denied(()=>test(10));totals.heldScores++;continue;}
      const target=10+Math.floor((item.score-10)/2);
      for(const expected of [true,false]){
        const done=test(target+(expected?0:1));
        assert.deepEqual(done.entries.at(-1).result,{total:target,success:expected});
        denied(()=>use(done,'ability',{ability:item.ability,dc:10,face:10}));
        totals.abilityThresholds++;
      }
    }
    if(p.trait){
      const id=api.trait(turn,'first');
      const rule=book.tests.find(q=>q.id===id);
      assert(rule&&rule.scope==='audience');
      const {v,scope:source,faces}=fixture(rule);
      const check=world.tour(source);
      const pending=issue(check,check.start(),v,'prepare');
      const result=issue(check,pending,v,'confirm',{faces});
      assert(result.results[0].success);
      totals.verifiedTraits++;
    }else denied(()=>api.trait(turn,'first'));
    let current=turn;
    if(!p.passive)denied(()=>use(turn,'notice',{dc:10}));
    else{
      const d=p.passive.value;
      if(extra)denied(()=>use(turn,'notice',{actor:'second',dc:d}));
      current=use(turn,'notice',{dc:d});
      assert.equal(api.view(current,'first').memory[0].success,true);
      assert.equal(api.view(use(turn,'notice',{dc:d+1}),'first').memory[0].success,false);
      if(extra)assert.deepEqual(api.view(current,'second').memory,[]);
      denied(()=>use(current,'notice',{dc:d}));
      totals.passiveTrials+=2;
    }
    const memory=api.view(current,'first').memory;
    let out=restore(api,act(current,'stage',{},'two'),open);
    assert.deepEqual(api.view(out,'first').memory,memory);
    if(extra){
      assert.equal(api.view(out,'second').actor.region,null);
      denied(()=>act(out,'notice',{actor:'second',dc:10},'two'));
    }
    out=restore(api,act(out,'stage',{},'three'),open);
    assert.deepEqual(api.view(out,'first').memory,memory);
    denied(()=>act(out,'stage',{},'one'));
    totals.pairedMentions++;
    if(other)totals.otherRegions++;
    if(p.resistance){
      let s=turn;
      const limit=p.resistance.value;
      for(let i=0;i<=limit;i++){
        const f={failure:'f'+i};
        s=restore(api,use(s,'offer',f),open);
        denied(()=>act(s,'new-day'));
        denied(()=>act(s,'stage',{},'two'));
        s=use(s,i?'choose':'decline',f);
        denied(()=>use(s,'offer',f));
        assert.equal(api.view(s,'first').actor.remaining,limit-i);
        totals.resourceOffers++;
      }
      denied(()=>use(s,'offer',{failure:'f'+(limit+1)}));
      s=act(s,'new-day');
      assert.equal(api.view(s,'first').actor.remaining,limit);
      denied(()=>use(s,'offer',{failure:'f'+(limit+1)}));
      const f={failure:'f'+(limit+2)};
      s=use(use(s,'offer',f),'choose',f);
      assert.equal(api.view(s,'first').actor.remaining,limit-1);
      totals.resourceOffers++;
    }
    totals.profiles++;
  }
}
function run(){
  const files={regional:read('regions-v2'),cast:read('roster-v2'),rules:read('rules')};
  for(const k of Object.keys(files)){
    denied(()=>load({...files,[k]:files[k]+' '}));
    denied(()=>load({...files,[k]:files[k].slice(1)}));
  }
  const world=load(files),book=JSON.parse(files.regional),cast=JSON.parse(files.cast);
  stage='decisions';decisions(world,book);
  stage='handoffs';references(world,book,cast);
  stage='tours';multi(world,book);
  stage='timers';time(world,book);
  stage='cast';actors(world,book,cast);
  for(const [area,record] of Object.entries(stats))console.log(JSON.stringify({area:Number(area),...record}));
}
module.exports={fixture};
if(require.main===module)try{run();}catch(e){
  const lines=String(e.stack).split('\n').flatMap(s=>s.match(/(?:regions-v2|roster-v2|record|dm-rules|decisions)\.(?:cjs|js):\d+/g)||[]);
  console.error('Offline verification failed',stage,lines.join(' '));
  process.exitCode=1;
}
