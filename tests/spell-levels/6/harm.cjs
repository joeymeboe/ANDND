'use strict';
const assert=require('node:assert/strict');
const {fixture,pay,none}=require('../../spell-world/authority.cjs');
const {cold,hash}=require('../../spell-world/knowledge.cjs');
const h=require('../../../campaign/spell-levels/6/harm.cjs');
const support=require('../../../campaign/spell-support.cjs');
const feast=require('../../../campaign/spell-levels/6/heroes-feast.cjs');
function cast(actor,rank,pass,low=false){
  const f=fixture(actor,h.id,rank,{build:h.handler}),{s,q,other,engine}=f,u=s.units[other];
  Object.assign(u,{hp:low?9:90,maxHp:100});
  u.saves.con=0;
  const bad=cold(s);bad.units[other].temp=-1;
  assert.throws(()=>engine.quote(bad,q));
  const unseen=cold(s);unseen.units[other].hidden=true;
  assert.throws(()=>engine.quote(unseen,q));
  const applied=cold(s);applied.units[other].conditions.push({kind:'disease',spell:h.id});
  assert.throws(()=>engine.quote(applied,q));
  if(pass)u.resist=['necrotic'];
  const r=pay(f,d=>d===20?(pass?20:1):3),n=r.next,t=n.units[other];
  const amount=low?8:pass?10:42;
  assert.equal(n.last.rolls.length,15);
  assert.equal(t.hp,u.hp-amount);
  assert.equal(t.maxHp,pass?100:100-amount);
  assert.equal(t.conditions.length,Number(!pass));
  if(!pass){
    const b=cold(n);
    b.clock+=3599;h.expire(b);assert.equal(b.units[other].maxHp,100-amount);
    b.clock++;h.expire(b);h.expire(b);
    assert.equal(b.units[other].maxHp,100);assert.equal(b.units[other].hp,t.hp);
    if(process.argv[2]!=='direct'){
      const life=cold(n);support.advance(life,3600);
      assert.equal(life.units[other].maxHp,100);assert.equal(life.units[other].hp,t.hp);
      const less=cold(n),condition=t.conditions[0].id;
      support.apply(less,{actor,targets:[other],id:'lesser-restoration',condition},{},none);
      assert.equal(less.units[other].maxHp,100);assert.deepEqual(less.units[other].conditions,[]);
      const heal=cold(n);
      support.apply(heal,{actor,targets:[other],id:'heal'},{heal:{flat:70,count:0,sides:0}},none);
      assert.equal(heal.units[other].maxHp,100);assert.equal(heal.units[other].hp,Math.min(100,t.hp+70));
    }
    const meal=cold(n);meal.feasts={table:{actor,place:'room',stamp:'room',ready:100}};meal.clock=3700;
    const clean=feast.eat(meal,{revision:n.revision,actor,instance:'table',stamp:'room'},
      {instance:'table',confirmed:true,start:100,stamp:'room',fullHour:[other]},()=>2);
    assert.equal(clean.units[other].maxHp,104);assert.deepEqual(clean.units[other].conditions,[]);
  }
  return {actor,rank,pass,low,amount,digest:hash(r.rec)};
}
if(require.main===module){
  const direct=process.argv[2]==='direct';
  console.log(JSON.stringify(['hero','ally'].flatMap(k=>[6,7].flatMap(r=>[
    cast(k,r,false),cast(k,r,true),...direct?[]:[cast(k,r,false,true)]]))));
}
