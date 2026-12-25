// Chat 2's independent 2014 hand-r3 ledger. Keep the expected arithmetic
// outside the engine and feed only the inputs into each resolver.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const R=require('../../campaign/spell-engine/rolls.cjs');
const W=require('../../campaign/spell-world/targets.cjs');
const F=require('../spell-world/scenes.cjs');
const raw=readFileSync(require.resolve('../spell-world/expected-rolls.json'));
const ledger=JSON.parse(raw);

// Check who requested each draw, the die size, and full tape consumption.
// An extra draw must fail even if it happens to be another d20.
function tape(groups){
  const expected=groups.flatMap(([id,sides,values])=>values.map(value=>({id,sides,value})));
  const seen=[];
  return {
    for:id=>sides=>{
      const next=expected[seen.length];
      assert.ok(next,'unexpected draw for '+id);
      assert.deepEqual({id,sides},{id:next.id,sides:next.sides});
      seen.push({id,sides,value:next.value});
      return next.value;
    },
    done:()=>assert.deepEqual(seen,expected)
  };
}

test('hand-r3 · eleven ordered checks including measured cover, repeat saves and consent',()=>{
  assert.equal(createHash('sha256').update(raw).digest('hex'),
    'c6a79a0b3a9f30d03fcd1eada4c4b96f7e091acec86a2b3178b318307c7c010d');
  assert.equal(ledger.edition,'2014-world-r3');
  assert.equal(ledger.checks.length,11);
  const binding=W.bind(F.board(),'hero',F.split,F.order);
  const {ids,cover}=W.verify(binding,F.board(),'hero',F.split,F.order);
  assert.deepEqual(ids,['second','first']);
  const draws=tape(ledger.checks.map(c=>[c.id,20,c.die]));
  for(const [index,c] of ledger.checks.entries()){
    const {id,kind,mod,advantage,disadvantage,requiresConsent,willing}=c;
    let dc=c.dc;
    if(index<2){
      assert.equal(c.actor,binding.actor);
      assert.equal(c.target,ids[index]);
      assert.equal(cover[index],c.cover??0);
      dc=15+cover[index]; // Both targets have base AC 15.
    }
    const out=R.resolve({kind,dc,mod,advantage,disadvantage,requiresConsent,willing},draws.for(id));
    const expected={die:c.die,passes:c.passes};
    if(kind!=='automatic')Object.assign(expected,{kept:c.kept,extra:[],mod:c.mod,
      dc:c.dc,total:c.total,crit:c.crit??false});
    assert.deepEqual(out,expected,id);
  }
  draws.done();
});

function victim({hp,temp,max,resist,immune,vulnerable}){
  return {hp,temp,maxHp:max??hp,resist,immune,vulnerable};
}
function damage(unit,parts,options){
  const before=structuredClone(unit),result=R.damage(unit,parts,options);
  assert.deepEqual(unit,before);
  assert.equal(result.death,false);
  return result;
}
function typedRolls(row,counts){
  const draws=tape(row.rolls.map(r=>[r.type,r.sides,r.dice]));
  const parts=row.rolls.map(({type,sides,dice,flat,sum},i)=>{
    const out=R.dice(draws.for(type),sides,counts[i],flat);
    assert.deepEqual(out,{values:dice,sum},type);
    return {type,sum:out.sum};
  });
  draws.done();
  return parts;
}
function checkTotals(out,row){
  assert.equal(out.damage,row.damage,row.id);
  assert.equal(out.afterTemp,row.afterTemp??row.temp,row.id);
  assert.equal(out.afterHP,row.afterHP,row.id);
  assert.equal(out.failures,0,row.id);
}

for(const row of ledger.damage)test('hand-r3 · '+row.id,()=>{
  switch(row.id){
    case 'shared': {
      const parts=typedRolls(row,[8]);
      for(const target of row.targets){
        const out=damage(victim(target),parts,{savedHalf:target.savedHalf});
        assert.deepEqual(out.entries,[{type:'fire',raw:27,afterSave:target.afterSave??27,value:target.damage}]);
        checkTotals(out,target);
      }
      break;
    }
    case 'mixed': {
      const parts=typedRolls(row,[2,1,1]);
      const out=damage(victim(row),parts);
      assert.deepEqual(out.entries,row.rolls.map(({type,sum},i)=>({type,raw:sum,afterSave:sum,value:row.parts[i]})));
      checkTotals(out,row);
      break;
    }
    case 'critical': {
      const draws=tape([[row.id,row.sides,row.dice]]);
      const roll=R.dice(draws.for(row.id),row.sides,row.baseDice,row.flat,true);
      draws.done();
      assert.deepEqual(roll,{values:row.dice,sum:row.damage});
      checkTotals(damage(victim(row),[{type:'force',sum:roll.sum}],{crit:true}),row);
      break;
    }
    case 'separate': {
      const unit=victim(row),draws=tape(row.dice.map((values,i)=>[i,row.sides,values]));
      const parts=row.attackOrder.map((result,i)=>{
        if(result==='miss')return 0;
        assert.equal(result,'hit');
        const roll=R.dice(draws.for(i),row.sides,2);
        assert.deepEqual(roll.values,row.dice[i]);
        const out=damage(unit,[{type:'force',sum:roll.sum}]);
        unit.hp=out.afterHP;
        unit.temp=out.afterTemp;
        return out.damage;
      });
      draws.done();
      assert.deepEqual(parts,row.parts);
      assert.equal(unit.hp,row.afterHP);
      assert.equal(unit.temp,row.temp);
      break;
    }
    case 'cap-healing': {
      const unit=victim(row),draws=tape([[row.id,row.sides,row.dice]]);
      const roll=R.dice(draws.for(row.id),row.sides,1,row.flat);
      draws.done();
      assert.deepEqual(roll,{values:row.dice,sum:9});
      assert.equal(R.heal(unit,roll.sum),row.healed);
      assert.equal(unit.hp,row.afterHP);
      assert.equal(unit.temp,row.afterTemp);
      break;
    }
    case 'downed':
    case 'downed-critical': {
      const out=damage(victim(row),[{type:'force',sum:row.damage}],{crit:row.critical});
      assert.equal(out.damage,row.damage);
      assert.equal(out.afterHP,row.afterHP);
      assert.equal(out.afterTemp,row.temp);
      assert.equal(row.failures+out.failures,row.afterFailures);
      break;
    }
    default: assert.fail('Unscored ledger case '+row.id);
  }
});
