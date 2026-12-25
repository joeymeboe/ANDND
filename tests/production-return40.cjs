// Disposable actual desktop histories. No player snapshots, source labels or
// private faults on stdout. Cold checkpoints travel only over a local pipe.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const {gzipSync,gunzipSync}=require('node:zlib');
const {Characters:C,AreaPlay:P}=require('../campaign/game-runtime.cjs');
const {build,tag}=require('./production-source/route-matrix.cjs');
const {review}=require('../campaign/session-return40.cjs');
let phase='open';
function test(){
  const matrix=build(),audit=review(matrix);
  if(process.argv[2]==='--cold'){
    const rows=JSON.parse(gunzipSync(fs.readFileSync(0),{maxOutputLength:8*1024*1024}));
    process.stdout.write(JSON.stringify(audit.compare(rows)));
    return;
  }
  const dm=require('../campaign/dm-session40.cjs').open();
  const rows=[],complete=[];
  assert.equal(audit.compare([]).coverage.unvisited,30);
  function refusedAppCommand(state,action){
    const a=dm.catalog(),s=state.play;
    const legal=P.step(a,s,P.request(a,s,action));
    const altered={...state,play:legal};
    assert.throws(()=>dm.restore(altered,tag(altered)));
  }
  for(const index of [0,1])for(const seed of [0,1]){
    const actor=index?'ally':'hero',other=index?'hero':'ally';
    const partyBuild=C.defaults('wizard');
    let state=dm.start({play:String(1+2*index+seed).repeat(32),seed,partyBuild});
    const choices=()=>dm.scene(state).actions;
    function choose(verb,id){
      const action=choices().find(o=>o.verb===verb&&(id===undefined||o.target===id));
      assert(action);
      state=dm.choose(state,{head:dm.head(state),id:action.id});
    }
    function capture(){
      rows.push({state,head:dm.head(state),view:dm.view(state)});
      return rows.length-1;
    }
    if(index)choose('switch');
    const visited=new Set(),plan=matrix.plans[index].steps;
    for(const step of plan){
      phase='first visits';
      if(step.needs.length&&state.play.at[actor]!==step.from)continue;
      assert.equal(state.play.at[actor],step.from);
      if(!visited.has(step.from)){
        visited.add(step.from);
        for(const o of choices())if(o.verb==='talk'||o.verb==='take'){
          choose(o.verb,o.target);
          if(o.verb==='talk')choose('confirm');
        }
      }
      const missing=step.needs.find(k=>!state.play.known[actor].includes(k));
      if(missing){
        phase='discovery';
        const e=matrix.events.find(x=>x.on==='check'&&x.at===step.from&&x.fact===missing);
        capture();choose('check',e.id);capture();
        const prior=choices().find(x=>x.verb==='confirm');
        choose('cancel');choose('check',e.id);
        assert.throws(()=>dm.choose(state,{head:dm.head(state),id:prior.id}));
        choose('confirm');capture();
        assert.equal(state.play.known[actor].includes(missing),seed===0);
        assert(!choices().some(x=>x.target===step.id));
        if(seed===1){
          phase='adverse return';
          const exit=choices().find(o=>o.verb==='go');
          choose('go',exit.target);choose('go',exit.target);
          assert.equal(state.play.at[actor],step.from);
          assert(!choices().some(x=>x.target===e.id||x.target===step.id));
          assert.equal(state.play.rolls.length,1);
          capture();break;
        }
        refusedAppCommand(state,{verb:'go',id:step.id});
        continue;
      }
      choose('go',step.id);
      if(state.play.at[actor]!==matrix.entry)
        assert(!choices().some(x=>['report','group','give'].includes(x.verb)));
    }
    if(seed===1)continue;
    phase='reunion';
    assert.equal(state.play.at[actor],matrix.entry);
    assert.deepEqual(state.play.known[other],[]);
    assert.equal(dm.view(state).bag.length,3);
    choose('switch');capture();
    assert.deepEqual(dm.view(state).bag,[]);
    choose('switch');
    const item=matrix.items.find(x=>state.play.owners[x.id]===actor).id;
    choose('give',item);capture();choose('cancel');
    assert.equal(state.play.owners[item],actor);
    choose('give',item);choose('confirm');capture();
    const fact=state.play.known[actor][0];
    assert(!choices().some(o=>o.verb==='report'));
    refusedAppCommand(state,{verb:'report',fact});
    choose('switch');capture();
    assert.deepEqual(state.play.known[other],[]);
    assert.equal(dm.view(state).bag.length,1);
    phase='grouped revisit';
    choose('group');choose('go',plan[0].id);choose('go',plan[0].id);
    complete.push(capture());
  }
  phase='continuations';
  const opened=audit.compare(rows);
  assert.deepEqual(opened.coverage,{passed:30,unresolved:2,failed:0,forbidden:0,unvisited:0,complete:false});
  for(const n of complete){
    const row=rows[n];
    // The other lead's first grouped departure is their own first visit.
    assert.deepEqual(opened.traces[n],{arrivals:32,revisits:17,gifts:1,checks:1});
    assert.deepEqual(audit.compare([row,row]).coverage,opened.coverage);
  }
  phase='cold process';
  const cold=spawnSync(process.execPath,[__filename,'--cold'],{
    input:gzipSync(JSON.stringify(rows)),timeout:15000,encoding:'utf8'
  });
  assert.equal(cold.status,0);
  assert.deepEqual(JSON.parse(cold.stdout),opened);
  phase='substitutions';
  const altered=structuredClone(matrix);
  altered.plans[0].steps.reverse();
  assert.throws(()=>review(altered));
  const final=rows[complete[0]];
  const mutations=[x=>x.head=rows[0].head,x=>x.state.revision='0'.repeat(64),
    x=>x.state.play.owners={},x=>x.state.play.known.ally=['extra'],
    x=>x.view.actions.reverse(),x=>x.view.bag=[],x=>x.view.journal=[],
    x=>x.view.facts.push('extra'),x=>x.view.actor='hero'];
  for(const mutate of mutations){
    const row=structuredClone(final);mutate(row);
    assert.throws(()=>audit.compare([row]),/^Error: Return comparison refused\.$/);
  }
  console.log('PASS both leads, 30 local directions each, three items, cancelled and completed handover, private facts and grouped return.');
  console.log('PASS',rows.length,'fresh-process reopens, two adverse returns, four stale confirmations,',mutations.length+1,'altered inputs refused.');
  console.log('PASS two unsupported crossings and two unsupported reports refused. Both held directions remain unresolved.');
  console.log('Scope restricted to pre-encounter desktop reader controls. No regional or ending grants.');
}
try{test()}catch(error){
  console.error('HOLD',phase,error.name,[...error.stack.matchAll(/return40.cjs:(\d+)/g)].map(x=>x[1]));
  process.exitCode=1;
}
