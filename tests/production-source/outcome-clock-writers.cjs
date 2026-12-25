'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {Area:A,AreaStore:V,AreaPlay:P,Characters:C,Square:S}=require('../../campaign/game-runtime.cjs');
const {memory,engage}=require('../../campaign/autoplay-linked.cjs');
const {compile}=require('../../campaign/expedition.cjs');
const {journal}=require('../shared-session-fixture.cjs');
const sample=require('../../campaign/expedition-example.cjs');
const {review}=require('../../campaign/production-source/outcome-chain.cjs');
const W=require('../../campaign/production-source/outcome-clock-writers.cjs');
const hash=v=>A.hash(A.canonical(v));
const stats={traceChecks:0,refusals:0,contrasts:0,oneShotComparisons:0,tieChecks:0,calendarHolds:0,
  numeric:0,symbolic:0,writers:0,legacyTicks:0,durations:0,permissions:0,liveCalls:0,journeyComparisons:0};
function deny(fn){assert.throws(fn);stats.refusals++}
const project=slot=>W.area(slot,slot.area.digest,hash(slot));
function areaRun(area,partyBuild){
  const disk=memory();
  let v=V.open(disk);
  const play=P.create(area,{seed:7,play:'a'.repeat(24),rng:2,partyBuild});
  v.commit(V.add(v.data,{area,play,draft:'',board:null}));
  return {get slot(){return v.current},get board(){return v.current.board},read(){return project(v.current)},
    begin(){
      const board=S.create(area.encounter.map,7,partyBuild.cls,partyBuild);
      v.commit(V.update(v.data,{...v.current,board},'board'));
    },
    leave(){v.commit({...v.data,mode:'read'})},
    send(x){
      if(x.kind){
        const b=S.step(area.encounter.map,this.board,{...x,revision:this.board.revision});
        v.commit(V.update(v.data,V.advanceBoard(this.slot,b),'board'));return;
      }
      const c=P.request(area,v.current.play,x);
      v.send(c);const h=hash(v.current);v.send(c);assert.equal(hash(v.current),h);
    },cold(){v=V.open(disk);assert(!v.recovered)}};
}
function run(){
  const {parts,scope,expected}=JSON.parse(fs.readFileSync(0,'utf8'));
  const compare=W.comparisons(parts,scope);
  stats.symbolic=expected.filter(x=>x.unit==='anchor').length;
  stats.durations=expected.length-stats.symbolic;
  stats.calendarHolds=expected.filter(x=>!['round','second'].includes(x.unit)).length;
  stats.numeric=expected.length-stats.calendarHolds;
  for(const k of ['base','extension','comparison'])deny(()=>W.comparisons({...parts,[k]:parts[k]+' '},scope));
  deny(()=>W.comparisons(parts,{...scope,revision:'stale'}));
  const pair=rows=>W.comparisons(parts,{...scope,rows});
  const x=scope.rows[0];
  for(const m of [{unit:'wrong'},{region:'wrong'},{id:'wrong'},{ticks:1}])deny(()=>pair([{...x,...m}]));
  deny(()=>pair([x,x]));
  for(const r of scope.rows.filter(v=>v.faces)){
    deny(()=>pair([{...r,faces:[]}]));
    deny(()=>pair([{...r,faces:r.faces.map(()=>0)}]));
  }
  const late=JSON.parse(parts.comparison).rows;
  for(const [id,r] of Object.entries(late))if(['alias','held'].includes(r.kind))
    deny(()=>pair([{id,region:r.region,unit:r.unit}]));
  function test(start,end,second,round){
    const result=compare(start,end);
    assert.deepEqual(result.permissions,[]);
    const check=expected.map(({unit,ticks})=>{
      const n={second,round}[unit];
      return {unit,position:n==null?null:Math.sign(n-ticks)};
    });
    assert.deepEqual(result.results,check);
    assert.equal(result.results.length,129);
    stats.contrasts+=result.results.length;stats.traceChecks++;
    return result;
  }
  const watch=require('../../campaign/regional-watch.cjs');
  const a=areaRun(watch,{...C.defaults('wizard'),name:'Rowan'});
  const read=()=>project(a.slot);
  const start=read();
  const act=(verb,id)=>a.send(id?{verb,id}:{verb});
  act('group');act('inspect','north.watch');act('take','north.ticket');act('go','north.climb');
  act('go','link.2');test(start,read(),0,0);act('cancel');test(start,read(),0,0);
  act('go','link.2');act('confirm');act('go','south.path');
  const paid=read();test(start,paid,45,0);
  a.begin();a.send({kind:'wait'});const waiting=read();test(start,waiting,45,0);
  deny(()=>compare(waiting,paid));a.send({kind:'join'});
  assert.equal(engage(a),'victory');test(start,read(),51,1);
  const move=id=>{a.send({kind:'passage',id});if(a.board.walk)a.send({kind:'finish'})};
  move('enter');a.send({kind:'take'});if(a.board.walk)a.send({kind:'finish'});
  move('ascend');assert.equal(engage(a),'victory');
  move('descend');move('leave');a.leave();
  const battle=read();test(start,battle,57,2);test(paid,battle,12,2);
  assert.deepEqual(battle.steps.filter(v=>v.source==='combat').map(v=>v.cost),[6,6]);
  act('camp','short');act('cancel');test(start,read(),57,2);
  act('camp','long');act('confirm');const interrupted=read();
  test(start,interrupted,60,2);assert(interrupted.steps.at(-1).paused);
  assert.equal(interrupted.steps.at(-1).events.length,2);stats.tieChecks++;
  const time=Date.now;
  try{
    Date.now=()=>time()+31*86400000;a.cold();
    P.view(watch,a.slot.play);assert.deepEqual(read(),interrupted);
  }finally{Date.now=time}
  const copy=structuredClone(a.slot),fork=V.open(memory());
  fork.commit(V.add(fork.data,copy));
  fork.send(P.request(watch,copy.play,{verb:'breakCamp',id:'long'}));
  const cancelled=project(fork.current);test(interrupted,cancelled,0,0);
  act('resumeCamp','long');test(battle,read(),28800,0);
  act('go','link.1');act('confirm');const final=read();test(start,final,28977,2);
  deny(()=>compare(cancelled,final));deny(()=>compare(final,interrupted));deny(()=>compare(start,{...final}));
  deny(()=>W.area(copy,watch.digest,final.head));deny(()=>W.area(copy,'wrong',hash(copy)));
  for(const mutate of [v=>v.play.elapsed++,v=>v.play.battleSeconds++,v=>v.board.history.pop(),
                       v=>v.play.trip.left++,v=>v.play.scheduled.reverse()]){
    const bad=structuredClone(copy);mutate(bad);deny(()=>project(bad));
  }
  stats.writers++;
  // Never infer rounds from a duration, or grant time to an unverified
  // historical envelope. A different journal is a different proof chain.
  const j=journal(),e0=j.trace();
  j.step();test(e0,j.trace(),1,null);
  j.short();const whole=j.trace();test(e0,whole,3601,null);
  deny(()=>compare(start,whole));deny(()=>compare(whole,e0));
  deny(()=>W.shared(j.rows,e0.head));
  const forged=structuredClone(j.rows);forged.at(-1).state.play.clock++;
  deny(()=>W.shared(forged,whole.head));
  deny(()=>W.expedition(sample,compile(sample).world,'{}',whole.head));
  j.f.resume();assert.deepEqual(j.trace(),whole);
  stats.writers++;
  // An explicit wait belongs to the legacy tick domain only.
  const doc=A.copy(A.read(fs.readFileSync(require.resolve('../../game/ferry.json'),'utf8')));
  delete doc.digest;
  doc.clock.limit=7;
  doc.clock.schedule=['wave','gull'].map(id=>({id,at:1,interval:2,until:5,
    text:'Sound '+id,cancelOn:id==='wave'?'fact.signal':null}));
  function waitRun(reversed,small,intervene){
    const body=structuredClone(doc);if(reversed)body.clock.schedule.reverse();
    const r=areaRun(A.read(A.pack(body))),zero=r.read();
    const wait=amount=>r.send({verb:'advance',amount});
    wait(1);
    if(intervene){
      r.send({verb:'take',id:'item.token'});r.send({verb:'show',id:'event.show'});
    }
    r.cold();
    if(small)for(let i=0;i<6;i++)wait(1);else wait(6);
    const out=r.read();test(zero,out,null,null);
    assert.equal(out.time,7);assert.equal(out.domain,'tick');
    const sequence=out.steps.flatMap(step=>step.events);
    assert.equal(sequence.length,intervene?4:6);
    assert.deepEqual(out.steps.flatMap(step=>step.cancelled),intervene?[hash('wave')]:[]);
    for(const source of ['gull','wave']){
      const issued=sequence.filter(v=>v.source===hash(source)).map(v=>v.index);
      assert.deepEqual(issued,source==='wave'&&intervene?[1]:[1,2,3]);
    }
    assert.deepEqual(sequence.slice(0,2).map(e=>e.source),['gull','wave'].map(hash));
    stats.tieChecks++;stats.legacyTicks+=out.time;
    return {sequence,zero,out};
  }
  let tickStart;
  for(const cancel of [false,true]){
    const large=waitRun(false,false,cancel),small=waitRun(true,true,cancel);
    assert.deepEqual(large.sequence,small.sequence);
    tickStart=large.zero;
  }
  for(const patch of [{interval:0},{interval:-1},{until:0},{until:Infinity},{at:0},
                      {trigger:'unknown'},{id:'gull'},{cancelOn:'unknown'}]){
    const body=structuredClone(doc);Object.assign(body.clock.schedule[0],patch);deny(()=>A.pack(body));
  }
  // Replay one existing source declaration from a reviewer-confirmed permit.
  // Use the public expedition writer to reach each boundary with exact,
  // uninterrupted rests. No seconds are supplied to the monitor itself.
  const p=JSON.parse(parts.program),d=p.delayed;
  const permit={id:'scheduled',actor:'hero',audience:['hero'],at:null,event:d.id,
    source:p.records[d.id].source,testimony:[d.trigger,d.scope].map(claim=>({claim,value:true})),
    data:{delay:Array(d.delayDays.number).fill(1),duration:Array(d.durationHours.number).fill(1)}};
  const config={play:'disposable',permits:[permit]},api=review(parts.program,parts.actors).open(config);
  for(const testimony of [[],permit.testimony.slice(0,1),permit.testimony.map(r=>({...r,value:false}))])
    deny(()=>review(parts.program,parts.actors).open({...config,permits:[{...permit,testimony}]}));
  function issue(state,verb){
    return api.send(state,{verb,request:'trial'+state.revision,revision:state.revision,permit:permit.id});
  }
  const offered=issue(api.start(),'propose'),confirmed=api.checkpoint(issue(offered,'confirm'));
  const active=journal({play:'d'.repeat(32)});
  const origin=active.trace();
  const observe=W.monitor(parts,config,confirmed,origin);
  deny(()=>W.monitor(parts,config,api.checkpoint(offered),origin));
  deny(()=>W.monitor(parts,config,api.checkpoint(issue(offered,'cancel')),origin));
  deny(()=>W.monitor(parts,config,confirmed,tickStart));
  deny(()=>W.monitor(parts,config,{...confirmed,head:'wrong'},origin));
  deny(()=>observe(whole));deny(()=>observe({...origin}));
  const due=d.delayDays.number*24,end=due+d.durationHours.number;

  for(let hour=0;hour<=end+1;hour++){
    if(hour)active.short();
    if(![0,due-1,due,end-1,end,end+1].includes(hour))continue;
    const clock=active.trace(),out=observe(clock);
    assert.equal(out.active,hour>=due);assert.equal(out.elapsed,hour>=end);
    assert.equal(out.claims,hour>=end?d.restores.length:0);assert.deepEqual(out.permissions,[]);
    active.f.resume();assert.deepEqual(out,observe(active.trace()));
    stats.oneShotComparisons++;
  }
  // The synthetic route length and test stops are derived in memory only.
  // Its actual writer owns the elapsed time. The monitor never receives a
  // requested duration, extra tick, inferred precedence or delivery grant.
  function crossing(stops,reverse){
    const copy=A.copy(watch);delete copy.digest;
    const first=due*3600,last=end*3600;
    const leg=copy.journey.legs.find(v=>v.route==='link.1');
    leg.amount=last+1;leg.unit='second';
    const instants=[first-1,first,first+1,last-1,last,last+1];
    copy.journey.events=instants.map((at,i)=>event('mark-'+i,at,stops));
    copy.journey.events.push(event('same-time',first,false));
    if(reverse)copy.journey.events.reverse();
    const area=A.read(A.pack(copy)),v=areaRun(area);
    v.send({verb:'group'});v.send({verb:'inspect',id:'north.watch'});
    const origin=v.read(),sample=W.monitor(parts,config,confirmed,origin);
    v.send({verb:'go',id:'link.1'});v.send({verb:'cancel'});
    assert(!sample(v.read()).active);
    v.send({verb:'go',id:'link.1'});v.send({verb:'confirm'});
    for(const at of stops?instants:[last+1]){
      const atStop=v.read();
      assert.equal(atStop.time,at);
      assert.equal(atStop.steps.at(-1).paused,at<=last);
      const status=sample(atStop);
      assert.equal(status.active,at>=first);
      assert.equal(status.elapsed,at>=last);
      assert.equal(status.claims,at>=last?d.restores.length:0);
      v.cold();assert.deepEqual(status,sample(v.read()));
      test(origin,atStop,at,0);
      stats.journeyComparisons++;
      if(at<=last)v.send({verb:'resume',id:'link.1'});
    }
    const out=v.read();
    return {events:out.steps.flatMap(q=>q.events),time:out.time,claims:sample(out).claims};
  }
  const split=crossing(true,false);
  assert.deepEqual(split,crossing(true,true));
  assert.deepEqual(split,crossing(false,false));
  console.log(JSON.stringify(stats));
}
if(process.argv.includes('--synthetic')){
  const result=require('./shared-clock-test.cjs').exercise();
  const spec={...sample,events:[]},g=compile(spec);
  deny(()=>W.expedition(spec,g.world,'{}','stale'));
  deny(()=>W.expedition(spec,'wrong','{}','stale'));
  console.log('Public session traces, prefix identity, stale heads and calendar holds passed.',result);
}else try{run()}catch(e){
  console.error(String(e.stack).match(/outcome-clock-writers\.cjs:\d+/g));
  process.exitCode=1;
}
