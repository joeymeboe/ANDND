'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,event,immediate,advance,cold,confirm,p,seats}=require('./plant-growth.cjs');
const {view}=require('../../../campaign/spell-rulings/knowledge.cjs');
const {list}=require('../../../campaign/spell-engine/conditions.cjs');
const rule=require('../../../campaign/spell-levels/3/speak-with-plants.cjs');
function run(){
  const records=immediate(rule,f=>f.site.vegetation.thorn.difficult=false,({q},out)=>{
    const action=kind=>event(out,q.actor,{clear:true,plant:'thorn',kind});
    const cost=s=>30-rule.cross(s,event(s,q.actor,{plant:'thorn',to:p(2,4)})).world.units[q.actor].remaining;
    eq(cost(out),5);
    const slowed=rule.instruct(out,action('hinder'));eq(cost(slowed),10);
    eq(slowed,rule.instruct(cold(out),action('hinder')));
    assert.throws(()=>rule.instruct(slowed,action('hinder')));
    advance(slowed,600);eq(cost(slowed),5);
  });
  for(const actor of seats){
    const f=fixture(rule,actor),k=f.other;
    f.state.clock=90000;
    Object.assign(f.site.vegetation.thorn,{difficult:true,cause:'plants'});
    f.state.units.guardian.type='plant';
    const s=confirm(f);
    const order=(kind,extra={})=>event(s,actor,{clear:true,plant:'thorn',kind,...extra});
    const calm=rule.instruct(s,order('clear'));
    eq(rule.cross(calm,event(calm,actor,{plant:'thorn',to:p(2,4)})).world.units[actor].remaining,25);
    assert(rule.converse(s,order('talk',{plant:'guardian',heard:true})));
    eq(s.units.guardian,f.state.units.guardian);
    assert.throws(()=>rule.converse(s,order('talk',{plant:k,heard:true})));
    const fact={plant:'thorn',place:'garden',reviewed:true,witnessed:true,time:3600,
      recipients:[actor],at:p(2,4),words:'It rained.'};
    s.plantFacts={rain:fact};const ask=order('ask',{fact:'rain',heard:true});
    const seen=rule.instruct(s,ask);
    eq(view(seen,actor).memories,['It rained.']);eq(view(seen,k).memories,[]);
    for(const x of [{time:3599},{time:90001},{witnessed:false},{at:p(9,12)},{recipients:[k]}]){
      const bad=cold(s);Object.assign(bad.plantFacts.rain,x);assert.throws(()=>rule.instruct(bad,ask));
    }
    s.units[k].position=p(2,4);s.units[k].conditions=[{id:'rope',kind:'restrained'}];
    s.effects.push({caster:'guardian',spell:'entangle',target:k,instance:3,plant:'thorn',
      condition:'restrained',conditionId:'vines',concentration:true,start:90000,until:90060});
    const freed=rule.instruct(s,order('release',{target:k,source:3,originator:'guardian'}));
    eq(list(freed,k),s.units[k].conditions);eq(freed.effects[1].spell,'entangle');
    assert.throws(()=>rule.instruct(s,order('uproot')));
    const unavailable=cold(f.state);unavailable.casters[actor].grants=[];
    assert.throws(()=>f.engine.quote(unavailable,f.q));
  }
  return {id:rule.id,records,feet:[5,10,5],memorySeconds:86400,entangleReleases:2};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
