'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,event,interval,advance,cold,p,seats,one}=require('../3/plant-growth.cjs');
const rule=require('../../../campaign/spell-levels/6/wind-walk.cjs');
const Conditions=require('../../../campaign/spell-engine/conditions.cjs');
const Falling=require('../../../campaign/spell-world/falling.cjs');
function make(k,rank=6){
  const f=fixture(rule,k,rank);f.q.targets.push(k,f.other);return f;
}
function travel(s,k,height){
  const u=s.units[k],{q,r}=u.position;
  const cells=Array.from({length:height+1},(_,z)=>p(q,r,z));
  const links=cells.slice(1).flatMap((a,i)=>[[a,cells[i]],[cells[i],a]].map(([from,to])=>
    ({from,to,walk:true,spread:false,feet:5})));
  s.places.garden.air={reviewed:true,cells,links};
  const path=cells.slice(1),fly=(x,legs,dash=false)=>rule.travel(x,event(x,k,{path:legs,dash})).world;
  u.remaining=300;
  if(height>60){
    assert.throws(()=>fly(s,path.slice(0,61)));
    const first=fly(s,path.slice(0,2),true);
    eq(first.units[k].remaining,590);
    const dash=fly(first,path.slice(2,120));
    eq(dash.turn.actions,0);eq(dash.units[k].remaining,0);
    dash.turnNo++;dash.turn.actions++;dash.units[k].remaining=300;
    return fly(dash,path.slice(120));
  }
  return fly(s,path);
}
function fall(s,k,height){
  const from=travel(cold(s),k,height),end=cold(from);
  const floor=(actor,pos)=>p(pos.q,pos.r,0);
  advance(end,28800);end.revision++;
  assert.throws(()=>rule.stage(from,end,()=>null));
  let x=rule.stage(from,end,floor);
  assert.throws(()=>rule.descend(x,event(x,k),floor));
  const blocked=cold(x);advance(blocked,6);blocked.places.garden.air.links.pop();
  blocked.places.garden.air.links.pop();assert.throws(()=>rule.descend(blocked,event(blocked,k),floor));
  let round=0;
  while(x.windDescent){
    advance(x,6);const prior=cold(x),e=event(x,k);
    x=rule.descend(x,e,floor);round++;
    eq(x,rule.descend(prior,e,floor));assert.throws(()=>rule.descend(x,e,floor));
    eq(x.units[k].position.z,Math.max(height-12*round,0));
    eq(x.units[k].hp,65);eq(x.units[k].remaining,from.units[k].remaining);
  }
  eq(round,Math.min(10,Math.ceil(height/12)));
  if(height>120){
    eq(x.pendingFall[0].feet,(height-120)*5);
    const landed=Falling.settle(x,x.revision,floor,()=>true,n=>{eq(n,6);return 4});
    eq(landed.units[k].hp,61);eq(landed.units[k].position.z,0);
    eq(landed.lastFall.rolls.length,1);assert(landed.units[k].conditions.some(c=>c.kind==='prone'));
  }else assert(!x.pendingFall&&!x.units[k].conditions.length);
}
function many(){
  const {geometry:g,state:s,engine,q}=make('hero'),from=s.units.hero.position;
  for(let i=0;i<10;i++){
    const id='guest-'+i,to=p(i-3,3);
    s.units[id]={...s.units.ally,position:to};
    g.observers.hero.ids.push(id);g.cells.push(to);q.targets.push(id);
    g.rays.push({from,to,visible:true,clear:true,cover:0});
  }
  assert.throws(()=>engine.quote(s,q));q.targets.pop();
  const quote=engine.quote(s,q);eq(quote.seconds,60);
  const held=engine.commit(s,q,quote,null,assert.fail);
  eq(engine.progress(held,held.revision,60,false,assert.fail).effects.length,11);
  g.rays.at(-2).visible=false;assert.throws(()=>engine.quote(s,q));
}
function run(){
  const records=[];
  for(const k of seats)for(const rank of one(rule.id).castRanks){
    const f=make(k,rank),out=interval(f,60,x=>x.units[f.other].willing=false);
    eq(out.effects.length,2);
    eq(rule.traits(out,k),{cloud:true,changing:false,actions:['dash','revert'],speed:300});
    for(const [weapon,magical,expected] of [[true,false,true],[false,false,false],[true,true,false]])
      eq(rule.resistant(out,f.other,{weapon,magical}),expected);
    let x=cold(out);
    for(const form of ['normal','cloud']){
      x.turn.actions=1;
      const start=rule.change(x,event(x,k,{form}));
      eq(start.turn.actions,0);eq(rule.traits(start,k).speed,0);assert(Conditions.traits(start,k).incapacitated);
      advance(start,59);
      assert.throws(()=>rule.complete(start,event(start,k)));
      assert.throws(()=>rule.travel(start,event(start,k,{path:[p(2,4)],dash:false})));
      advance(start,1);x=rule.complete(start,event(start,k));
      eq(rule.traits(x,k).cloud,form==='cloud');eq(rule.traits(x,f.other).cloud,true);
      assert(!Conditions.traits(x,k).incapacitated);
    }
    if(rank===6)for(const h of [13,123])fall(out,k,h);
    records.push([k,rank,'field','class']);
  }
  many();
  for(const k of seats){
    const {state:s,q,engine,other}=make(k);
    for(const change of [x=>x.casters[k].grants=[],x=>x.units[other].hidden=true,x=>x.units[other].willing=false,
      x=>x.casters[k].components.items=[],x=>x.context='board']){
      const bad=cold(s);change(bad);assert.throws(()=>engine.quote(bad,q));
    }
    assert.throws(()=>engine.quote(s,{...q,targets:[other]}));
  }
  return {id:rule.id,records,recipients:11,changeSeconds:60,safeDescentFeet:[65,600],residualFeet:15};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
