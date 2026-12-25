'use strict';
const {fixture,pay,assert,eq,none,reject,event,change,replay,advance,dismiss,Conditions,p,report,hash}=require('./haste.cjs');
const h=require('../../../campaign/spell-levels/3/bestow-curse.cjs');
const {current}=require('../../../campaign/spell-focus.cjs');
const {abilityCheck}=require('../../../campaign/spell-support.cjs');
const {save}=require('../../../campaign/spell-engine/saves.cjs');
function room(actor,rank,curse='ability',counter=false){
  const f=fixture(actor,h.id,rank,counter);
  f.a.curse=curse;
  if(curse==='ability')f.a.ability='wis';
  return f;
}
function test(actor,rank){
  const f=room(actor,rank),{s,other,a}=f;
  a.touch=false;reject(f);a.touch=true;
  s.units[other].position=p(2,0);reject(f);s.units[other].position=p(1,0);
  a.curse='other';reject(f);a.curse='ability';
  a.ability='speed';reject(f);a.ability='wis';
  const r=pay(f,()=>1),n=r.next;
  const seconds=[60,600,28800,28800,86400][rank-3];
  eq(n.effects[0].until-n.clock,seconds);
  eq(!!current(n,actor),rank<5);
  if(rank<5)eq(dismiss(n,actor).effects,[]);
  eq(advance(n,seconds).effects,[]);
  eq(save(n,other,'wis',15,0,()=>8).die,[8,8]);
  eq(abilityCheck(n,other,{dc:10,mod:2,ability:'wis'},()=>9).die,[9,9]);
  eq(abilityCheck(n,other,{dc:10,mod:2,ability:'dex'},()=>9).die,[9]);
  const off=structuredClone(n);
  Conditions.remove(off,other,n.effects[0].conditionId);eq(off.effects,[]);
  eq(pay(f,()=>20).next.effects,[]);
  const attack=pay(room(actor,rank,'attacks'),()=>1).next;
  assert(Conditions.cursed(attack,other,'attacks',actor)&&!Conditions.cursed(attack,other,'attacks','watcher'));
  const lost=change(pay(room(actor,rank,'lost-turn'),()=>1).next,other);
  const start=event(lost,other,'start-turn',actor,{turn:lost.turnNo});
  const fail=replay(lost,t=>h.start(t,start,()=>1));
  eq(fail.turn.actions,0);assert(fail.turn.bonus&&fail.effects.length===1);
  assert.throws(()=>h.start(fail,{...start,revision:fail.revision},none));
  eq(h.start(lost,start,()=>20).turn.actions,1);
  const d=pay(room(actor,rank,'damage'),()=>1).next;
  d.units[other].resist=['necrotic'];
  const hit=event(d,actor,'damage',actor,{target:other,landed:true,serial:1,attack:true,crit:true,
    parts:[{type:'force',sum:5}]});
  const resolved=replay(d,t=>h.hit(t,hit,()=>7));
  eq(resolved.lastCurse.event.delta.damage,12);
  assert.throws(()=>h.hit(d,{...hit,actor:other},none));
  assert.throws(()=>h.hit(d,{...hit,landed:false},none));
  assert.throws(()=>h.hit(resolved,{...hit,revision:resolved.revision},none));
  eq(h.hit(d,{...hit,crit:false,attack:false,spell:'magic-missile'},()=>7).lastCurse.event.delta.damage,8);
  f.room=()=>room(actor,rank,'ability',true);
  return report(f,r,{seconds,waste:hash(fail.lastCurse),damage:hash(resolved.lastCurse)});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',3)));
