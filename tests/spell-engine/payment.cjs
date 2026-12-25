// Shared payment vectors. The host supplies the profile independently of a
// quoted decision. No class list, catalog record or input request is a grant.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {library,pilot,scene}=require('./pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const bolt=require('../../campaign/spell-levels/0/fire-bolt.cjs');
const hold=require('../../campaign/spell-levels/2/hold-person.cjs');
const engine=create(library,scene,[bolt,hold]);
function use(actor,input,id,rank,mode,provider='class'){
  const {state,choice}=pilot(actor);
  state.context='field';
  state.units.guardian.saves={wis:2};
  state.units.guardian.hp=state.units.guardian.maxHp=120;
  const caster=derive(library,{actor,mods:{wis:4,cha:3,int:3},...input});
  state.casters[actor]={...caster,components:{freeHands:2,canSpeak:true,armorProficient:true,focusTypes:[],
    items:[{id:'token',type:'components',quantity:1},{id:'book',type:'book',quantity:1},
      {id:'dust',type:'diamond-dust',quantity:1,copper:10000}]}};
  const targets=id==='detect-magic'?[]:['fire-bolt','hold-person'].includes(id)?['guardian']:[actor];
  if(id==='greater-restoration'){state.units[actor].exhaustion=1;choice.condition='exhaustion'}
  const q={...choice,id,targets,rank,mode,provider};
  const saved=structuredClone(state),p=engine.plan(state,q);
  assert.deepEqual(engine.quote(state,q),p.approval);
  assert.deepEqual(engine.plan(state,q),p);
  assert.deepEqual(state,saved);
  assert.equal(p.rank,rank);
  const before=caster.pools;
  let after=engine.commit(state,q,p.approval,null,()=>2);
  assert.throws(()=>engine.commit(after,q,p.approval,null,()=>2));
  if(p.start.seconds){
    assert.equal(p.debit.when,'completion');
    assert.deepEqual(after.casters[actor].pools,before);
    const interrupted=engine.progress(after,after.revision,1,true,()=>2);
    assert.deepEqual(interrupted.casters[actor].pools,before);
    after=engine.progress(after,after.revision,p.start.seconds,false,()=>2);
  }else assert.equal(p.debit.when,'confirmation');
  const key=p.debit.pool;
  if(key){
    assert.equal(p.debit.before,before[key].remaining);
    assert.equal(p.debit.after,before[key].remaining-1);
  }else assert.deepEqual([p.debit.before,p.debit.after,p.debit.units],[null,null,0]);
  for(const [k,b] of Object.entries(before))
    assert.equal(after.casters[actor].pools[k].remaining,b.remaining-Number(k===key));
  assert.deepEqual(state,saved);
  return {state,q,p,after};
}
for(const actor of ['hero','ally']){
  test(actor+' · slot and material debit vectors',()=>{
    const spells=['cure-wounds','greater-restoration','regenerate'];
    const cleric={level:13,cls:'cleric',learned:spells,prepared:spells};
    for(let rank=1;rank<=7;rank++){
      const {p,after}=use(actor,cleric,'cure-wounds',rank,'slot');
      assert.equal(p.debit.pool,'slot-'+rank);
      assert.deepEqual(p.parameters.heal,{count:rank,sides:8,flat:4});
      assert.equal(after.last.rolls.length,rank);
    }
    const {p,after,q,state}=use(actor,cleric,'greater-restoration',5,'slot');
    assert.deepEqual(p.debit.items,[{id:'dust',quantity:1}]);
    assert.equal(after.casters[actor].components.items[2].quantity,0);
    assert.throws(()=>engine.plan(state,{...q,rank:4}));
    const long=use(actor,cleric,'regenerate',7,'slot').p;
    assert.equal(long.start.seconds,60);
    assert.equal(long.debit.pool,'slot-7');
  });
  test(actor+' · thresholds, ritual, independent use and pact rank',()=>{
    for(const [characterLevel,count] of [[4,1],[5,2],[10,2],[11,3],[16,3],[17,4]]){
      const {p}=use(actor,{level:1,cls:'wizard',characterLevel,cantrips:['fire-bolt']},'fire-bolt',0,'cantrip');
      assert.equal(p.parameters.hit.count,count);
      assert.equal(p.debit.pool,null);
    }
    const ritual=use(actor,{level:1,cls:'wizard',learned:['detect-magic'],rituals:['detect-magic']},
      'detect-magic',1,'ritual').p;
    assert.equal(ritual.start.seconds,606);
    assert.equal(ritual.debit.pool,null);
    const grant={id:'gift',spell:'cure-wounds',rank:1,ability:'cha',max:1,reset:'long'};
    const feature=use(actor,{level:3,cls:'bard',features:[grant]},'cure-wounds',1,'use','feature-gift');
    assert.equal(feature.p.debit.pool,'feature-gift');
    assert.equal(feature.p.parameters.heal.flat,3);
    const pact=use(actor,{level:9,cls:'warlock',learned:['hold-person']},'hold-person',5,'slot');
    assert.equal(pact.p.debit.pool,'pact');
    assert.equal(pact.p.parameters.target.max,4);
    assert.throws(()=>engine.plan(pact.state,{...pact.q,rank:2}));
  });
}
test('a different positive opening balance invalidates a stale approval even on the same revision',()=>{
  const {state,choice,quote}=pilot('hero');
  state.casters.hero.pools['slot-1'].remaining=1;
  const before=structuredClone(state);
  assert.throws(()=>engine.commit(state,choice,quote,null,()=>2),/confirmation changed/);
  assert.deepEqual(state,before);
});
