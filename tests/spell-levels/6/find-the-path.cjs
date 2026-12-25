'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,event,interval,advance,cold,p,seats,one,noRoll}=require('../3/plant-growth.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const rule=require('../../../campaign/spell-levels/6/find-the-path.cjs');
function make(actor,rank){
  const f=fixture(rule,actor,rank),{proof,site,state:s}=f;
  Object.assign(proof,{destination:'arch',keyItem:'route-object'});
  s.destinations={arch:{authorized:true,familiar:[actor],specific:true,fixed:true,plane:'plain',
    place:proof.place,position:p(2,2)}};
  s.routeObjects={'route-object':{verified:true,owner:actor,from:'arch'}};
  const from=s.units[actor].position,a=p(2,4),b=p(3,4),end=p(2,2);
  const links=[[from,a],[from,b],[a,p(2,3)],[p(2,3),end],[b,p(3,3)],[p(3,3),p(3,2)],[p(3,2),end]]
    .map(([from,to])=>({from,to,feet:to===a?20:5,walk:true,spread:false}));
  Object.assign(site,{plane:'plain',routeComplete:true,cells:[from,a,b,p(2,3),p(3,3),p(3,2),end],links});
  return f;
}
function run(){
  const records=[];
  for(const actor of seats)for(const rank of one(rule.id).castRanks){
    const f=make(actor,rank),s=interval(f,60,x=>x.routeObjects['route-object'].from='other');
    const ask=(x,branches)=>rule.guidance(x,event(x,actor,{branches}));
    const choices=[{id:'long',to:p(3,4),permitted:true},{id:'direct',to:p(2,4),permitted:true}];
    eq(ask(s,choices),{feet:15,direction:[actor==='hero'?0:-1,-3,0],next:'direct'});
    eq(ask(s,choices.slice(0,1)).next,null);
    const closed=cold(s);closed.places.garden.links[2].walk=false;
    eq(ask(closed,choices).next,'long');
    const moved=cold(s);moved.places.garden.plane='other';eq(ask(moved,choices),null);
    const released=Focus.resolve(s,{actor,revision:s.revision,instance:s.effects[0].instance,reason:'release'},noRoll);
    assert.throws(()=>ask(released,choices));
    advance(s,86399);eq(ask(s,choices).next,'direct');advance(s,1);assert.throws(()=>ask(s,choices));
    records.push([actor,rank,'field','class']);
  }
  for(const actor of seats){
    for(const change of [{fixed:false},{specific:false},{plane:'other'}]){
      const f=make(actor,6);Object.assign(f.state.destinations.arch,change);
      const out=interval(f,60,s=>s.casters[actor].components.items.pop());
      assert(out.last.failed);eq(out.effects,[]);
    }
    const {state:s,q,engine}=make(actor,6);
    for(const change of [x=>x.casters[actor].grants=[],x=>x.casters[actor].components.items[1].copper=9999,
      x=>x.casters[actor].components.items[2].id='other',x=>x.destinations.arch.familiar=[],
      x=>x.places.garden.routeComplete=false,x=>x.routeObjects['route-object'].owner='stranger',
      x=>x.context='board']){
      const bad=cold(s);change(bad);assert.throws(()=>engine.quote(bad,q));
    }
  }
  return {id:rule.id,records,retainedToolsCp:10000,paidFailures:6,duration:86400};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
