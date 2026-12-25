'use strict';
// Public, bounded, untimed verification. Only the reviewed Lantern subset
// runs by default. Other approved fixtures supply their own scope.
const assert=require('node:assert/strict');
const {compile}=require('../../game/dm-world.js');
const {sample}=require('../production-world.cjs');
const {exploreQuests}=require('../production-world-audit.cjs');

function lantern(){
  return {scenario:sample(),seeds:[1,2],
    ids:'ask promise decline install borrow abandon discover pilot lose salvage negotiate out back up down ring sail retire'.split(' '),
    changes:['ferry.active.completed','ferry.active.failed','ferry.unknown.active','watch.active.completed',
      'watch.active.failed','watch.offered.active','watch.offered.declined','watch.unknown.offered'],
    results:['aboard','ashore','both','dawn']};
}

function replay(game,{seed,commands,head}){
  let state=game.create('proof',seed),before=state,last=null,cancelled=0;
  const step=(s,id)=>game.step(s,game.request(s,id));
  for(const id of commands){
    if(state.pending){
      assert.equal(id,'confirm');
      // Cancel on a sibling branch. Only the command trail may change.
      const aborted=step(state,'cancel');
      for(const key of Object.keys(before))
        if(!['revision','head','history'].includes(key))assert.deepEqual(aborted[key],before[key]);
      cancelled++;
    }else{before=state;last=id}
    state=step(state,id);
  }
  assert.equal(state.pending,null);
  assert.equal(state.head,head);
  const changes=Object.keys(state.quests).filter(q=>before.quests[q].state!==state.quests[q].state)
    .map(q=>[q,before.quests[q].state,state.quests[q].state].join('.'));
  return {last,changes,ending:state.ending,cancelled};
}

function build({scenario,seeds,ids,limit,changes=[],results} = lantern()){
  const graph=exploreQuests(scenario,{seeds,ids,limit,diagnostics:true});
  const game=compile(scenario),w=graph.witnesses,rows=[],cache=new Map();
  const endings=scenario.outcomes.filter(o=>o.type==='terminal').map(o=>o.id);
  const excluded=[...scenario.links,...scenario.actions].map(a=>a.id).filter(id=>!ids.includes(id));
  const summary={states:graph.states,edges:graph.edges,longest:graph.longest,stranded:graph.stranded,
    actions:ids.length-graph.unused.length,changes:graph.changes.length,endings:graph.results.length,
    excluded:excluded.length,replays:0,cancellations:0,missing:0,ready:0,review:0,held:0};
  function add(group,key,data,issue){
    const state=issue?'review':'ready';
    rows.push({id:[scenario.id,group,key].join('/'),group,data,state,issues:issue?[issue]:[]});
    summary[state]++;
  }
  function check(group,key,witness){
    if(!witness){
      summary.missing++;
      return add(group,key,{witness:null},{code:'missing-'+group,
        action:'Check the expected case against the approved action subset and seeds.'});
    }
    if(!cache.has(witness.head)){
      const result=replay(game,witness);
      cache.set(witness.head,result);
      summary.replays++;summary.cancellations+=result.cancelled;
    }
    const result=cache.get(witness.head);
    if(group==='action')assert.equal(result.last,key);
    if(group==='transition')assert(result.changes.includes(key));
    if(group==='ending')assert.equal(result.ending,key);
    add(group,key,{witness},group==='stranded'?{code:'stranded',
      action:'Replay the path and inspect missing exits within the bounded subset.'}:null);
  }
  add('scope','untimed',{basis:game.basis,seeds,ids,excludedActions:excluded,
    excludedEndings:endings.filter(id=>!(results??endings).includes(id)&&!graph.results.includes(id))});
  for(const id of ids)check('action',id,w.actions[id]);
  for(const id of new Set([...changes,...graph.changes]))check('transition',id,w.changes[id]);
  for(const id of new Set([...(results??endings),...graph.results]))check('ending',id,w.results[id]);
  if(w.stranded)check('stranded','first',w.stranded);
  return {rows,summary};
}
module.exports={build};
