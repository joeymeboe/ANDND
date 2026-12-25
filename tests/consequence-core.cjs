'use strict';
const assert=require('node:assert/strict');
const {compile}=require('../campaign/consequences/core.cjs');
const clone=x=>JSON.parse(JSON.stringify(x));
const seen={knows:'guard',fact:'signal'};
const win={fact:'signal',eq:true};
const mark={fact:'signal',value:true};
const def={
  facts:{signal:false,code:'private',closed:false,letter:false},
  actors:{guard:{present:true},porter:{present:true}},relations:{trust:0},
  events:{
    bell:{auto:true,when:{atLeast:10},effects:[{event:'close',delay:2}]},
    close:{effects:[{fact:'closed',value:true}]},
    announce:{when:{not:{fact:'closed',eq:true}},once:true,
      effects:[mark,{witness:['guard'],fact:'signal'},{event:'echo',delay:1}]},
    echo:{when:{all:[win,seen]},effects:[{relation:'trust',add:1}]},
    expose:{auto:true,when:{all:[seen,{relation:'trust',gte:1}]},
      effects:[{witness:['player'],fact:'signal'}]},
    repeat:{effects:[{event:'repeat'}]}
  },
  goals:{
    entry:{routes:[
      {when:{all:[win,{relation:'trust',gte:1}]},lost:{actor:'guard',key:'present',eq:false}},
      {when:{fact:'letter',eq:true},lost:{actor:'porter',key:'present',eq:false}}
    ],reward:[{relation:'trust',add:5}]},
    report:{routes:[{when:{any:[{relation:'trust',gte:5},{atLeast:50}]}}]}
  }
};
const c=compile(def);
const start=c.create();
assert.deepEqual(c.project(start),{time:0,facts:{}});
assert.equal(c.test(start,seen),false);
const schedule={id:'1',when:{not:seen},effects:[{event:'announce',delay:8},{event:'announce',delay:8}]};
const mid=c.apply(start,schedule);
const wait={id:'2',seconds:20};
const end=c.apply(c.restore(clone(mid)),wait);
assert.deepEqual(end,c.apply(c.apply(c.create(),schedule),wait));
assert.deepEqual(c.apply(end,schedule),end);
assert.deepEqual(c.apply(end,wait),end);
assert.throws(()=>c.apply(end,{...wait,seconds:19}),/Conflicting/);
assert.throws(()=>c.apply(end,{...schedule,id:'3'}),/unavailable/);
assert.deepEqual(end.completed,{entry:9,report:9});
assert.deepEqual(end.fired,{announce:8,expose:9,bell:10});
assert.equal(end.relations.trust,6);
assert.equal(end.facts.closed,true);
assert.deepEqual(c.project(end),{time:20,facts:{signal:true}});
assert.deepEqual(c.project(end,'porter'),{time:20,facts:{}});
const stale=c.apply(end,{id:'3',effects:[{fact:'signal',value:false}]});
assert.deepEqual(c.project(stale,'guard').facts,{signal:true});
assert(c.test(stale,{...seen,eq:true}));
assert(!c.test(stale,{...seen,eq:false}));
assert(!c.test(stale,{...seen,knows:'porter',eq:false}));
assert.throws(()=>c.checkCondition({...seen,eq:'true'}));
const note=c.project(stale);note.facts.signal=false;
assert.equal(c.project(stale).facts.signal,true);
assert.throws(()=>c.project(end,'unknown'));
assert.throws(()=>c.apply(mid,{id:'abort',seconds:20,effects:[mark,{event:'repeat'}]}),/chain limit/);
assert.deepEqual(mid,c.apply(start,schedule));
assert.throws(()=>c.apply(end,{id:'overflow',effects:[{relation:'trust',add:Number.MAX_SAFE_INTEGER}]}));
assert.deepEqual(c.create(),start);

// Relative scheduling at a threshold, then a conflicting request at the
// exact deadline. Both insertion order and command priority are observable.
const before=c.apply(start,{id:'tick',seconds:10});
assert.deepEqual(before.queue,[{due:12,event:'close'}]);
const contested=c.apply(before,{id:'contested',effects:[{event:'announce',delay:2}]});
assert.equal(c.apply(contested,{id:'advance',seconds:2}).facts.signal,false);
const opposite=c.apply(start,{id:'opposite',effects:[{event:'announce',delay:12}]});
assert.equal(c.apply(opposite,{id:'advance',seconds:2+10}).facts.signal,true);
assert.equal(c.apply(before,{id:'arrival',seconds:2,effects:[{event:'announce'}]}).facts.signal,false);

const absent=actor=>({actor,patch:{present:false}});
const missing=c.apply(mid,{id:'loss',effects:[absent('guard')]});
const partial=c.apply(missing,wait);
assert.equal(c.objectives(partial).entry,'open');
assert.equal(partial.relations.trust,1);
const blocked=c.apply(partial,{id:'gone',effects:[absent('porter'),{fact:'letter',value:true}]});
assert.equal(c.objectives(blocked).entry,'blocked');
const alt=c.apply(partial,{id:'post',effects:[{fact:'letter',value:true}]});
assert.equal(c.objectives(alt).entry,'completed');
assert.equal(c.apply(alt,{id:'again',effects:[{fact:'letter',value:true}]}).relations.trust,6);
assert.equal(c.create(50).completed.report,50);

for(const bad of [
  {events:{x:{effects:[{event:'missing'}]}}},
  {events:{x:{when:{fact:'absent',eq:0},effects:[]}}},
  {events:{x:{auto:true,once:false,when:true,effects:[]}}},
  {goals:{x:{routes:[]}}},{actors:{player:{}}},{facts:{constructor:1}},
  JSON.parse('{"facts":{"__proto__":1}}'),{facts:{invalid:Infinity}},
  {goals:{x:{routes:[{when:{all:[]}}]}}}
])assert.throws(()=>compile(bad));
for(const bad of [
  {id:'bad id'},{id:'x',seconds:-1},{id:'x',effects:[{fact:'signal',value:1}]},
  {id:'x',effects:[{witness:['ghost'],fact:'signal'}]},
  {id:'x',effects:[{event:'bell'}]},{id:'x',effects:[{event:'close',delay:null}]},
  {id:'x',effects:[{actor:'guard',patch:{absent:undefined}}]},
  {id:'x',effects:[{relation:'trust',add:2,fact:'signal'}]},
  {id:'x',effects:Array(1)},{id:'x',when:{not:null}},
  {id:'x',get effects(){assert.fail('called getter')}}
])assert.throws(()=>c.apply(start,bad),/Invalid consequence data/);
for(const change of [
  {time:21},{version:2},{facts:{}},{knowledge:{player:{code:'private'}}},
  {actors:{}},{queue:[{due:5,event:'close'}]},{receipts:{}},{rogue:true}
])assert.throws(()=>c.restore({...end,...change}));
assert.throws(()=>compile({...def,relations:{trust:10}}).restore(end));
assert.equal(c.validate(end),true);
console.log('Consequence core passed: witness isolation, replay, timers, rollback, competing events, alternate and blocked routes, malformed inputs.');
