'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,event,immediate,interval,advance,cold,p,seats,noRoll}=require('./plant-growth.cjs');
const rule=require('../../../campaign/spell-levels/3/meld-into-stone.cjs');
const {key,distance}=require('../../../campaign/spell-world/geometry.cjs');
function setup(f){
  const {state:s,q,proof,geometry,site}=f;
  s.units.book={...geometry.objects.shift(),kind:'object',material:'stone',place:'garden',occupies:false};
  Object.assign(site,{landingComplete:true,landingOrder:site.cells.slice()});
  q.targets.push('book');
  Object.assign(proof,{touch:true,fits:true,gearFits:true,feet:5});
  return f;
}
function run(){
  const records=immediate(rule,setup,({state,q},out)=>{
    const k=q.actor;
    const exit=event(out,k,{feet:5,touch:true});
    eq(rule.traits(out,k),{seeOutside:false,listenDisadvantage:true,ordinaryDetection:false,
      awareOfTime:true,castsOnSelfOnly:true,exitOnly:true});
    eq(out.units[k].occupies,false);eq(out.units[k].remaining,25);
    const back=rule.exit(cold(out),exit);
    eq(back.units[k],{...state.units[k],remaining:20});eq(rule.traits(back,k),null);
    assert.throws(()=>rule.exit(back,exit));
  });
  for(const k of seats){
    const f=setup(fixture(rule,k));f.q.mode='ritual';
    const s=interval(f,606,x=>x.units.book.material='wood'),entry=s.units[k].position;
    eq(s.units[k].remaining,25);
    const touch=event(s,k,{feet:5,touch:true});
    const blocked=cold(s);blocked.units.guardian.position=entry;
    assert.throws(()=>rule.exit(blocked,touch));
    const spent=cold(s);spent.units[k].remaining=0;
    assert.throws(()=>rule.exit(spent,touch));
    const hit=extent=>event(s,k,{stone:'book',extent});
    eq(rule.change(s,hit('minor'),noRoll),{state:s,impact:null});
    for(const extent of ['no-fit','destroyed','transmuted']){
      const roll=extent==='no-fit'?sides=>{eq(sides,6);return 4}:noRoll;
      const result=rule.change(blocked,hit(extent),roll),{state,impact}=result;
      eq(result,rule.change(cold(blocked),hit(extent),roll));
      eq(impact.rolls.length,extent==='no-fit'?6:0);eq(state.units[k].hp,extent==='no-fit'?41:15);
      assert(state.units[k].conditions.some(c=>c.kind==='prone'));
      eq(distance(state.units[k].position,entry),5);
      assert(key(state.units[k].position)!==key(state.units[f.other].position));
      eq(rule.traits(state,k),null);assert.throws(()=>rule.change(state,hit(extent),roll));
    }
    const done=cold(s);advance(done,28800);eq(rule.expiry(s,done,k).units[k],{...f.state.units[k],remaining:25});
    const {state,q,engine,proof}=setup(fixture(rule,k));
    for(const mutate of [x=>x.units.book.destroyed=true,x=>x.units[k].remaining=4,
      x=>x.units[k].conditions.push({kind:'restrained'}),x=>x.units.book.position=p(3,1)]){
      const bad=cold(state);mutate(bad);assert.throws(()=>engine.quote(bad,q));
    }
    for(const prop of ['fits','gearFits','touch']){
      proof[prop]=false;assert.throws(()=>engine.quote(state,q));proof[prop]=true;
    }
  }
  return {id:rule.id,records,rituals:2,impact:[0,24,50],duration:28800};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
