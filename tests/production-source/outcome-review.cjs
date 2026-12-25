'use strict';
// Exercise only disposable, independently attested histories.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Area:A}=require('../../campaign/game-runtime.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {load:loadLedger}=require('../../campaign/production-source/outcome-ledger.cjs');
const {prepare}=require('../../campaign/production-source/outcome-review.cjs');
const {prepare:localService}=require('../../campaign/production-source/introductory.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const root=path.resolve(__dirname,'../../private/campaigns');
const read=name=>{
  const target=path.join(root,name);
  for(let p=target;;p=path.dirname(p)){
    const s=fs.lstatSync(p);
    assert(s.uid===process.getuid()&&!(s.mode&0o077));
    assert(p===target?s.isFile()&&s.nlink===1:s.isDirectory());
    if(p===path.dirname(root))break;
  }
  return fs.readFileSync(target,'utf8');
};
const readSource=name=>read('production-source/'+name+'.json');
const stats={measures:0,withheld:0,ticks:0,occurrences:0,ties:0,splits:0,clocks:0,restores:0,
  trials:0,linked:0,unresolved:0,actions:0,charges:0,deliveries:0,changes:0,
  refusals:0,retries:0,jointStops:0,splitHistories:0,permissions:0};
const deny=fn=>{assert.throws(fn);stats.refusals++};
let stage='preflight';

function verdicts(api,data){
  stage='verdict';
  const files={regional:readSource('regions-v2'),cast:readSource('roster-v2'),rules:readSource('rules')};
  const source=JSON.parse(files.regional),world=load(files),resolve=api.resolve(files);
  deny(()=>api.resolve({...files,cast:files.cast+' '}));
  const markers=data.markers.filter(m=>m.binding);
  for(const decision of new Set(markers.map(m=>m.binding.decision))){
    const q=source.tests.find(x=>x.id===decision),id='actor',facts={},scene={};
    for(const r of q.requires)(r.subject==='scene'?scene:facts)[r.key]=r.is;
    if(q.options.advantage)facts[q.options.advantage]=false;
    if(q.options.modifier)facts[q.options.modifier.key]=!q.options.modifier.is;
    const visit={id:'visit',decision,region:q.region,variant:0,participants:[{actor:id,facts}],
      present:[id],witnesses:[id],trigger:q.options.trigger??null,place:q.options.place??null,scene,reports:[]};
    const party=[{id,level:1,scores:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:[],saves:[],tools:[]}];
    const scope={id:'disposable',party,visits:[visit]},reader=world.tour(scope);
    const send=(s,verb,more={})=>reader.send(s,
      {request:verb,revision:s.revision,actor:id,visit:visit.id,verb,...more},
      {play:scope.id,revision:s.revision,frame:verb==='cancel'?null:visit});
    const check=s=>{
      const mark=reader.checkpoint(s);return resolve(scope,mark.text,mark.head);
    };
    const pending=send(reader.start(),'prepare');
    deny(()=>check(pending));deny(()=>check(send(pending,'cancel')));
    const refs=new Set();
    for(let face=1;face<=20;face++){
      const done=send(pending,'confirm',{faces:[[face]]});
      const success=face>=q.checks[0].dc;
      assert.equal(done.results.at(-1).success,success);
      const result=check(done);
      stats.trials++;stats.restores++;
      assert.equal(result.target,id);assert.equal(result.terminal,false);assert.deepEqual(result.effects,[]);
      assert.deepEqual(check(done),result);
      const known=markers.some(m=>m.binding.decision===decision&&m.direction===(success?'pass':'fail'));
      if(known){
        assert.equal(result.disposition,'compare');assert.match(result.reference,/^[a-f0-9]{64}$/);
        assert(!refs.has(result.reference));refs.add(result.reference);stats.linked++;
      }else{
        assert.equal(result.disposition,'unresolved');assert.equal(result.reference,null);stats.unresolved++;
      }
      if(face===q.checks[0].dc||face===q.checks[0].dc-1){
        const mark=reader.checkpoint(done);
        deny(()=>resolve(scope,mark.text,'a'.repeat(64)));
        const fake=structuredClone(done);
        fake.results.at(-1).success=!success;
        const text=JSON.stringify(fake);
        deny(()=>resolve(scope,text,digest(text)));
        deny(()=>resolve({...scope,id:'other'},mark.text,mark.head));
        const archived=send(done,'archive');
        deny(()=>check(archived));deny(()=>check(send(archived,'close')));
      }
    }
  }
  assert.equal(stats.trials,160);assert(stats.linked&&stats.unresolved);
}

function clocks(api,data){
  stage='clocks';
  const choices=data.times.filter(d=>d.amount);
  const items=choices.map(d=>({id:d.id,region:d.region,repeats:d.amount.operator==='every'?3:1}));
  stats.measures=items.length;
  deny(()=>api.schedule([]));
  for(const entry of data.times.filter(d=>!d.amount)){
    deny(()=>api.schedule([{id:entry.id,region:entry.region,repeats:1}]));stats.withheld++;
  }
  const single=items.find(t=>t.repeats===1);
  for(const changed of [{id:'missing'},{region:'stale'},{repeats:0},{repeats:2},{repeats:1.5},{repeats:5},{ticks:1}])
    deny(()=>api.schedule([{...single,...changed}]));
  deny(()=>api.schedule([single,single]));
  function act(clock,s,verb,fields){
    const c={verb,request:'r'+s.revision,revision:s.revision,...fields};
    const next=clock.send(s,c);
    assert.deepEqual(clock.send(next,c),next);stats.retries++;
    return next;
  }
  function step(clock,s,domain,ticks){return act(clock,s,'advance',{clock:domain,ticks})}
  function recheck(s,clock){
    const cp=clock.checkpoint(s),restored=clock.restore(cp.text,cp.head);
    assert.deepEqual(restored,s);stats.restores++;
    return restored;
  }
  const all=api.schedule(items),reverse=api.schedule([...items].reverse());
  let s=all.start(),r=reverse.start();
  for(const {id} of items)s=act(all,s,'begin',{id});
  for(const {id} of [...items].reverse())r=act(reverse,r,'begin',{id});
  deny(()=>act(all,s,'begin',{id:single.id}));
  deny(()=>act(all,s,'cancel',{id:'missing'}));
  deny(()=>act(all,s,'activate',{id:single.id}));
  for(const n of [-1,0,0.5,1e10+1])deny(()=>step(all,s,'second',n));
  deny(()=>step(all,s,'minute',1));
  const tested=structuredClone(s),expected=[];
  for(const domain of ['second','round']){
    const due=new Map();
    for(const {id,repeats} of items){
      const {clock,ticks}=choices.find(d=>d.id===id).amount;
      if(clock!==domain)continue;
      for(let index=1;index<=repeats;index++){
        const at=ticks*index;
        if(!due.has(at))due.set(at,[]);
        due.get(at).push({id,index});
      }
    }
    assert(due.size);stats.clocks++;
    const times=[...due.keys()].sort((a,b)=>a-b);
    for(const at of times){
      if(s[domain]+1<at)s=step(all,s,domain,at-s[domain]-1);
      assert.deepEqual(s.due,expected);
      s=recheck(s,reverse);
      const entries=due.get(at).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
      expected.push({clock:domain,at,entries});
      s=step(all,s,domain,1);assert.deepEqual(s.due,expected);
      stats.ticks++;stats.occurrences+=entries.length;
      if(entries.length>1)stats.ties++;
    }
    s=step(all,s,domain,1);
    r=step(reverse,r,domain,times.at(-1)+1);
    assert.deepEqual(r.due,expected);assert.deepEqual(s.due,r.due);
    stats.splits++;
  }
  assert.deepEqual(s.pending,[]);assert(stats.ties>0);
  deny(()=>act(all,s,'cancel',{id:single.id}));
  const cp=all.checkpoint(s);
  deny(()=>all.restore(cp.text,'b'.repeat(64)));
  deny(()=>api.schedule(items.slice(1)).restore(cp.text,cp.head));
  const fake=structuredClone(s);
  fake.due[0].entries.pop();const text=JSON.stringify(fake);
  deny(()=>all.restore(text,digest(text)));
  let cancelled=tested;
  for(const {id} of items)cancelled=act(all,cancelled,'cancel',{id});
  for(const domain of ['second','round'])cancelled=step(all,cancelled,domain,1e10);
  assert.deepEqual(recheck(cancelled,all).due,[]);
  // Starting at an offset stores a relative deadline. A later cancellation
  // can only suppress future repeats.
  for(const entry of items.filter(i=>i.repeats>1)){
    const one=api.schedule([entry]),a=choices.find(d=>d.id===entry.id).amount;
    let trial=step(one,one.start(),a.clock,41);
    trial=act(one,trial,'begin',{id:entry.id});
    trial=step(one,trial,a.clock,a.ticks);
    assert.equal(trial.due[0].at,a.ticks+41);
    trial=act(one,trial,'cancel',{id:entry.id});
    trial=step(one,trial,a.clock,a.ticks*3);
    assert.equal(trial.due.length,1);
  }
}

function local(api,data){
  stage='local';
  const staged=read('production-maps/intro.andnd'),source=JSON.parse(readSource('intro'));
  const area=A.read(staged),refs=readSource('introductory-review');
  const defs=JSON.parse(refs),rules=defs.rules;
  const owner=localService({source:read('stage7/interior/outcome.json'),staged,review:source,
    manifest:JSON.parse(read('production-maps/intro.json'))},JSON.parse(read('production-maps/landmarks.json')),
    '68061f65e1511289e778294969f107cef10eca5248a64634a606b43e8b0a4c2f',refs,
    '96d041ec20bc8c91737a70ecd669a881e2c1a477daa203607ab0a689ec1d2a59',
    readSource('introductory-boundaries'),
    'ff945bca178d51ab8c131e8e57f47a2c45f81d4ffef304e222a9ec88a2c000b5');
  const traits=()=>({small:false,trained:false,tools:false});
  const actors=['hero','ally'];
  let h,s,config;
  function use(action,proof={}){
    const cmd=h.issue(s,action,proof);
    s=h.send(s,cmd);
    assert.deepEqual(h.send(s,cmd),s);stats.retries++;stats.actions++;
  }
  function issue(verb,id){use({type:'reader',command:id?{verb,id}:{verb}})}
  function setup(lead,seed=0){
    config={play:'b'.repeat(24),seed,party:{hero:traits(),ally:traits()}};
    h=owner.open(config);s=h.begin();
    if(s.reader.actor!==lead)issue('switch');
    assert(!s.reader.grouped);
  }
  function reach(dest){
    const queue=[[s.reader.at[s.reader.actor],[]]],seen=new Set();
    for(const [from,steps] of queue){
      if(from===dest){for(const id of steps)issue('go',id);return}
      if(seen.has(from))continue;
      seen.add(from);
      for(const r of area.routes)if(!r.needs?.length){
        if(r.from===from)queue.push([r.to,steps.concat(r.id)]);
        if(r.to===from)queue.push([r.from,steps.concat(r.id)]);
      }
    }
    assert.fail();
  }
  function verify(){
    const cp=h.checkpoint(s),d=api.local(h,cp.text,cp.head);
    assert.equal(d.notifications,s.signals.length);
    assert.equal(d.changes,s.objects.filter(q=>q.change).length);
    for(const actor of actors){
      const report=d.view(actor);
      assert.equal(s.elapsed[actor],report.minutes);
      assert.equal(report.heard,s.signals.filter(v=>v.audience.includes(actor)).length);
      assert.equal(report.movedEffects,s.objects.filter(v=>v.owner===actor&&v.change).length);
    }
    deny(()=>d.view('other'));
    deny(()=>api.local(h,cp.text,'0'.repeat(64)));
    const fake=JSON.parse(cp.text);
    fake.projection='1'.repeat(64);
    const raw=A.canonical(fake);
    deny(()=>api.local(h,raw,digest(raw)));
    deny(()=>api.local(owner.open({...config,seed:config.seed+1}),cp.text,cp.head));
    h=owner.open(config);
    s=h.restore(cp);stats.restores++;
    assert.equal(api.local(h,cp.text,cp.head).receipt,d.receipt);
    return d;
  }
  const gate=area.routes.find(r=>r.id===rules.concealedRoute);
  const exit=area.routes.find(r=>r.id===rules.houseExit);
  const approach=exit.to===rules.boundary?exit.from:exit.to;
  const study=defs.actions.find(a=>a.method==='study');
  const signal=defs.actions.find(a=>a.method==='signal');
  const receiver=defs.objects.find(o=>o.id===rules.receiver);
  const ledger=loadLedger({staged,review:readSource('intro')});
  const tag=v=>digest(A.canonical(v));
  function join(){
    const cp=h.checkpoint(s),slot={area,play:s.reader,board:s.board,draft:''};
    const heads={reader:tag(slot),host:cp.head};
    const result=api.joint(h,ledger,cp,slot,heads.reader);
    return {result,heads,cp,slot};
  }
  function commit(j,verb,index){
    const request={actor:s.reader.actor,verb,receipt:j.result.receipt,...(index===undefined?{}:{index})};
    const cmd=j.result.command(request,j.heads);
    s=h.send(s,cmd);
    assert.deepEqual(h.send(s,cmd),s);stats.retries++;stats.actions++;
  }
  function closeJourney(lead,other){
    if(study.place===rules.inside)issue('go',gate.id);
    issue('switch');reach(s.reader.at[lead]);issue('switch');issue('group');
    const key=f=>source.events.find(e=>e.fact===f);
    const stop=source.events.find(e=>e.on==='finish'&&e.needs.every(f=>['talk','inspect'].includes(key(f)?.on)));
    for(const fact of stop.needs){
      if(s.reader.known[lead].includes(fact))continue;
      const e=key(fact);
      if(e.on==='talk'){
        reach(area.people.find(p=>p.id===e.person).at);issue('talk',e.person);
      }else{
        reach(e.at);use({type:'inspect',object:defs.events.find(r=>r.id===e.id).target});
      }
      assert(s.reader.known[lead].includes(fact));
    }
    const obj=defs.objects.find(q=>q.kind==='collection'&&q.place!==rules.inside);
    reach(obj.place);use({type:'carry',object:obj.id,part:0});
    use({type:'pass',object:obj.id,part:0});
    reach(approach);issue('go',exit.id);reach(stop.at);
    const first=join(),before=first.result.view(lead);
    assert.equal(before.minutes,2*rules.studyMinutes);
    assert.equal(first.result.view(other).movedEffects,1);
    const option=before.choices.find(c=>c.label===stop.label);
    commit(first,'propose',option.index);
    const waiting=join();
    assert.equal(waiting.result.phase,'decision');
    verify();
    const resumed=join();
    assert.equal(resumed.result.receipt,waiting.result.receipt);
    deny(()=>api.joint(h,ledger,first.cp,waiting.slot,waiting.heads.reader));
    deny(()=>api.joint(h,ledger,waiting.cp,first.slot,first.heads.reader));
    commit(resumed,'cancel');
    const cancelled=join();
    assert.deepEqual(cancelled.result.view(lead),before);
    commit(cancelled,'propose',option.index);
    const ready=join(),confirm={actor:lead,verb:'confirm',receipt:waiting.result.receipt};
    deny(()=>waiting.result.command(confirm,ready.heads));
    deny(()=>ready.result.command(confirm,ready.heads));
    commit(ready,'confirm');
    const closed=join();
    assert.equal(closed.result.phase,'closed');
    for(const who of actors){
      const old=first.result.view(who),last=closed.result.view(who);
      assert(last.observed&&!last.choices.length);
      for(const key of ['minutes','heard','movedEffects','known'])assert.deepEqual(last[key],old[key]);
    }
    deny(()=>commit(closed,'confirm'));
    verify();assert.equal(join().result.receipt,closed.result.receipt);
    stats.jointStops++;
  }
  assert.equal(data.local.action,study.id);
  for(const lead of actors){
    const other=actors.find(a=>a!==lead);
    stage='study';
    for(let seed=0;seed<64;seed++){
      setup(lead,seed);
      if(study.place!==rules.inside){reach(study.place);break}
      reach(gate.from);
      issue('check',rules.doorCase);issue('confirm');
      if(!s.reader.rolls.at(-1).success)continue;
      use({type:'door',operation:'pull'});use({type:'door',operation:'prop'},{supported:true});
      issue('go',gate.id);break;
    }
    assert.equal(s.reader.at[lead],study.place);
    const prepare={type:'procedure',case:study.id};
    const unspent=join();
    use(prepare);assert.equal(verify().actions,0);
    const held=join();
    assert.equal(held.result.phase,'procedure');
    assert.deepEqual(held.result.view(lead).choices,[]);
    deny(()=>commit(held,'confirm'));
    use({type:'cancel'});assert.equal(verify().actions,0);
    for(const face of [1,20]){
      use(prepare);
      deny(()=>h.send(s,h.issue(s,{type:'resolve'},{face:21})));
      deny(()=>h.send(s,h.issue(s,{type:'resolve'},{face,minutes:0})));
      use({type:'resolve'},{face});
      assert.equal(s.rolls.at(-1).success,face===20);
      const report=verify();
      assert.equal(report.actions,face===1?1:2);
      assert.equal(report.view(lead).minutes,report.actions*rules.studyMinutes);
      assert.equal(report.view(other).minutes,0);
      stats.charges++;
    }
    deny(()=>h.send(s,h.issue(s,prepare)));
    stage='joint';
    const paid=join();
    assert.equal(unspent.heads.reader,paid.heads.reader);
    assert.notEqual(unspent.heads.host,paid.heads.host);
    assert.notEqual(unspent.result.receipt,paid.result.receipt);
    assert.equal(unspent.result.view(lead).minutes,0);
    assert.equal(paid.result.view(lead).minutes,2*rules.studyMinutes);
    stats.splitHistories++;
    closeJourney(lead,other);
    stage='notices';
    for(const present of [true,false]){
      setup(lead);
      if(present){issue('switch');reach(receiver.place);issue('switch')}
      reach(signal.place);
      const before=verify();
      use({type:'procedure',case:signal.id});
      const after=verify();
      assert.equal(after.notifications,before.notifications+1);
      assert.equal(after.view(lead).heard,before.view(lead).heard);
      assert.equal(after.view(other).heard,before.view(other).heard+Number(present));
      stats.deliveries++;
      if(!present){issue('switch');reach(receiver.place);assert.equal(verify().view(other).heard,after.view(other).heard)}
    }
    stage='ownership';
    for(const obj of defs.objects.filter(o=>o.kind==='collection'&&o.place!==rules.inside)){
      setup(lead);
      issue('group');reach(obj.place);
      const parts=s.objects.filter(unit=>unit.id===obj.id);
      assert(parts.length>0);
      for(const {index:part} of parts){
        use({type:'carry',object:obj.id,part});
        use({type:'pass',object:obj.id,part});
      }
      reach(approach);
      assert.equal(verify().changes,0);
      issue('group');
      const notices=s.signals.length;
      issue('go',exit.id);
      assert.equal(verify().changes,0);
      assert.equal(s.signals.length,notices);
      issue('switch');
      issue('go',exit.id);
      const changed=verify();
      assert.equal(changed.view(other).movedEffects,parts.length);
      assert.equal(changed.view(lead).movedEffects,0);
      assert.equal(changed.changes,parts.length);stats.changes+=parts.length;
      issue('go',exit.id);issue('go',exit.id);
      const reopened=verify();
      assert.equal(reopened.changes,parts.length);
      assert.equal(reopened.notifications,1);
    }
  }
}
function run(){
  const raw=readSource('outcome-sources');
  const data=JSON.parse(raw),api=prepare(raw);
  deny(()=>prepare(raw+' '));
  deny(()=>prepare(JSON.stringify({...data,permissions:['activate']})));
  local(api,data);clocks(api,data);verdicts(api,data);
  console.log(JSON.stringify(stats));
}
try{run()}catch(e){
  const lines=String(e.stack).split('\n').flatMap(s=>s.match(/(?:outcome-review|regions-v2|introductory|area-play|record)\.(?:cjs|js):\d+/g)||[]);
  console.error('Offline outcome review stopped',stage,lines.join(' '));process.exitCode=1;
}
