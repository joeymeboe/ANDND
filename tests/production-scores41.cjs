// The campaign creator's 2014 ability methods. No device, campaign or save.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {abilityPlan,rollAbilities}=require('../campaign/game-runtime.cjs').Characters.creator;
const base=([str,dex,con,int,wis,cha])=>({str,dex,con,int,wis,cha});
const plan=(method,values)=>({method,base:base(values),rolls:[]});

test('all 720 standard arrays preserve assignment and apply the human bonus once',()=>{
  let n=0;
  function visit(assigned,pool){
    if(pool.length){
      pool.forEach((v,i)=>visit([...assigned,v],pool.filter((_,k)=>k!==i)));
      return;
    }
    const choice=plan('standard',assigned);
    assert.deepEqual(abilityPlan(choice),{cost:0,remaining:0,scores:base(assigned.map(v=>v+1))});
    assert.deepEqual(choice.base,base(assigned));
    n++;
  }
  visit([],[15,14,13,12,10,8]);
  assert.equal(n,720);
  assert.throws(()=>abilityPlan(plan('standard',[15,15,13,12,10,8])));
  assert.throws(()=>abilityPlan(plan('standard',[16,15,14,13,11,9])));
});

test('point costs are calculated before bonuses, including both two-point increases',()=>{
  const point=values=>abilityPlan(plan('point',values));
  for(const [i,cost] of [0,1,2,3,4,5,7,9].entries()){
    const {scores,cost:spent,remaining}=point([8+i,8,8,8,8,8]);
    assert.deepEqual([scores.str,spent,remaining],[9+i,cost,27-cost]);
  }
  assert.equal(point([15,15,15,8,8,8]).remaining,0);
  assert.equal(point([13,13,13,12,12,12]).remaining,0);
  assert.equal(point([14,14,14,13,8,8]).remaining,1);
  assert.throws(()=>point([15,15,15,9,8,8]));
  for(const n of [7,16,10.5,'9'])assert.throws(()=>point([n,8,8,8,8,8]));
});

test('rolled totals, duplicate values, reassignment and cold read retain the six original pools',()=>{
  const dice=[[1,1,1,1],[2,6,2,6],[6,3,6,1],[6,6,6,6],[4,3,6,4],[4,1,1,2]];
  const stream=dice.flat();
  const roll=rollAbilities(()=>stream.shift());
  assert.deepEqual(stream,[]);
  assert.deepEqual(roll,{method:'roll',base:base([3,14,15,18,14,7]),rolls:dice});
  roll.base=base([18,3,14,15,7,14]);
  const snapshot=JSON.stringify(roll);
  const checked=abilityPlan(roll);
  assert.deepEqual(checked,{scores:base([19,4,15,16,8,15]),cost:0,remaining:0});
  assert.deepEqual(abilityPlan(JSON.parse(snapshot)),checked);
  assert.equal(JSON.stringify(roll),snapshot);
  assert.throws(()=>abilityPlan({...roll,base:base([18,3,14,15,7,15])}));
  for(const bad of [0,7,1.5,'6',null,undefined])assert.throws(()=>rollAbilities(()=>bad));
  for(const edit of [
    p=>p.rolls.pop(),p=>p.rolls[1].push(1),p=>delete p.rolls[0][0],
    p=>p.rolls[0][0]=2,p=>p.rolls[0][0]=0,p=>p.rolls[0][0]='1',
    p=>p.rolls[0][0]=7,p=>p.rolls[0][0]=1.5,p=>p.method='manual'
  ]){
    const p=JSON.parse(snapshot);edit(p);assert.throws(()=>abilityPlan(p));
  }
});

test('the default die rejects out-of-range entropy and review never draws again',t=>{
  const bytes=[252,253,254,255,0,1,2,3,4,251,...Array(18).fill(6)];
  const random=t.mock.method(globalThis.crypto,'getRandomValues',buffer=>{
    assert(bytes.length);buffer[0]=bytes.shift();return buffer;
  });
  const p=rollAbilities();
  assert.deepEqual(p.rolls.flat(),[1,2,3,4,5,6,...Array(18).fill(1)]);
  assert.deepEqual(abilityPlan(p),abilityPlan(structuredClone(p)));
  assert.equal(random.mock.callCount(),28);
});

test('manual scores cover the natural roll range and never accept missing or derived fields',()=>{
  const p=plan('manual',[3,4,9,10,17,18]);
  assert.deepEqual(abilityPlan(p),{scores:base([4,5,10,11,18,19]),cost:0,remaining:0});
  for(const n of [2,19,NaN,Infinity,8.5,null,'12',true])assert.throws(()=>abilityPlan(plan('manual',[n,4,9,10,17,18])));
  for(const bad of [null,{},[],{...p,scores:p.base},{...p,base:{str:8}},
    {...p,base:{...p.base,luck:8}},{...p,method:'bonus'},{...p,rolls:null},{...p,rolls:[[]]}])
    assert.throws(()=>abilityPlan(bad));
});
