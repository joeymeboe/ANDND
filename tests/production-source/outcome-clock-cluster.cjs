'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../../campaign/game-runtime.cjs');
const {memory}=require('../../campaign/autoplay-linked.cjs');
const {review}=require('../../campaign/production-source/outcome-chain.cjs');
const {cluster}=require('../../campaign/production-source/outcome-clock-cluster.cjs');
const {load}=require('../../campaign/production-source/actor-cast.cjs');
const {wire,digest}=require('../../campaign/rules-expansion/record.cjs');
const stats={factions:0,goals:0,memberships:0,direct:0,serviceOnly:0,reviewedActors:0,rejected:0,
  unavailableReporting:0,coldRestores:0,replayHeads:0,beforeFaults:0,afterFaults:0,unitSteps:0,
  batches:0,peakNotices:0,notices:0,stops:0,overlaps:0,audienceChecks:0,readerLeaks:0,permissions:0,liveCalls:0};
const hash=v=>A.hash(A.canonical(v));
const deny=fn=>{assert.throws(fn);stats.rejected++};
function cold(files,{context,frames}){
  const api=cluster(files,context),answers=[];
  for(const {text,head,expected} of frames){
    const resumed=api.restore(text,head);
    assert.deepEqual(resumed.summary,expected);
    assert.deepEqual(resumed.checkpoint,{text,head});
    answers.push(hash(resumed.summary));
  }
  return {answers};
}
function test(files,channel){
  const program=JSON.parse(files.program),cast=JSON.parse(files.actors);
  const {memberships,records,delayed:d}=program;
  const groups=Object.values(records).filter(v=>v.kind==='faction');
  stats.factions=groups.length;stats.goals=groups.filter(v=>v.terms.goal).length;
  const members=new Set(memberships.map(m=>m.subject));
  stats.memberships=members.size;
  const meeting=cast.encounters.find(e=>e.participants.some(i=>members.has(i)));
  assert.equal(meeting.participants.length,2);
  const ids=cast.actors.map(v=>v.id);
  const related=new Set(memberships.flatMap(m=>records[m.id].refs.filter(x=>ids.includes(x)&&!members.has(x))));
  assert(related.size>0);
  const service=cast.actors.filter(x=>x.links.advancesAimsOf);
  assert(service.length>0&&service.every(x=>!members.has(x.id)));
  const alternate=cast.places.find(v=>v.id!==meeting.at);
  const play='b'.repeat(24),actor='hero';
  const permit={id:'test',event:d.id,actor,at:null,audience:[actor],source:records[d.id].source,
    data:{delay:Array(d.delayDays.number).fill(1),duration:Array(d.durationHours.number).fill(1)},
    testimony:[d.trigger,d.scope].map(claim=>({claim,value:true}))};
  const config={play,permits:[permit]};
  const event=review(files.program,files.actors).open(config);
  let active=event.start();
  for(const verb of ['propose','confirm'])active=event.send(active,{verb,permit:permit.id,
    request:'grant'+active.revision,revision:active.revision});
  const receipt=event.checkpoint(active);
  const due=d.delayDays.number*86400,end=due+d.durationHours.number*3600;
  const sheet=id=>({id,level:1,scores:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:[],saves:[]});
  const signal={id:'seen',source:meeting.id,verb:'encounter',visit:'first',actor,trigger:meeting.trigger};
  const scope={id:play,party:['hero','ally','other'].map(sheet),signals:[signal],
    visits:[{id:'first',place:meeting.at,present:['hero','ally']},{id:'next',place:alternate.id,present:['hero']}]};
  const people=load({cast:files.actors,outcomes:files.program,rules:files.rules}).create(scope);
  let local=people.start();
  // A hundred actual writer seconds with both stops and same-time notices.
  // The synthetic clock is separate from the host's independent actor visit.
  const data=A.copy(require('../../campaign/regional-watch.cjs'));
  delete data.digest;
  const leg=data.journey.legs.find(x=>x.route==='link.1');
  leg.amount=end+1;leg.unit='second';
  const notice=(at,id,stop)=>({id,at,stop,text:'Public notice'});
  const planned=[];
  for(let i=0;i<=100;i++)planned.push(notice(due-50+i,'n'+i,[0,49,50,100].includes(i)));
  planned.push(notice(due,'extra',false),notice(end-1,'prior',true),notice(end,'last',true));
  data.journey.events=planned.slice().reverse();
  const area=A.read(A.pack(data)),disk=memory(),app=V.open(disk);
  app.commit(V.add(app.data,{play:P.create(area,{play,seed:7,rng:2}),area,board:null,draft:''}));
  const latest=()=>({slot:app.current,head:hash(app.current)});
  const context={region:area.digest,origin:latest(),scope,config,receipt};
  const api=cluster(files,context);
  let s=api.start(),stored=s.checkpoint;
  const frames=[];
  let writes=0;
  const store={head:()=>stored.head,read:()=>stored.text,replace(head,doc){
    if(head!==stored.head)return false;
    stored=doc;writes++;return true;
  }};
  const hidden=new Set([groups[0].terms.goal,groups[0].terms.actual,groups[0].terms.knowledge,
    ...ids,...memberships.map(v=>v.membership),meeting.trigger,meeting.id,...d.restores]);
  function inspect(){
    const reader=wire(P.view(area,app.current.play));
    for(const token of hidden)assert(!reader.includes(token));
    stats.audienceChecks++;
    for(const id of ids){
      const v=s.eligible(id);
      assert.equal(v.member,members.has(id));
      if(!members.has(id))assert(!v.direct&&!v.here);
      assert.deepEqual(v.permissions,[]);
      assert.equal(v.response,null);assert.equal(v.resources,null);assert.equal(v.report,null);
      stats.unavailableReporting++;
    }
    if(local.current){
      const visit=scope.visits.find(x=>x.id===local.current);
      for(const person of scope.party){
        if(!visit.present.includes(person.id)){deny(()=>s.view(person.id));continue}
        const visible=s.view(person.id);
        assert.deepEqual(visible,{pending:!!local.pending&&person.id===actor});
        for(const token of hidden)assert(!wire(visible).includes(token));
        stats.audienceChecks++;
      }
    }
    assert.equal(s.summary.seconds,app.current.play.elapsed);
    assert.equal(s.summary.notices,app.current.play.scheduled.length);
    assert.equal(s.summary.interval,s.summary.seconds>=due);
    assert.equal(s.summary.elapsed,s.summary.seconds>=end);
    assert.equal(s.summary.claims,s.summary.seconds>=end?d.restores.length:0);
    assert.equal(s.summary.observations,local.committed.length*members.size);
  }
  function sync(fault=null){
    const prior=s,slot=latest(),cast=people.checkpoint(local);
    const before=stored,expected=api.next(s,slot,cast),count=writes;
    if(fault==='before'){
      deny(()=>api.publish({...store,replace(){throw Error('declined')}},s,slot,cast));
      assert.equal(stored,before);assert.equal(writes,count);stats.beforeFaults++;
    }
    if(fault==='after'){
      deny(()=>api.publish({...store,replace(h,v){store.replace(h,v);throw Error('lost')}} ,s,slot,cast));
      assert.equal(writes,count+1);stats.afterFaults++;
    }
    s=api.publish(store,s,slot,cast);
    assert.equal(writes,count+1);assert.deepEqual(s.summary,expected.summary);
    assert.deepEqual(api.publish(store,prior,slot,cast).checkpoint,s.checkpoint);
    assert.equal(writes,count+1);
    const stale={...store,head:()=>hash('stale')};
    deny(()=>api.publish(stale,prior,slot,cast));
    deny(()=>api.restore(stored.text,before.head));
    assert.equal(s.summary.resources,prior.summary.resources);
    stats.replayHeads++;
    inspect();
  }
  const keep=()=>frames.push({...stored,expected:s.summary});
  function advance(x,fault){
    const cmd=P.request(area,app.current.play,x);
    app.send(cmd);app.send(cmd);sync(fault);
  }
  function act(verb,extra,fault){
    const action={verb,revision:local.revision,request:'q'+local.revision,
      visit:local.current,...extra};
    local=people.send(local,action,{play,visit:action.visit,revision:local.revision,
      signal:['offer','commit'].includes(verb)?signal:null});
    sync(fault);
  }
  inspect();
  for(const patch of [{region:'x'},{scope:{...scope,id:'stale'}},
    {scope:{...scope,signals:[{...signal,trigger:'x'}]}},{scope:{...scope,signals:[]}},
    {origin:{...context.origin,head:hash('stale')}}])deny(()=>cluster(files,{...context,...patch}));
  deny(()=>s.eligible('unknown'));
  act('arrive',{visit:'first'});
  assert.equal(s.summary.present,members.size);assert.equal(s.summary.observations,0);
  advance({verb:'group'});advance({verb:'inspect',id:'north.watch'});
  advance({verb:'go',id:'link.1'});advance({verb:'confirm'});
  assert.equal(s.summary.seconds,due-50);
  const startCount=s.summary.notices;
  const expected=[];
  for(let i=1;i<=100;i++){
    const at=due-50+i;
    const rows=planned.filter(r=>r.at===at).sort((x,y)=>x.id.localeCompare(y.id));
    expected.push(...rows.map(v=>[v.id,v.at]));
    stats.unitSteps++;
  }
  const resume=()=>advance({verb:'resume',id:'link.1'});
  function batch(at){
    const start=s.summary.notices;resume();
    assert.equal(s.summary.seconds,at);assert(s.summary.paused);
    stats.batches++;stats.stops++;
    stats.peakNotices=Math.max(stats.peakNotices,s.summary.notices-start);
  }
  batch(due-1);keep();
  batch(due);
  assert.equal(app.current.play.scheduled.filter(v=>v.at===due).length,2);stats.overlaps++;
  act('offer',{signal:signal.id,actor},'before');keep();
  assert.equal(s.summary.observations,0);assert(s.summary.choice);
  const ahead=structuredClone(app.current);
  ahead.play=P.step(area,ahead.play,P.request(area,ahead.play,{verb:'resume',id:'link.1'}));
  deny(()=>api.next(s,{slot:ahead,head:hash(ahead)},people.checkpoint(local)));
  const pending=local;
  act('cancel',{proposal:pending.pending.proposal,actor},'after');keep();
  assert.equal(s.summary.observations,0);assert(!s.summary.choice);
  act('offer',{signal:signal.id,actor});
  act('commit',{proposal:local.pending.proposal,actor},'after');keep();
  stats.reviewedActors=ids.length;
  stats.direct=ids.filter(id=>s.eligible(id).direct).length;
  stats.serviceOnly=s.summary.serviceOnly;
  for(const id of related)assert(!s.eligible(id).direct);
  for(const person of service)assert(!s.eligible(person.id).member);
  deny(()=>api.next(s,latest(),people.checkpoint(pending)));
  const forged=JSON.parse(stored.text),tampered=JSON.parse(forged.castHead.text);
  tampered.members.find(m=>members.has(m.id)).observations=[];
  forged.castHead.text=wire(tampered);forged.castHead.head=digest(forged.castHead.text);
  deny(()=>api.restore(wire(forged),digest(wire(forged))));
  act('arrive',{visit:'next'});
  assert.equal(s.summary.present,0);
  assert.equal(ids.filter(id=>s.eligible(id).direct).length,2);
  batch(due+50);
  const actual=app.current.play.scheduled.slice(startCount).map(v=>[v.id,v.at]);
  assert.deepEqual(actual,expected);stats.notices=actual.length;
  resume();assert.equal(s.summary.seconds,end-1);keep();
  resume();assert.equal(s.summary.seconds,end);keep();
  const claims=s.summary.claims;
  resume();assert.equal(s.summary.seconds,end+1);assert.equal(s.summary.claims,claims);
  assert(!s.summary.paused);keep();
  const slot=JSON.parse(stored.text);slot.slotHead.slot.play.elapsed++;slot.slotHead.head=hash(slot.slotHead.slot);
  deny(()=>api.restore(wire(slot),digest(wire(slot))));
  // The parent retains the writer heads. The packet crosses a dedicated
  // anonymous memory descriptor, never stdout or a path in the project.
  fs.writeFileSync(channel,wire({context,frames}));
  return {stats,expected:frames.map(v=>hash(v.expected))};
}
try{
  const channel=Number(process.argv[3]);
  assert(Number.isInteger(channel)&&channel>2&&fs.fstatSync(channel).isFile());
  const input=JSON.parse(fs.readFileSync(0,'utf8'));
  process.stdout.write(wire(process.argv[2]==='cold'?cold(input,JSON.parse(fs.readFileSync(channel,'utf8'))):
    test(input,channel)));
}catch(e){
  console.error(String(e.stack).match(/outcome-clock-cluster\.cjs:\d+/g));process.exitCode=1;
}
