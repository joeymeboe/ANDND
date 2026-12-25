'use strict';
const assert=require('node:assert/strict');
const W=require('../campaign/dm-spell-wands.cjs'),A=require('../campaign/spell-access.cjs');
const {pilot,scene,library}=require('./spell-engine/pilot.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const Hold=require('../campaign/spell-levels/5/hold-monster.cjs');
const Hero=require('../campaign/spell-levels/2/hold-person.cjs');
const engine=create(library,scene,[Hold,Hero]);
const cold=x=>JSON.parse(JSON.stringify(x));
const never=()=>assert.fail('unearned roll');
const groups={
  276:[['hold-person',2,2,17],['hold-monster',5,5,17]],
  279:[['fireball',3,1,15,7]],280:[['lightning-bolt',3,1,15,7]],
  281:[['detect-magic',1,1,null]],282:[['magic-missile',1,1,null,7]],
  284:[['polymorph',4,1,15]],285:[['web',2,1,15]]
};
const traces=[];let checks=0;
for(const actor of ['hero','ally']){
 const {state,other,choice}=pilot(actor),p=state.casters[actor];
 const item=(group,remaining)=>({group:'dmg-item-'+group,remaining,instance:'focus',holder:actor,held:true,
   ...([281,282].includes(+group)?{}:{attunementVerified:true,attunedTo:actor,spellcasterVerified:true})});
 for(const [group,spells] of Object.entries(groups)){
  const max=group==='281'?3:7,exhaust=group!=='281';
  for(let remaining=0;remaining<=max;remaining++){
    const w=item(group,remaining),expected=[];
    for(const [id,level,cost,dc,limit=level] of spells){
      for(let rank=level;rank<=limit&&rank-level+cost<=remaining;rank++)
        expected.push([id,rank,rank-level+cost,dc]);
    }
    assert.deepEqual(W.offers(w,actor).map(x=>[x.id,x.rank,x.charges,x.dc]),expected);
    for(const [id,rank,charges] of expected){
      const proj=W.project(p,w,id),g=A.funding(proj,id).find(x=>x.rank===rank&&x.itemInstance);
      assert.equal(g.charges,charges);
      const paid=A.spend(proj,g),q={...g,actor};
      for(const roll of [1,2]){
        const last=exhaust&&remaining===charges;
        const settled=W.settle([w],proj,paid,q,last?(s=>{assert.equal(s,20);return roll}):never);
        assert.equal(!!settled.items[0].destroyed,last&&roll===1);
        assert.equal(settled.items[0].remaining,remaining-charges);
        assert.deepEqual(settled.caster,p);
        assert.throws(()=>W.settle(settled.items,proj,paid,q,never));
      }
      assert.throws(()=>W.settle([w,w],proj,paid,q,never));
      assert.throws(()=>W.project(proj,w,id));
      assert.throws(()=>W.settle([w],proj,proj,q,never));
    }
    const dawn={verified:true,instance:w.instance,kind:'dawn',day:7};
    const {item:next}=W.recharge(w,dawn,remaining===max?never:d=>{
      assert.equal(d,exhaust?6:3);return 2;
    });
    assert.equal(next.remaining,Math.min(max,remaining+(exhaust?3:2)));
    assert.throws(()=>W.recharge(next,dawn,never));
    assert.throws(()=>W.recharge(next,{...dawn,day:8,kind:'long'},never));
    checks++;
  }
 }
 for(const [id,rank,remaining] of [['hold-monster',5,7],['hold-person',2,2]]){
   const w=item(276,remaining);
   const s=cold(state),q={...choice,id,actor,rank,mode:'use',provider:'item-focus',targets:['guardian']};
   s.spellItems=[w];s.casters[actor]=W.project(p,w,id);
   s.casters[actor].components={canSpeak:false,freeHands:0,focusTypes:[],items:[],armorProficient:true};
   s.units.guardian.saves={wis:0};
   const offer=engine.quote(s,q);
   const commit=(state,die)=>engine.commit(state,q,offer,null,sides=>{assert.equal(sides,20);return die});
   const before=cold(s),res=commit(s,16);
   assert.deepEqual(res,commit(cold(s),16));assert.deepEqual(before,s);
   assert.equal(res.effects[0].dc,17);assert.equal(res.last.events[0].save.total,16);
   assert.equal(commit(s,17).effects.length,0);
   assert.equal(res.turn.actions,0);assert.equal(res.casters[actor].pools['slot-1'].remaining,2);
   assert.throws(()=>engine.commit(res,q,offer,null,never));
   for(const change of [{attunedTo:other},{held:false},{holder:other},{destroyed:true},
      {spellcasterVerified:false},{attunementVerified:false},{remaining:1},{group:'dmg-item-285'}])
     assert.throws(()=>engine.commit({...s,spellItems:[{...w,...change}]},q,offer,null,never));
   const t=W.settle([w],s.casters[actor],res.casters[actor],q,()=>2);
   if(rank===5)assert.deepEqual(W.offers(t.items[0],actor).map(x=>x.id),['hold-person']);
   else assert.equal(W.offers(t.items[0],actor).length,0);
   traces.push({actor,id,rank,dc:17,before:remaining,after:t.items[0].remaining,miss:17,held:16});
 }
 assert.throws(()=>W.offers(item(287,7),actor));
}
console.log(JSON.stringify({checks,traces}));
