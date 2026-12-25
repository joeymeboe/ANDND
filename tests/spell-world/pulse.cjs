'use strict';
const assert=require('node:assert/strict');
const {fixture,scene,pay,none}=require('./authority.cjs');
const {hash,cold}=require('./knowledge.cjs');
const {p}=require('./travel.cjs');
const timing=require('../../game/spell-timing.js');
function test(rule,actor,rank,mode){
  const {id}=rule,drain=id==='vampiric-touch';
  const f=fixture(actor,id,rank,{build:rule.handler}),{s,other,q,engine}=f;
  if(!drain)q.targets=[];
  Object.assign(s.units[actor],{hp:1,maxHp:100});
  Object.assign(s.units[other],{hp:60,maxHp:100,ac:12,conSave:0});
  if(mode==='resist')s.units[other].resist=['necrotic'];
  if(mode==='hope')s.effects.push({caster:other,target:actor,instance:9,rank:3,start:90,until:150,
    spell:'beacon-of-hope',concentration:true});
  if(drain){
    assert.throws(()=>engine.quote(s,{...q,targets:[actor]}));
    const far=cold(s);far.units[other].position=p(2,0);assert.throws(()=>engine.quote(far,q));
  }
  const draw=d=>d===20?(mode==='miss'?1:mode==='crit'?20:15):3;
  const {next:n,rec}=pay(f,draw);
  const source=n.effects.find(x=>x.spell===id);
  assert.equal(source.until,n.clock+60);assert.equal(source.caster,actor);
  const expected=!drain||mode==='miss'?0:Math.floor(3*rank*(mode==='crit'?2:mode==='resist'?0.5:1));
  assert.equal(n.units[actor].hp,1+Math.floor(expected/2));assert.equal(n.units[other].hp,60-expected);
  const target=drain?other:actor;
  const use=(st,die=none,change={})=>rule.use(st,{actor,instance:source.instance,revision:st.revision,
    stamp:st.sceneStamp,reviewed:true,turn:st.turnNo,kind:drain?'action':'bonus',target,...change},scene(st,actor),die);
  const at=cold(n);
  if(drain){
    assert.throws(()=>use({...at,turn:{...at.turn,actions:1}},draw));
    at.turn=timing.next(at.turn,actor);at.turnNo++;at.revision++;
  }
  assert.throws(()=>use(at,draw,{revision:at.revision-1}));
  assert.throws(()=>use(at,draw,{turn:0}));
  assert.throws(()=>use(at,draw,{instance:0}));
  assert.throws(()=>use({...at,clock:source.until},draw));
  const suppressed=cold(at);suppressed.effects.find(x=>x.spell===id).suppressed=true;
  assert.throws(()=>use(suppressed,draw));
  const moved=cold(at);moved.units[other].position=p(8,0);
  assert.throws(()=>use(moved,draw,{target:other}));
  const die=mode==='hope'?none:d=>d===20?15:3;
  const out=use(at,die);
  assert.deepEqual(out,use(cold(at),die));assert.deepEqual(out.casters,at.casters);
  assert.equal(out.turn.actions,0);assert.equal(out.turn.bonus,drain);
  assert.throws(()=>use(out,die));
  if(drain)assert.equal(out.lastPulse.report.restored,Math.floor(rank*3/(mode==='resist'?4:2)));
  else assert.equal(out.units[actor].hp,mode==='hope'?13:7);
  return {actor,rank,mode,digest:hash([rec,out])};
}
function run(rule){
  const result=[];
  for(const actor of ['hero','ally']){
    for(let rank=3;rank<=7;rank++)result.push(test(rule,actor,rank,'normal'));
    for(const mode of rule.id==='vampiric-touch'?['miss','crit','resist']:['hope'])result.push(test(rule,actor,3,mode));
  }
  return result;
}
module.exports={run};
