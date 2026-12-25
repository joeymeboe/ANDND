'use strict';
// Compare current packed reader decisions and grouped publication against
// independent desktop history. Never execute a historical movement runtime.
const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {compileFunction}=require('node:vm');
const load=id=>require('../campaign/'+id+'.cjs');
const {digest,hash}=load('offline/sync/common'),bundle=load('offline/runtime/bundle');
const pack=load('offline/pack/index').compile(),{generation}=pack.manifest;
const dm=load('dm-house43').open(),reference=load('offline/sync/engine').bind(dm,generation);
const K=load('game-runtime').Characters.house43.creator;
const draft=K.party(K.adjust({...K.defaults('fighter'),origin:'Elf'}),K.defaults('wizard'));
const play='e'.repeat(32),width=320,options={graphics:true,orbit:2,rolls:true,routine:true};
const clone=x=>JSON.parse(JSON.stringify(x));
const seal=local=>{
  const data={play,local,base:null,queue:[],offset:0,part:null,seen:[],reports:[],backups:[],conflict:null};
  return JSON.stringify({data,seal:digest(data)});
};
const forRoom=(state,destination)=>dm.scene(state).actions.find(a=>a.op==='go'&&a.destination===destination);
function journey(){
  const first=reference.entry(null,{op:'new',play,width,draft,operation:'1'.repeat(32),seed:42}).next;
  let state=first.snapshot.state;
  const act=a=>{assert(a,'No current offer');state=dm.choose(state,{head:dm.head(state),id:a.id})};
  function cross(a){
    act(a);
    if(state.play.pending)act(dm.view(state).actions.find(a=>a.verb==='confirm'));
  }
  for(let i=0;i<4&&!forRoom(state,'den');i++)
    cross(dm.view(state).actions.find(a=>a.verb==='go'&&a.label.startsWith('Go')));
  const hall=dm.scene(state).place;
  cross(forRoom(state,'den'));
  const start=dm.scene(state).position;
  const neighbor=dm.scene(state).actions.find(a=>a.op==='step').target;
  const step=(s,i)=>dm.scene(s).actions.find(a=>a.op==='step'&&String(a.target)===String(i%2?start:neighbor));
  // Every step supplies its own effect. Rebuild the initial long record
  // once using the unchanged desktop rules, then use normal sync.entry.
  for(let i=0;i<1024;i++)act(step(state,i));
  const effects=load('session-effects43').bind({play,edition:dm.revision,rules:dm.rules},h=>dm.resolve(state,h));
  const snapshot={...first.snapshot,state,head:dm.head(state),effects:effects.rebuild(dm.steps(state))};
  const cp=reference.wrap(play,{revision:state.play.revision,snapshot},first.prefs);
  const route=[];
  let prior=cp;
  function choose(a,operation){
    const stamp=reference.inspect(prior).stamp,choice=a.id;
    const q={op:'choose',play,width,operation,stamp,choice};
    const item=reference.entry(prior,q);
    route.push({q,...item});prior=item.next;
  }
  for(let i=0;i<6;i++)choose(step(prior.snapshot.state,i),String(i+2).repeat(32));
  choose(forRoom(prior.snapshot.state,hall),'8'.repeat(32));
  choose(dm.view(prior.snapshot.state).actions.find(a=>a.verb==='confirm'),'9'.repeat(32));
  return {cp,route};
}
const round=x=>Number(x.toFixed(2));
function trial(source,{cp,route}){
  const box={};compileFunction(source,['globalThis'])(box);
  const app=box.HouseRuntime.install(pack.bytes,pack.manifest);
  let raw=seal(cp);
  const phone=app.sync({generation,store:{read:()=>raw,write(k,old,s){
    assert(k===play&&old===raw);raw=s;
  }}});
  const views=[],expected=[],reordered=[],timing={},start=performance.now();
  try{
    const restored=phone.checkpoint(play);
    timing.coldRestore=round(performance.now()-start);
    assert(restored.digest===cp.digest);
    const reader=app.dm;
    const frozen=row=>reader.restore(row.snapshot.state,row.snapshot.head);
    const previous=reader.verifiedEffects(frozen(restored));
    const samples=[];
    for(const [i,{q,next,row}] of route.slice(0,6).entries()){
      const stride=i<5;
      const t=performance.now();
      const value=phone.play(clone(q),{...options,stride,finishWalk:!stride});
      samples.push(round(performance.now()-t));
      assert(stride?value.stepReceipt:value.frame?.vector===1,'Expected actual walking reply');
      const {data,seal}=JSON.parse(raw);
      assert(seal===digest(data)&&JSON.stringify(data.local)===JSON.stringify(next),'Snapshot or seal differs');
      assert(JSON.stringify(data.queue.at(-1))===JSON.stringify(row),'Outbox row differs');
      views.push(digest(value));
      expected.push(clone(value));
      if(i===0){
        const child=reader.verifiedEffects(frozen(data.local));
        assert(Object.isFrozen(child)&&child.events[0]===previous.events[0],'Missed immutable event reuse');
      }
    }
    timing.finalSquare=samples.pop();
    timing.intermediate=samples;
    const committed=raw,parent=JSON.parse(raw).data.local;
    const t=performance.now();
    for(const [i,{q,next,row}] of route.slice(6).entries()){
      const value=phone.play(clone(q),options);
      assert(i===0?value.pending:value.frame?.vector===1,'Expected confirmation and vector arrival');
      const {data,seal}=JSON.parse(raw);
      assert.equal(seal,digest(data));
      assert.deepEqual(data.local,clone(next));
      assert.deepEqual(data.queue.at(-1),clone(row));
      views.push(digest(value));
      expected.push(clone(value));
    }
    timing.crossing=round(performance.now()-t);
    const complete=raw;
    // Even a freshly computed envelope digest cannot substitute altered
    // awards or an edited event for a warm trusted record.
    for(const mutate of [
      ledger=>ledger.actors.hero.level++,ledger=>ledger.chain='0'.repeat(64),
      ledger=>ledger.events[0].line='changed'
    ]){
      const altered=clone(parent);mutate(altered.snapshot.effects);
      const bad=reference.wrap(play,altered,altered.prefs);
      assert.throws(()=>app.resume(bad,width,options));
    }
    const bogus={revision:1,head:parent.snapshot.head,play,edition:reader.revision,rules:reader.rules};
    assert.throws(()=>reader.resolve(frozen(parent),bogus));
    {
      // Stage all eight decisions and seal the same two prefixes.
      raw=seal(cp);
      const untouched=raw,begin=performance.now(),flight=phone.begin(play);
      const durations=[];
      const open=performance.now()-begin;
      try{
        for(const [i,{q,next}] of route.entries()){
          const stride=i<5,t=performance.now();
          const value=phone.play(clone(q),i<6?{...options,stride,finishWalk:!stride}:options);
          durations.push(round(performance.now()-t));
          assert(flight.edge(i+1).next.digest===next.digest,'Grouped checkpoint differs '+i);
          if(digest(value)!==views[i]){
            const actual=clone(value),prior=expected[i];
            const differences=Object.keys({...actual,...prior}).filter(k=>!isDeepStrictEqual(actual[k],prior[k]));
            assert(isDeepStrictEqual(actual,prior),'Grouped projection '+i+' differs in '+differences.join(','));
            reordered.push(i+1);
          }
          assert(raw===untouched,'Wrote a staged choice before authorization');
        }
        const publish=performance.now();
        flight.publish(6);
        timing.grouped={open:round(open),steps:durations,publish:round(performance.now()-publish)};
        assert(raw===committed,'Grouped journal differs from single-command journal');
        assert.equal(flight.edge(0).next.digest,route[5].next.digest);
        assert.throws(()=>flight.publish(3));
        assert.equal(raw,committed);
        flight.publish(2);
        assert.equal(raw,complete,'Grouped crossing differs from verified history');
      }finally{flight.close()}
    }
    return {views,timing,reordered};
  }finally{app.close()}
}
function main(){
  const candidate=bundle.build(),input=journey();
  const after=trial(candidate,input);
  const result={task:'61',node:process.version,runtimeSha256:hash(candidate),
    initialRevision:input.cp.revision,startingEffects:input.cp.snapshot.effects.events.length,
    matchingSnapshots:8,matchingRows:8,matchingProjections:after.views.length,
    alteredLedgerRefusals:3,wrongAncestralHeadRejected:true,immutablePrefixReused:true,
    stagedSteps:6,writesBeforePublish:0,identicalGroupedJournal:true,groupedReorderedKeysAt:after.reordered,
    timingMs:after.timing};
  const text=JSON.stringify(result,null,2)+'\n';
  process.stdout.write(text);
}
try{main()}catch(error){
  console.error(error.name,error.message.slice(0,85),error.stack.split('\n').filter(s=>/^\s+at /.test(s)).slice(0,6));
  process.exitCode=1;
}
