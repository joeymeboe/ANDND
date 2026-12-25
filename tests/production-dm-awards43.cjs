'use strict';
const assert=require('node:assert/strict');
const {sources,pins}=require('../campaign/dm-house-sources43.cjs');
const awards=require('../campaign/dm-house-awards43.cjs');
const {bind}=require('../campaign/session-effects43.cjs');
function run(){
  const {conditions:spec,inventory:inv}=sources();
  const [m,n]=spec.milestones;
  assert.equal(spec.edition,inv.edition);
  assert.deepEqual([m.level,n.level],[2,3]);
  for(const x of [m,n]){
    assert.ok(inv.places[x.at].traversable&&spec.events[x.proof]);
    for(const k of [...x.prior,...x.checks])assert.ok(inv.records[k].citations.length);
  }
  const event=(row,option=0)=>({phase:'commit',when:row.when,at:row.at,proof:row.proof,
    facts:[row.prior[option]],actor:'hero',roster:Object.fromEntries(['hero','ally'].map(k=>
      [k,{place:row.at,bound:false,status:'alive'}])),blocked:false,searched:true,returnClear:true,crossed:true});
  let negatives=0,paths=0;
  function deny(state,change){
    const original=structuredClone(state);
    assert.deepEqual(awards.qualify(spec,state,change),[]);
    assert.deepEqual(state,original);
    negatives++;
  }
  function misses(s,x){
    const src=event(x);
    for(const fields of [{phase:'cancel'},{phase:'preview'},{at:inv.places[x.at].floor},
      {proof:null},{previous:true},{facts:[]},{facts:[null]},{actor:'third'},{blocked:true},
      {roster:{hero:src.roster.hero}},{roster:{}},{roster:{...src.roster,hero:{status:'lost'}}}])
      deny(s,{...src,...fields});
  }
  for(const i of [0,1])for(const j of [0,1])for(const survivor of [false,true]){
    const a=event(m,i),b=event(n,j),state=awards.initial(),log=[];
    deny(state,b);
    misses(state,m);
    deny(state,{...a,searched:false});
    a.roster.ally.place=inv.entry;
    log.push(awards.qualify(spec,state,a));
    assert.equal(log[0].length,2);
    deny(state,a);
    misses(state,n);
    for(const extra of [{returnClear:false},{crossed:false},{facts:n.prior}])deny(state,{...b,...extra});
    for(const extra of [{place:m.at},{bound:true},{status:'unknown'}])
      deny(state,{...b,roster:{...b.roster,ally:{...b.roster.ally,...extra}}});
    log.push(awards.accept(state,'hero',{}));
    if(survivor)b.roster.ally.status='lost';
    log.push(awards.qualify(spec,state,b));
    deny(state,b);
    assert.equal(state.stage,2);
    assert.equal(log[2].length,1);
    log.push(awards.accept(state,'hero',{}));
    assert.throws(()=>awards.accept(state,'hero',{}));
    if(!survivor){
      log.push(awards.accept(state,'ally',{}));
      assert.equal(log.at(-1).length,2);
      log.push(awards.accept(state,'ally',{}));
    }
    const ledger=bind({play:'a'.repeat(32),edition:pins.inventory,rules:pins.conditions},
      ({revision})=>log[revision-1]);
    const steps=log.map((_,index)=>({head:String(index).padStart(64,'0'),revision:index+1}));
    const out=ledger.rebuild(steps);
    assert.equal(ledger.project(out,'hero').level,3);
    assert.equal(ledger.project(out,'ally').level,survivor?1:3);
    assert.ok(out.events.every(e=>e.audience.length===1&&e.audience[0]===e.target));
    assert.deepEqual(ledger.restore(structuredClone(out),steps),out);
    paths++;
  }
  console.log('PASS local conditions | '+Object.keys(spec.events).length+' trigger families | 2 milestones | '+paths+
    ' ordering and roster paths | '+negatives+' unchanged refusals | authenticated ledger replay');
}
try{run()}catch(err){console.error('Local conditions check failed',err.stack.split('\n').filter(x=>/^    at /.test(x)).slice(0,3));process.exitCode=1}
