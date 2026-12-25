// 2014 PHB class advancement through level 3. Synthetic choices only.
// The DM controls when a selection may be applied to a real play.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {Characters:C,Area:A,DMRules:R}=require('../campaign/game-runtime.cjs');
const K=C.creator2,G=C.growth,rules=require('../campaign/production-rules.cjs').createRules(C);
const copy=structuredClone;
const stats={ // level 2/3 fixed gain for default build, third level HP, default extra resources
  barbarian:[9,32,'rage',3],bard:[7,24,'bardic-inspiration',3],cleric:[7,24,'channel-divinity',1],
  druid:[7,24,'wild-shape',2],fighter:[8,28,'surge',1],monk:[7,24,'ki',3],
  paladin:[8,28,'lay-on-hands',15],ranger:[8,28],rogue:[7,24],
  sorcerer:[7,23,'sorcery-points',3],warlock:[7,24],wizard:[6,20,'recovery',1]
};
function proposal(actor,picks={}){
  const level=actor.level+1;
  return {level,picks:G.options(actor,level,picks).picks};
}
const grow=(actor,picks)=>G.apply(actor,proposal(actor,picks));
const starting=(cls,id='hero')=>K.actor(K.defaults(cls),id);
function slots(cls,level){
  if(['barbarian','rogue','monk','fighter'].includes(cls))return [0,0,0];
  if(['paladin','ranger'].includes(cls))return [level,0,0];
  if(cls==='warlock')return level===2?[2,0,0]:[0,2,0];
  return level===2?[3,0,0]:[4,2,0];
}
test('all 12 classes at both roles and both levels keep injuries, spent dice, class balances and equipment',()=>{
  for(const cls of Object.keys(stats))for(const id of ['hero','ally']){
    const [gain,hp,resource,max]=stats[cls];
    let a=starting(cls,id);
    const gear=copy(a.inventory),starter=copy(a);
    for(const level of [2,3]){
      const p=C.profile(a);
      a.hp=p.maxHp-4;a.hitDice=0;a.slots=a.slots.map(()=>0);
      a.wind=0;a.recovery=0;a.surge=0;
      for(const k of Object.keys(a.resources))a.resources[k]=0;
      const before=copy(a),step=proposal(a);
      const b=G.apply(a,step),q=C.profile(b);
      assert.deepEqual(a,before);
      assert.equal(b.level,level);assert.equal(b.id,id);
      assert.equal(b.hp,a.hp+gain,cls);assert.equal(q.maxHp-b.hp,4);
      assert.equal(b.hitDice,1);
      assert.equal(b.wind,0);assert.equal(b.recovery,0);
      assert.equal(b.surge,cls==='fighter'&&level===2?1:0);
      for(const [k,n] of Object.entries(b.resources))
        assert.equal(n,q.resourceLimits[k].max-(p.resourceLimits[k]?.max||0),k);
      assert.deepEqual(q.maxSlots,slots(cls,level));
      assert.deepEqual(b.slots,cls==='warlock'?(level===2?[1,0,0]:[0,0,0]):
        q.maxSlots.map((n,i)=>n-p.maxSlots[i]));
      assert.deepEqual(b.inventory,gear);
      assert.deepEqual(b.scores,starter.scores);
      assert.deepEqual(A.parse(A.canonical(b)),b);
      assert.deepEqual(C.validate(copy(b)),b);
      assert.deepEqual(C.profile(copy(b)),q);
      assert.deepEqual(R.fromCharacter(C,b).skills,q.trained);
      assert.throws(()=>G.apply(b,step));
      assert.throws(()=>G.apply(a,{...step,bonus:1}));
      assert.throws(()=>G.apply(a,{...step,picks:{...step.picks,unknown:['x']}}));
      assert.throws(()=>G.apply({...a,hp:0},step));
      assert.throws(()=>G.apply(a,{...step,level:level+1}));
      for(const k of Object.keys(step.picks)){
        const bad=copy(step);delete bad.picks[k];assert.throws(()=>G.apply(a,bad));
        const changed=copy(b);changed.advances.at(-1).picks[k]=['invalid'];
        assert.throws(()=>C.validate(changed));
      }
      const restored=C.longRest(b);
      assert.equal(restored.hp,q.maxHp);assert.deepEqual(restored.slots,q.maxSlots);
      assert.deepEqual(restored.prepared,b.nextPrepared);
      if(level===3){
        assert.equal(q.maxHp,hp);
        if(resource)assert.equal(restored[resource]??restored.resources[resource],max,cls);
        assert.throws(()=>G.options(b,4));
      }
      a=b;
    }
  }
});
test('all subclass choices survive cold reads, including timing of new preparations',()=>{
  let count=0;
  for(const cls of Object.keys(stats)){
    const first=starting(cls),choices=(a,id)=>Object.keys(G.options(a,a.level+1).fields.find(f=>f.id===id)?.options||{});
    const branch=a=>{
      const options=choices(a,'growth-subclass');
      return options.length?options.map(k=>grow(a,{'growth-subclass':[k]})):[grow(a)];
    };
    for(const second of branch(first))for(const third of branch(second)){
      count++;
      const p=C.profile(third);
      assert.deepEqual(C.profile(A.parse(A.canonical(third))),p);
      assert.deepEqual(C.longRest(third).prepared,third.nextPrepared);
      if(third.subclass==='champion')assert.equal(p.crit,19);
      if(['arcane-trickster','eldritch-knight'].includes(third.subclass)){
        assert.deepEqual(p.maxSlots,[2,0,0]);assert.equal(p.casting,'int');
        assert.equal(third.prepared.length,3);
      }
      if(cls==='monk')assert.equal(p.speed,8);
    }
  }
  assert.ok(count>=31);
  const wizard=starting('wizard'),second=grow(wizard),third=grow(second);
  assert.deepEqual(third.prepared,wizard.prepared);
  assert.equal(third.nextPrepared.length,6);
  const rested=C.longRest(second),b=grow(rested);
  assert.deepEqual(b.prepared,rested.prepared);
  assert.equal(b.prepared.length,5);
  assert.equal(C.longRest(b).prepared.length,6);
  assert.equal(b.learned.length,10);
  assert.ok(C.profile(grow(starting('paladin'))).ac===19);
  assert.equal(C.profile(grow(grow(starting('rogue')))).sneakDice,2);
});
test('Bard proficiency bonuses match a separately computed DM check',()=>{
  const two=grow(starting('bard')),three=grow(two);
  for(const a of [two,three]){
    const p=C.profile(a);
    for(const skill of Object.keys(C.skillAbilities)){
      const ability=C.skillAbilities[skill],trained=p.trained.includes(skill);
      const expected=p.mods[ability]+(p.expertise.includes(skill)?4:trained?2:1);
      assert.equal(p.skills[skill],expected);
      const r=rules.compare(a,{kind:'skill',ability,skill,dc:11},[9]);
      assert.equal(r.modifier,expected);
    }
  }
});
test('style, HP and resources are per actor, including ancestry and pact slots',()=>{
  const warlock=starting('warlock'),ally=starting('fighter','ally'),same=copy(ally);
  const next=grow(warlock);next.slots[0]--;
  const tome=grow(next,{'growth-boon':['tome']});
  assert.deepEqual(tome.slots,[0,1,0]);assert.deepEqual(C.shortRest(tome).slots,[0,2,0]);
  assert.deepEqual(ally,same);
  const d=K.adjust({...K.defaults('sorcerer'),origin:'Dwarf'});
  const dwarf=K.actor(d,'ally'),p=C.profile(dwarf);
  assert.equal(grow(grow(dwarf)).hp,3*p.mods.con+20);
  const edited=copy(tome);edited.resources.forged=1;
  assert.throws(()=>C.validate(edited));
});
