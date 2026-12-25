'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,event,immediate,advance,cold,p,seats,noRoll}=require('./plant-growth.cjs');
const rule=require('../../../campaign/spell-levels/3/major-image.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
function make(f){
  const at=p(2,4),end=p(3,2);
  const def={reviewed:true,harmless:true,feet:[20,2,2],actors:seats,look:'A bird.',sound:'Chirp.',
    scent:'Pine.',temperature:'Cool.',placements:[at,end],follow:['bird','wing']};
  f.site.imagery={bird:def,wing:{...def,look:'Wings spread.',sound:'A call.'}};
  Object.assign(f.proof,{at,ref:'bird'});
  for(const k of seats)f.state.units[k].investigation=3;
  return f;
}
function run(){
  const records=immediate(rule,make,({q,state,other,scene},x)=>{
    const row=x.effects[0],k=q.actor,permitted={look:true,sound:true,temperature:true,scent:true};
    const actor=(s,who,extra={})=>event(s,who,{instance:row.instance,caster:k,permitted,...extra});
    const show=(s,who=other)=>rule.view(s,actor(s,who));
    eq(x.units,state.units);eq(show(x).look,'A bird.');
    eq(rule.view(x,actor(x,other,{permitted:{}})),null);
    const touch=actor(x,other,{witnessed:true,physical:true}),aware=rule.interact(cold(x),touch);
    assert(show(aware).transparent&&show(aware).faint);assert(!show(aware,k).transparent);
    assert.throws(()=>rule.interact(aware,touch));
    const y=cold(x);y.turn.actions=1;y.turn.active=other;
    const look=actor(y,other,{perceived:true});
    const check=die=>rule.inspect(cold(y),look,n=>{eq(n,20);return die});
    const success=check(14),miss=check(13);
    assert(show(success).transparent&&!show(miss).transparent);
    eq(success.turn.actions,0);eq(miss.turn.actions,0);
    eq(success.lastInspection.checkResult.total,17);eq(success,check(14));
    assert.throws(()=>rule.inspect(miss,actor(miss,other,{perceived:true}),noRoll));
    const z=cold(x);z.turn.actions=1;
    const move=actor(z,k,{to:p(3,2),ref:'wing'});
    const moved=rule.relocate(z,move,scene(z,k));
    eq(show(moved).look,'Wings spread.');eq(show(moved).sound,'A call.');eq(moved.turn.actions,0);
    eq(moved.units,x.units);assert.throws(()=>rule.relocate(moved,move,scene(moved,k)));
    if(q.rank<6){
      eq(Focus.current(x,k).instance,row.instance);
      const gone=Focus.resolve(x,{actor:k,revision:x.revision,reason:'release',instance:row.instance},noRoll);
      assert.throws(()=>show(gone));advance(x,599);assert(show(x));advance(x,1);assert.throws(()=>show(x));
    }else{
      eq(Focus.current(x,k),null);advance(x,86400);assert(show(x));eq(x.effects[0].until,null);
    }
  });
  for(const k of seats){
    for(const rank of [5,6,7]){
      const {state:s,q,engine}=make(fixture(rule,k,rank));
      s.effects.push({spell:'manual',target:k,caster:k,instance:30,rank:1,start:0,until:700,concentration:true});
      const quote=engine.quote(s,q);eq(quote.replace,rank<6?30:null);
      const out=engine.commit(s,q,quote,quote.replace,noRoll);eq(Focus.current(out,k).spell,rank<6?rule.id:'manual');
    }
    const {state:s,q,engine,geometry}=make(fixture(rule,k));
    const change=[x=>x.casters[k].components.items=[],x=>x.casters[k].grants=[],
      x=>x.places.garden.imagery.bird.feet[0]++,x=>x.places.garden.imagery.bird.harmless=false];
    for(const edit of change){const bad=cold(s);edit(bad);assert.throws(()=>engine.quote(bad,q))}
    for(const ray of geometry.rays)ray.visible=false;assert.throws(()=>engine.quote(s,q));
  }
  return {id:rule.id,records,dc:17,totals:[16,17],untilDispelled:[6,7]};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
