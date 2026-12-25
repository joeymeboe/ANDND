'use strict';
// Only private, disposable checkpoint snapshots use the inherited pipe.
// No names, encounter labels, evidence values or scene data are printed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {digest,wire}=require('../../campaign/rules-expansion/record.cjs');
const {load}=require('../../campaign/production-source/actor-cast.cjs');
const directory=path.resolve(__dirname,'../../private/campaigns/production-source');
function read(name){
  const full=path.join(directory,name+'.json');
  for(const f of [path.resolve(directory,'../..'),path.dirname(directory),directory,full]){
    const s=fs.lstatSync(f);
    assert.equal(s.uid,process.getuid());assert(!(s.mode&0o077));
    assert(f===full?s.isFile()&&s.nlink===1:s.isDirectory());
  }
  return fs.readFileSync(full,'utf8');
}
function files(){return {cast:read('actor-cast-v1'),outcomes:read('outcome-program'),rules:read('rules')};}
const clone=structuredClone;
const stats={citations:0,encounters:0,seats:0,explicitParticipants:0,readerSpeakers:0,
  distinctCalls:0,alertSites:0,activationAlternatives:0,conditionalReveals:0,
  passed:0,failed:0,permanentMatches:0,pairOrders:0,
  denials:0,cancellations:0,retries:0,restores:0,interruptions:0,continued:0,liveChanges:0,eventReceipts:0};
function deny(f){assert.throws(f);stats.denials++;}
function sheet(id){
  return {id,level:1,scores:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:[],saves:[]};
}
function run(){
  const raw=files(),desk=load(raw),data=JSON.parse(raw.cast),events=JSON.parse(raw.outcomes);
  const {chain:{begin,attempt,release},watch,wake}=data;
  const samples=[];
  for(const field of ['outcomes','cast','rules'])deny(()=>load({...raw,[field]:raw[field]+' '}));
  for(const a of data.actors)for(const r of a.references){
    assert.deepEqual(desk.lookup(r),{identity:a.id,placement:null});
    for(const k of Object.keys(r))deny(()=>desk.lookup({...r,[k]:'other'}));
    stats.citations++;
  }
  function builder(){
    const scope={id:'cast',party:[sheet('one'),sheet('two'),sheet('nearby')],visits:[],signals:[]};
    function visit(place,present=['one','two','nearby']){
      const id='frame'+scope.visits.length;
      scope.visits.push({id,place,present});return id;
    }
    function signal(visit,verb,source,terms,actor='one'){
      const id='intent'+scope.signals.length;
      const x={id,visit,actor,verb,source,...terms};scope.signals.push(x);return x;
    }
    function start(){
      const api=desk.create(scope);
      let s=api.start();
      const command=(verb,rest={})=>({verb,revision:s.revision,request:'act'+s.revision,visit:s.current,...rest});
      const stamp=(c,q=null)=>({play:scope.id,revision:c.revision,visit:c.visit,signal:q});
      const issue=(c,q=null)=>{
        const saved=wire(s),proof=stamp(c,q);
        const next=api.send(s,c,proof);
        assert.equal(saved,wire(s));assert.equal(next.revision,s.revision+1);
        assert.deepEqual(api.send(next,c,proof),next);stats.retries++;
        s=next;
        return s.entries.at(-1).result;
      };
      const stage=visit=>issue(command('arrive',{visit}));
      const no=(cmd,q=null)=>deny(()=>api.send(s,cmd,stamp(cmd,q)));
      const offer=q=>command('offer',{signal:q.id,actor:q.actor});
      const reject=q=>no(offer(q),q);
      const state=()=>s;
      function cold(){
        const {text,head}=api.checkpoint(s);
        const fresh=desk.create(scope).restore(text,head);
        assert.deepEqual(s,fresh);stats.restores++;s=fresh;
        const changed={...s,completed:'other'};
        deny(()=>api.restore(wire(changed),digest(wire(changed))));
        deny(()=>desk.create({...scope,id:'other'}).restore(text,head));
      }
      function commit(q,faces){
        const before=clone(s);
        const cmd=offer(q);
        no(cmd,{...q,source:'other'});
        issue(cmd,q);
        const owner=api.view(s,q.actor);
        assert.equal(owner.pending,cmd.request);
        const unassigned=scope.visits.find(v=>v.id===s.current).present.find(x=>x!==q.actor);
        if(unassigned)assert.equal(api.view(s,unassigned).pending,null);
        no(command('arrive',{visit:scope.visits[s.index]?.id||s.current}));
        no(command('commit',{proposal:s.pending.proposal,actor:'other'}),q);
        cold();
        issue(command('cancel',{proposal:s.pending.proposal,actor:q.actor}));
        assert.deepEqual(s.members,before.members);assert.deepEqual(s.committed,before.committed);
        stats.cancellations++;
        issue(offer(q),q);
        const valid=command('commit',{proposal:s.pending.proposal,actor:q.actor,...(faces?{faces}:{})});
        no({...valid,proposal:'other'},q);no(valid,{...q,source:'other'});
        no({...valid,faces:faces?[0]:[]},q);
        const checkpoint=api.checkpoint(s);
        const reply=issue(valid,q);
        stats.interruptions++;
        samples.push({scope,checkpoint,command:valid,context:stamp(valid,q),expected:api.checkpoint(s).head});
        reject(q);
        cold();
        return reply;
      }
      function fault(q,k,value){
        const other=clone(scope);other.signals.find(x=>x.id===q.id)[k]=value;
        deny(()=>desk.create(other));
      }
      return {state,api,command,issue,no,stage,commit,reject,fault,cold};
    }
    return {scope,visit,signal,start};
  }
  // Each declared trigger creates its own cohort once. Return visits cannot
  // duplicate the group or silently attach an unsupported stat block.
  for(const x of data.encounters){
    const b=builder(),first=b.visit(x.at),back=b.visit(x.at);
    const q=b.signal(first,'encounter',x.id,{trigger:x.trigger});
    const repeat=b.signal(back,'encounter',x.id,{trigger:x.trigger});
    const t=b.start();
    t.fault(q,'trigger','other');t.fault(q,'source','other');
    t.fault(q,'count',1);t.fault(q,'actor','nobody');
    const other=clone(b.scope);other.visits[0].place=data.places.find(p=>p.id!==x.at).id;
    deny(()=>desk.create(other));
    t.reject(q);t.stage(first);t.reject(repeat);t.commit(q);
    const [group]=t.state().roles;
    const source=events.records[x.id].terms;
    assert.equal(group.cohort.length,source.count);
    assert.equal(new Set(group.cohort).size,source.count);
    if(source.participants.length)assert.deepEqual(group.cohort,source.participants);
    assert.equal(group.combat,false);assert.equal(group.resolution,null);
    stats.seats+=source.count;stats.explicitParticipants+=source.participants.length;
    t.stage(back);t.reject(repeat);t.cold();stats.encounters++;
  }
  for(const x of data.speakers){
    const b=builder(),first=b.visit(x.at),away=b.visit(begin.at),last=b.visit(x.at);
    const talk=b.signal(first,'contact',x.source,{speaker:x.actor});
    const repeat=b.signal(last,'contact',x.source,{speaker:x.actor});
    const next=b.signal(last,'contact',x.source,{speaker:x.actor},'two');
    const t=b.start();
    t.fault(talk,'speaker',x.other);
    t.stage(first);
    deny(()=>t.api.perspective(t.state(),x.other));
    const initial=t.api.perspective(t.state(),x.actor);
    assert.equal(Object.hasOwn(initial.traits,'unknown'),false);
    assert(initial.traits.believes);assert(initial.traits.stance);
    t.commit(talk);
    assert.deepEqual(t.api.view(t.state(),'one').responses,[x.message]);
    assert.deepEqual(t.api.view(t.state(),'two').responses,[]);
    t.stage(away);deny(()=>t.api.perspective(t.state(),x.actor));
    t.stage(last);t.reject(repeat);t.commit(next);
    assert.equal(t.api.perspective(t.state(),x.actor).observations.length,2);
    assert.deepEqual(t.api.view(t.state(),'nearby').responses,[]);
    assert.deepEqual(t.api.view(t.state(),'two').responses,[x.message]);
    stats.readerSpeakers++;stats.distinctCalls+=2;
  }
  for(const [first,second] of [watch.triggers,watch.triggers.slice().reverse()]){
    const b=builder();
    const x=b.signal(b.visit(first.at),'watch',watch.id,{guard:watch.guard,action:first.action});
    const y=b.signal(b.visit(second.at),'watch',watch.id,{guard:watch.guard,action:second.action});
    const back=b.signal(b.visit(first.at),'watch',watch.id,{guard:watch.guard,action:first.action});
    const t=b.start();
    t.fault(x,'guard','other');t.fault(x,'action',second.action);
    t.stage(x.visit);t.commit(x);t.stage(y.visit);t.commit(y);t.stage(back.visit);t.reject(back);
    const watcher=t.state().members.find(m=>m.id===watch.actor);
    assert.equal(watcher.location,null);assert.equal(watcher.observations.length,2);
    assert(watcher.alerts.every(v=>v.result===events.alert.investigate));
    const checked=t.api.crosscheck(t.state(),{hero:'one',ally:'two'});
    assert.equal(checked.count,2);stats.eventReceipts+=checked.count;
    stats.alertSites++;
  }
  function prerequisite(choice){
    const permits=[];
    function add(event,at,claims,data){
      permits.push({id:'permit'+permits.length,actor:'hero',audience:['hero'],event,at,
        source:events.records[event].source,testimony:claims.map(claim=>({claim,value:true})),data});
    }
    const {access,decision}=events;
    add(access.id,access.search,[...access.conditions,access.onceEnabled],{item:access.anyOf[0],custodian:'hero'});
    add(decision.id,decision.at,[decision.trigger],{});
    add(choice,decision.at,[events.records[choice].terms.trigger],{});
    const scope={play:'cast',permits};
    const controller=require('../../campaign/production-source/outcome-chain.cjs').review(raw.outcomes,raw.cast).open(scope);
    let state=controller.start();
    for(const p of permits)for(const verb of ['propose','confirm']){
      state=controller.send(state,{verb,permit:p.id,request:'program'+state.revision,revision:state.revision});
    }
    return {scope,state,head:controller.checkpoint(state).head};
  }
  for(const [i,trigger] of wake.alternatives.entries()){
    const b=builder();
    b.scope.party[0]=sheet('hero');
    const first=b.visit(wake.at,['hero','nearby']),second=b.visit(wake.at,['hero','nearby']);
    const opts={limit:wake.limit,recognition:wake.recognition,trigger};
    const canonical=events.records[wake.actor].terms.awakens[i];
    if(canonical!==trigger)opts.link=prerequisite(canonical);
    const x=b.signal(first,'wake',wake.actor,opts,'hero'),y=b.signal(second,'wake',wake.actor,opts,'hero');
    const t=b.start();t.fault(x,'limit','other');t.fault(x,'trigger','other');
    if(opts.link){
      t.fault(x,'link',null);
      t.fault(x,'link',{...opts.link,head:'0'.repeat(64)});
      t.fault(x,'link',prerequisite(events.quest.choices.find(k=>k!==canonical)));
      t.fault(x,'actor','nearby');
    }else t.fault(x,'link',null);
    t.fault(x,'recognition','wrong');t.stage(first);
    assert(!t.api.perspective(t.state(),wake.actor).traits.recognition);
    t.commit(x);t.stage(second);t.reject(y);
    assert.equal(t.api.perspective(t.state(),wake.actor).traits.recognition,wake.recognition);
    stats.activationAlternatives++;
  }
  for(const [order,trigger] of begin.anyOf.entries()){
    const b=builder(),first=b.visit(begin.at);
    const show=b.signal(first,'manifest',begin.id,{binding:begin.binding,trigger});
    const scene={},facts={},spec=attempt.dismiss;
    for(const req of spec.requires)(req.subject==='scene'?scene:facts)[req.key]=req.is;
    const pairs=begin.subjects.map((id,i)=>{
      const seat=i?'two':'one';
      return [b.signal(first,'attempt',attempt.id,{subject:id,trigger:attempt.trigger,control:attempt.control},seat),
        b.signal(first,'dismiss',attempt.id,{subject:id,action:spec.action,scene,facts},seat)];
    });
    const matches=(order?release.matches.slice().reverse():release.matches).map(row=>{
      const move={subject:row.subject,carry:row.carry,effect:events.matches.effect,custodian:'one'};
      const frame=b.visit(row.destination);
      return [b.signal(frame,'match',release.id,move),b.signal(frame,'match',release.id,move)];
    });
    const last=b.visit(begin.at);
    const again=b.signal(last,'manifest',begin.id,{binding:begin.binding,trigger});
    const t=b.start();
    t.fault(show,'trigger','wrong');t.fault(show,'binding','wrong');
    t.stage(first);
    for(const [a,d] of pairs){
      t.reject(a);t.reject(d);deny(()=>t.api.perspective(t.state(),a.subject));
      t.fault(a,'control','other');t.fault(a,'subject','wrong');
      for(const req of spec.requires){
        const label=req.subject==='scene'?'scene':'facts';
        t.fault(d,label,{...d[label],[req.key]:!req.is});
      }
    }
    t.commit(show);stats.conditionalReveals++;
    for(const [i,[a,d]] of pairs.entries()){
      t.reject(d);t.commit(a);
      const success=i===order,face=spec.dc-(success?0:1);
      const result=t.commit(d,[face]);
      assert.deepEqual(result,{total:face,success,applied:false});
      stats[success?'passed':'failed']++;
      assert.equal(t.state().attempts.find(x=>x.subject===d.subject).status,success?'dismissed':'unsuccessful');
      const perspective=t.api.perspective(t.state(),d.subject);
      assert(perspective.traits.belief);
      assert.equal(perspective.observations.length,3);
      assert.deepEqual(t.api.view(t.state(),'nearby').responses,[]);
    }
    for(const [i,[m,repeat]] of matches.entries()){
      t.fault(m,'subject',matches[1-i][0].subject);
      t.fault(m,'carry',matches[1-i][0].carry);
      t.fault(m,'custodian','two');
      t.fault(m,'effect','other');
      t.stage(m.visit);t.commit(m);t.reject(repeat);
      assert.equal(t.state().members.filter(v=>v.retired).length,i+1);
      assert.equal(t.state().completed,i?events.matches.whenBoth:null);
      stats.permanentMatches++;
    }
    t.stage(last);t.reject(again);t.cold();
    for(const subject of begin.subjects)deny(()=>t.api.perspective(t.state(),subject));
    const checked=t.api.crosscheck(t.state(),{hero:'one',ally:'two'});
    assert.equal(checked.count,5);stats.eventReceipts+=checked.count;
    deny(()=>t.api.crosscheck(t.state(),{hero:'one',ally:'nearby'}));
    stats.pairOrders++;
  }
  if(process.argv[2]==='--produce'){
    const pipe=Number(process.argv[3]);
    assert(pipe>=3&&fs.fstatSync(pipe).isFIFO());fs.writeFileSync(pipe,wire({stats,samples}));
  }else console.log(wire(stats));
}
function verify(){
  const {samples,stats:result}=JSON.parse(fs.readFileSync(0,'utf8'));
  const desk=load(files());
  for(const q of samples){
    const api=desk.create(q.scope);
    const prior=api.restore(q.checkpoint.text,q.checkpoint.head);
    const next=api.send(prior,q.command,q.context);
    assert.equal(api.checkpoint(next).head,q.expected);
    assert.deepEqual(api.send(next,q.command,q.context),next);
    result.continued++;
  }
  assert.equal(result.continued,result.interruptions);
  console.log(wire(result));
}
try{if(process.argv[2]==='--verify')verify();else run();}
catch(e){
  const lines=String(e.stack).split('\n').flatMap(k=>k.match(/(?:actor-cast|record|decisions)\.cjs:\d+/g)||[]);
  console.error('Actor check failed.',lines.slice(0,5).join(' '));process.exitCode=1;
}
