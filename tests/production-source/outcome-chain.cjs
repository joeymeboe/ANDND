'use strict';
// Sealed local declarations and synthetic reviewer attestations only. No
// player speech, physical travel, faked production predicates or live worlds.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {review}=require('../../campaign/production-source/outcome-chain.cjs');
const {fingerprint,digest}=require('../../campaign/rules-expansion/record.cjs');
function read(name){
  const root=path.resolve(__dirname,'../../private'),target=path.join(root,'campaigns','production-source',name+'.json');
  for(let p=target;;p=path.dirname(p)){
    const s=fs.lstatSync(p);
    assert(s.uid===process.getuid()&&!(s.mode&0o077));
    assert(p===target?s.isFile()&&s.nlink===1:s.isDirectory());
    if(p===root)break;
  }
  return fs.readFileSync(target,'utf8');
}
let stage='source';
const stats={events:0,durationPairs:0,instants:0,cancellations:0,interrupted:0,retries:0,refusals:0,
  stale:0,reviewed:0,matchedOrders:0,sharedChanges:0,paths:0,competing:0,receipts:0,
  restores:0,memberReads:0,awarenessReads:0,cues:0,permissions:0};
const deny=f=>{assert.throws(f);stats.refusals++};
function run(){
  const raw=read('outcome-program'),actors=read('actor-cast-v1');
  const api=review(raw,actors),p=JSON.parse(raw),cast=JSON.parse(actors);
  const {delayed:d,presence,attempt,matches,stages,alert,quest,decision,complete,access,records}=p;
  deny(()=>review(raw+' ',actors));deny(()=>review(raw,actors+' '));
  const eventIds=new Set(),all=['hero','ally'];
  function plan(actor='hero',shared=false){
    const permits=[];
    function add(event,at,conditions,data={},listener=actor){
      const id='permit'+permits.length;
      permits.push({id,event,source:records[event].source,at,actor:listener,audience:shared?all:[listener],
        data,testimony:conditions.map(claim=>({claim,value:true}))});
      return id;
    }
    function clock(delay,duration){return add(d.id,null,[d.trigger,d.scope],{delay,duration})}
    const appear=term=>add(presence.id,presence.at,[term,presence.binding],{clause:term});
    const intent=subject=>add(attempt.id,attempt.at,[attempt.trigger],{subject});
    const settle=triple=>add(matches.id,triple.destination,[fingerprint(triple)],
      {subject:triple.subject,carry:triple.carry,custodian:actor});
    const warn=pair=>add(alert.id,pair.at,[alert.guard,pair.action],{cue:pair.action});
    const phase=item=>add(access.id,access.search,[...access.conditions,access.onceEnabled],{item,custodian:actor});
    const select=()=>add(decision.id,decision.at,[decision.trigger]);
    const pick=(event,listener)=>add(event,decision.at,[records[event].terms.trigger],{},listener);
    const finish=()=>add(complete.id,complete.destination,[...complete.requires,complete.scope,quest.policy]);
    const cue=loc=>add(stages.id,loc,[]);
    const config={play:'review',permits};
    function open(){
      const log=api.open(config);
      const cp=s=>log.checkpoint(s);
      function advance(s,verb,args){
        const c={verb,request:'step'+s.revision,revision:s.revision,...args};
        const next=log.send(s,c);
        assert.deepEqual(log.send(next,c),next);stats.retries++;
        if(verb==='confirm'){
          eventIds.add(permits.find(x=>x.id===args.permit).event);
          stats.reviewed++;
        }
        return next;
      }
      const action=(s,permit)=>advance(s,'propose',{permit});
      const ok=(s,permit)=>advance(action(s,permit),'confirm',{permit});
      const tick=(s,ticks)=>advance(s,'advance',{ticks});
      function cold(s){
        const a=cp(s),reader=review(raw,actors).open(config),resumed=reader.restore(a.text,a.head);
        assert.deepEqual(resumed,s);
        assert.deepEqual(reader.summary(resumed),log.summary(s));
        stats.restores++;
        return resumed;
      }
      function interrupt(s,permit){
        const proposal=cold(action(s,permit));
        assert.deepEqual(proposal.effects,s.effects);
        assert.deepEqual(proposal.witnesses,s.witnesses);
        assert.equal(proposal.progress,s.progress);
        assert.equal(proposal.clock,s.clock);
        assert.equal(proposal.timer?.stage,s.timer?.stage);
        deny(()=>tick(proposal,1));
        deny(()=>action(proposal,permit));
        const cancelled=advance(proposal,'cancel',{permit});
        assert.deepEqual(log.summary(cancelled),log.summary(s));stats.cancellations++;
        const again=cold(action(cancelled,permit));
        deny(()=>log.send(again,{verb:'confirm',request:'stale',revision:proposal.revision,permit}));
        stats.stale++;
        const result=cold(advance(again,'confirm',{permit}));
        deny(()=>action(result,permit));
        stats.interrupted++;
        return result;
      }
      function altered(s){
        const point=cp(s);
        deny(()=>log.restore(point.text,'0'.repeat(64)));
        deny(()=>api.open({...config,play:'stale'}).restore(point.text,point.head));
        const tamper=JSON.parse(point.text);tamper.witnesses.ally.push('altered');
        const text=JSON.stringify(tamper);
        deny(()=>log.restore(text,digest(text)));
        deny(()=>log.send(s,{request:'fake',verb:'end',revision:s.revision,permit:permits[0].id}));
      }
      return {log,advance,action,ok,tick,cold,interrupt,altered};
    }
    return {clock,appear,intent,settle,warn,phase,select,pick,finish,cue,open,config};
  }
  function sums(die){
    const table=new Map();
    const dfs=(faces,total)=>{
      if(faces.length===die.number){if(!table.has(total))table.set(total,faces);return}
      for(let n=1;n<=die.sides;n++)dfs([...faces,n],total+n);
    };
    dfs([],0);return table;
  }
  const starts=sums(d.delayDays),lengths=sums(d.durationHours);
  stage='elapsed';
  for(const [days,delay] of starts)for(const [hours,duration] of lengths){
    const draft=plan();
    const timer=draft.clock(delay,duration),another=draft.clock(delay,duration);
    const {log,ok,tick,action,cold}=draft.open();
    const due=days*86400,stop=due+3600*hours;
    deny(()=>tick(log.start(),1));
    const s=ok(log.start(),timer);
    deny(()=>action(s,another));
    assert.equal(s.timer.due,due);assert.equal(s.timer.end,stop);
    let before=cold(tick(s,due-1));
    assert.equal(before.timer.stage,'waiting');
    const started=tick(before,1);
    assert.equal(started.timer.stage,'interval');
    const last=cold(tick(started,stop-due-1));
    assert.deepEqual(last.effects,[]);
    const done=cold(tick(last,1)),one=tick(s,stop),late=tick(s,stop+86400*31);
    assert.deepEqual(one.history,done.history);assert.deepEqual(done.history,late.history);
    assert.equal(done.timer.stage,'elapsed');
    assert.deepEqual(done.history.map(h=>h.at),[0,due,stop]);
    assert.deepEqual(done.effects.map(e=>e.claim),d.restores);
    assert(!done.effects.some(e=>d.excludes.includes(e.claim)));
    assert.deepEqual(one.effects,done.effects);assert.deepEqual(done.effects,late.effects);
    assert.deepEqual(done.witnesses,s.witnesses);
    deny(()=>tick(done,1));stats.durationPairs++;stats.instants+=4;
  }
  stage='admission';
  {
    const y=plan();
    y.clock(starts.values().next().value,lengths.values().next().value);
    y.appear(presence.anyOf[0]);y.intent(attempt.attemptBy[0]);y.settle(matches.matches[0]);
    y.warn(alert.triggers[0]);y.phase(access.anyOf[0]);y.select();
    for(const alt of quest.choices)y.pick(alt);
    y.finish();y.cue(stages.stages[0].at);
    const config=y.config;
    const denyRow=row=>deny(()=>api.open({play:'test',permits:[row]}));
    for(const r of config.permits){
      for(const changes of [{source:'wrong'},{actor:'other'},{audience:[]},{audience:['hero','hero']},
            {at:'stale'},{event:[r.event]},{proof:true},{testimony:[{claim:'none',value:true}]}])
        denyRow({...r,...changes});
      for(const t of r.testimony)for(const value of [false,null,'true']){
        const testimony=r.testimony.map(x=>x===t?{...t,value}:x);
        denyRow({...r,testimony});
      }
      if(r.testimony.length)denyRow({...r,testimony:r.testimony.slice(1)});
      for(const key of Object.keys(r.data))denyRow({...r,data:{...r.data,[key]:'other'}});
      deny(()=>api.open({play:'test',permits:[r,r]}));
    }
    const first=config.permits[0];
    for(const [name,n] of [['delay',d.delayDays.sides+1],['duration',d.durationHours.sides+1]])
      for(const wrong of [0,1.5,true,n]){
        const data=structuredClone(first.data);data[name][0]=wrong;denyRow({...first,data});
      }
    const {log,interrupt,tick,altered}=y.open();
    const s=interrupt(log.start(),first.id);
    for(const wrong of [0,-1,true,1.5,1e10+1])deny(()=>tick(s,wrong));
    deny(()=>log.send(s,{request:'extra',revision:s.revision,verb:'advance',ticks:1,force:true}));
    altered(s);
  }
  stage='people';
  for(const actor of all)for(const clause of presence.anyOf)for(const reverse of [false,true]){
    const y=plan(actor);
    const first=y.appear(clause),second=y.appear(clause);
    const pair=[...matches.matches];if(reverse)pair.reverse();
    const [a,b]=pair;
    const intent=y.intent(a.subject),late=y.intent(a.subject);
    const personal=y.settle(a),duplicate=y.settle(a),both=y.settle(b);
    const visits=alert.triggers.map(y.warn);
    if(reverse)visits.reverse();
    const {log,action,ok,interrupt,altered}=y.open();
    deny(()=>action(log.start(),intent));
    let s=interrupt(log.start(),first);deny(()=>action(s,second));
    s=ok(s,intent);
    assert(!s.released.length);
    s=interrupt(s,personal);
    assert.deepEqual(s.released,[a.subject]);
    deny(()=>action(s,duplicate));deny(()=>action(s,late));
    assert(!s.effects.some(x=>x.claim===matches.whenBoth));
    s=interrupt(s,both);
    assert.deepEqual(s.released,[a.subject,b.subject]);
    assert.equal(s.effects.filter(x=>x.claim===matches.whenBoth).length,1);
    let count=0;
    for(const v of visits){
      s=interrupt(s,v);
      assert.equal(log.person(s,alert.subject).awareness.length,++count);
      stats.sharedChanges++;
    }
    for(const npc of cast.actors){
      const view=log.person(s,npc.id);
      assert.equal(view.member,p.memberships.find(m=>m.subject===npc.id)?.membership??null);
      assert.equal(view.awareness.length,npc.id===alert.subject?visits.length:0);
      stats.memberReads++;
    }
    deny(()=>log.person(s,p.memberships[0].membership));
    assert.deepEqual(log.witness(s,all.find(n=>n!==actor)),[]);
    assert.equal(log.witness(s,actor).length,s.used.length);stats.matchedOrders++;altered(s);
  }
  stage='quest';
  for(const actor of all)for(const shared of [false,true])for(const item of access.anyOf)for(const option of quest.choices){
    const other=all.find(v=>v!==actor);
    const y=plan(actor,shared);
    const timer=y.clock(starts.values().next().value,lengths.values().next().value);
    const begin=y.phase(item),decisionId=y.select(),finish=y.finish(),branch=y.pick(option);
    const otherBranch=y.pick(quest.choices.find(q=>q!==option)),switched=y.pick(option,other);
    const sounds=stages.stages.map(t=>y.cue(t.at));
    const stale=y.cue(stages.stages[0].at),later=y.phase(item);
    const {log,action,ok,tick,cold,interrupt,altered}=y.open();
    let s=log.start();
    deny(()=>action(s,decisionId));deny(()=>action(s,branch));deny(()=>action(s,finish));
    s=ok(s,timer);s=interrupt(s,begin);
    assert.equal(log.summary(s).stage,'access');
    assert.equal(log.summary(s).milestone,quest.onAccessLevel);
    for(const [i,cue] of sounds.entries()){
      s=ok(s,cue);
      assert.equal(s.effects.at(-1).claim,stages.stages[i].sound);
      stats.cues++;
    }
    deny(()=>action(s,later));deny(()=>action(s,finish));deny(()=>action(s,branch));
    s=interrupt(s,decisionId);
    deny(()=>action(s,switched));deny(()=>action(s,stale));
    const origin=cold(s),first=ok(origin,branch),second=ok(origin,otherBranch);
    assert.notEqual(first.choice,second.choice);
    assert.notDeepEqual(first.effects,second.effects);
    assert.equal(first.owner,actor);assert.equal(second.owner,actor);stats.competing++;
    deny(()=>action(first,otherBranch));deny(()=>action(second,branch));
    s=interrupt(s,branch);
    assert.deepEqual(s.effects.slice(sounds.length).map(e=>e.claim),records[option].terms.effects);
    for(const npc of cast.actors){
      assert.equal(log.person(s,npc.id).awareness.length,Number(npc.id===records[option].terms.awareness));
      stats.awarenessReads++;
    }
    const ended=interrupt(s,finish);
    assert.equal(ended.choice,option);
    assert.equal(log.summary(ended).completed,true);
    assert.equal(log.summary(ended).campaignEnded,false);
    assert.equal(log.summary(ended).milestone,quest.onEscapeLevel);
    assert.deepEqual(log.summary(ended).permissions,[]);
    assert.equal(log.witness(ended,actor).length,ended.used.length);
    assert.equal(log.witness(ended,other).length,shared?ended.used.length:0);
    stats.receipts+=ended.used.length;
    deny(()=>log.witness(ended,'other'));
    deny(()=>action(ended,later));
    const elapsed=cold(tick(ended,ended.timer.end));
    assert.equal(elapsed.choice,ended.choice);
    assert.equal(log.summary(elapsed).completed,true);
    assert.deepEqual(elapsed.witnesses,ended.witnesses);
    assert.equal(elapsed.effects.length,ended.effects.length+d.restores.length);
    altered(ended);stats.paths++;
  }
  stats.events=eventIds.size;
  assert.equal(stats.events,11);assert.equal(stats.durationPairs,110);assert.equal(stats.paths,16);
  console.log('PASS',JSON.stringify(stats));
  console.log('LIMIT synthetic condition and presence evidence, fixed reviewer grants, no physical travel, campaign ending, live state or permission.');
}
try{run()}catch(e){
  const lines=String(e.stack).split('\n').flatMap(s=>s.match(/(?:outcome-chain|record)\.cjs:\d+/g)||[]);
  console.error('Offline outcome chain stopped',stage,lines.join(' '));process.exitCode=1;
}
