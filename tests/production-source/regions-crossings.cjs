'use strict';
// All retained states and every edge here are reached by legal writer commands
// starting at the entry. A new seed is tried only on a fresh disposable play.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const {crossings}=require('../../campaign/production-source/regions-reach.cjs');
const input=path.resolve(__dirname,'../../private/campaigns');
function read(name){
  const f=path.join(input,name);
  for(const d of [path.dirname(input),input,path.dirname(f),f]){
    const s=fs.lstatSync(d);
    assert(s.uid===process.getuid()&&!(s.mode&0o077));
    assert(d===f?s.isFile()&&s.nlink===1:s.isDirectory());
  }
  return fs.readFileSync(f,'utf8');
}
function run(){
  const raw=read('production-source/intro.json');
  const payload=read('production-maps/intro.andnd');
  assert.equal(digest(payload),'71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a');
  const a=A.read(payload);
  const {states,gate,trial,where,counts}=crossings(raw);
  const metric={materialized:0,edgesChecked:0,menus:0,newSeeds:0,retries:0,refusals:0,cancelled:0,sharedReplays:0,groupReturns:0};
  const actors=['hero','ally'];
  function check(v,s){
    const x=v.frame;
    assert(!s.pending&&!s.ending&&!s.cleared);
    assert.equal(s.actor,actors[x.lead]);
    assert.equal(s.grouped,x.grouped);
    assert.equal(s.sharedRoutes.includes(gate.id),x.shared);
    for(const [i,actor] of actors.entries()){
      const fact=s.known[actor].includes(trial.fact);
      assert.equal(s.at[actor],where[x.at[i]]);
      assert.equal(fact,!!(x.known&(1<<i)));
      assert.equal(s.attempts.includes(actor+'/'+trial.id),!!(x.attempts&(1<<i)));
      const secondhand=fact&&!s.rolls.some(r=>r.actor===actor&&r.event===trial.id&&r.success);
      assert.equal(secondhand,!!(x.reported&(1<<i)));
      assert.equal(secondhand,s.history.some(h=>h.actor!==actor&&h.action.verb==='report'&&h.action.fact===trial.fact));
    }
  }
  const start=seed=>P.create(a,{play:'two-travelers',rng:2,seed});
  const apply=(s,action)=>P.step(a,s,P.request(a,s,action));
  function deny(s,action){
    assert.throws(()=>apply(s,action));
    metric.refusals++;
  }
  function fork(s,pass){
    const intent={verb:'check',id:trial.id};
    const pending=apply(s,intent);
    const cancel=apply(pending,{verb:'cancel'});
    assert.equal(cancel.random,s.random);
    assert.deepEqual(cancel.attempts,s.attempts);
    assert.deepEqual(cancel.known,s.known);
    metric.cancelled++;
    let next=apply(pending,{verb:'confirm'});
    if(next.rolls.at(-1).success===pass)return next;
    for(let seed=1;seed<512;seed++){
      let candidate=start(seed);
      for(const h of s.history){
        candidate=apply(candidate,h.action);
        if(candidate.rolls.some((r,i)=>r.success!==s.rolls[i].success))break;
      }
      if(candidate.revision!==s.revision||candidate.rolls.some((r,i)=>r.success!==s.rolls[i].success))continue;
      next=apply(apply(candidate,intent),{verb:'confirm'});
      if(next.rolls.at(-1).success===pass){
        metric.newSeeds++;
        return next;
      }
    }
    assert.fail();
  }
  const reached=new Map([[0,start(0)]]);
  for(const v of states){
    const s=reached.get(v.id);
    assert(s);
    check(v,s);
    metric.materialized++;
    const expected=[...new Set(v.edges.filter(e=>['go','check'].includes(e.command.verb)).map(e=>e.command.id))].sort();
    const available=P.options(a,s).filter(o=>o.verb==='go'||o.verb==='check'&&o.id===trial.id).map(o=>o.id).sort();
    assert.deepEqual(available,expected);
    metric.menus++;
    if(!v.edges.some(e=>e.command.verb==='group'))deny(s,{verb:'group'});
    if(!v.edges.some(e=>e.command.verb==='report'))deny(s,{verb:'report',fact:trial.fact});
    if(!available.includes(gate.id)&&[gate.from,gate.to].includes(s.at[s.actor]))deny(s,{verb:'go',id:gate.id});
    if(!available.includes(trial.id)&&s.at[s.actor]===trial.at)deny(s,{verb:'check',id:trial.id});
    for(const {command,to} of v.edges){
      let out;
      if(command.verb==='check')out=fork(s,command.pass);
      else{
        const packet=P.request(a,s,command);
        out=P.step(a,s,packet);
        assert.equal(P.step(a,out,packet),out);
        metric.retries++;
      }
      check(states[to],out);
      metric.edgesChecked++;
      if(!reached.has(to))reached.set(to,out);
      if(command.verb==='go'&&command.id===gate.id&&s.grouped){
        assert.deepEqual(out.known,s.known);
        const again=apply(out,command);
        assert.deepEqual(again.at,s.at);
        assert.deepEqual(again.known,s.known);
        metric.groupReturns++;
      }
      if(command.verb==='go'&&command.id===gate.id&&!s.known[s.actor].includes(trial.fact)){
        assert(s.sharedRoutes.includes(gate.id));
        const restored=out.history.reduce((p,h)=>apply(p,h.action),start(out.seed));
        assert.deepEqual(restored,out);
        metric.sharedReplays++;
      }
    }
    reached.delete(v.id);
    // Edges to earlier states were already checked against their full frame.
    for(const {to} of v.edges)if(to<=v.id)reached.delete(to);
  }
  assert.equal(metric.materialized,counts.states);
  assert.equal(metric.edgesChecked,counts.transitions);
  assert.equal(metric.sharedReplays,counts.sharedWithoutKnowledge);
  assert.equal(metric.groupReturns,counts.groupedPassages);
  assert.equal(counts.unableToReunite,0);
  assert.equal(counts.states,11576);
  assert.equal(counts.transitions,36620);
  console.log(JSON.stringify({...counts,...metric}));
}
try{run();}catch(e){
  const lines=String(e.stack).split('\n').flatMap(s=>s.match(/(?:regions-crossings|regions-reach|area-play)\.(?:cjs|js):\d+/g)||[]);
  console.error('Offline party verification failed',lines.join(' '));
  process.exitCode=1;
}
