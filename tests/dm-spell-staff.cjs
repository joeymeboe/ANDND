'use strict';
const assert=require('node:assert/strict');
const S=require('../campaign/dm-spell-staff.cjs');
const A=require('../campaign/spell-access.cjs');
const {rows}=require('../campaign/dm-spell-staff.json');
const {index}=require('./dm-spell-grants.cjs'),g=index().groups;
const {library:lib,pilot,scene}=require('./spell-engine/pilot.cjs');
const {caster}=require('./dm-spell-mage.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const {cold,seats}=require('./dm-spell-upper.cjs');
const hold=require('../campaign/spell-levels/5/hold-monster.cjs');
const no=()=>assert.fail('unexpected draw');
const profile=(actor,cls)=>A.derive(lib,{actor,cls,level:3,mods:{int:2,wis:3,cha:4}});
const owner=(r,actor,remaining)=>({group:r.id,instance:'wood',remaining,holder:actor,
  held:true,attunedTo:actor,attunementVerified:true,propertiesActive:true});
const types=['bard','cleric','druid','sorcerer','warlock','wizard','paladin','fighter'];
const allowed=['012345','2345','2345','012','345','012345','345','2'];
const held=['awaken','conjure-elemental'];
const coverage={groups:0,refs:0,rankChoices:0,balances:0,paid:0,free:0,refusals:0};
function deny(f){assert.throws(f);coverage.refusals++}
function check(){
 for(const [i,r] of rows.entries()){
  const prior=g.get(r.id);assert.equal(prior.page,r.page);
  assert.equal(prior.review,'item-association');coverage.groups++;
  assert.deepEqual(r.classes,[...allowed[i]].map(n=>types[n]));
  const right=prior.routes.flatMap((t,i)=>t.spells.map(id=>[i+1,id,t.castRank??lib.lookup(id).level,
    t.usage[0]==='will'?0:Number(t.usage[1])]));
  coverage.refs+=right.length;
  if(r.id==='dmg-item-236')right.splice(1,0,...[2,3,4].map(n=>[1,'cure-wounds',n,n]));
  assert.deepEqual(r.bindings,right);coverage.rankChoices+=right.length;
  for(const actor of seats){
    const other=seats.find(k=>k!==actor),p=profile(actor,r.classes[0]),full=owner(r,actor,r.max);
    for(const [n,cls] of types.entries()){
      const b=profile(actor,cls);
      if(!allowed[i].includes(String(n)))deny(()=>S.offers(b,full));
      else assert(S.offers(b,full).every(x=>x.dc===b.dc));
    }
    for(const patch of [{holder:other},{held:false},{attunedTo:other},{attunementVerified:false},
      {group:'dmg-item-278'},{propertiesActive:false},{retired:'mundane'},{remaining:-1},{remaining:r.max+1}])
      deny(()=>S.offers(p,{...full,...patch}));
    for(let left=0;left<=r.max;left++){
      const item=owner(r,actor,left),list=S.offers(p,item);
      coverage.balances++;
      assert.deepEqual(list.map(x=>[x.id,x.rank,x.charges||0]),right.filter(x=>x[3]<=left).map(x=>x.slice(1)));
      const dawn={instance:item.instance,day:8,kind:'dawn',verified:true};
      const next=S.dawn(item,dawn,d=>d);
      assert.equal(next.item.remaining,Math.min(r.max,left+r.recharge[0]*r.recharge[1]+r.recharge[2]));
      deny(()=>S.dawn(next.item,dawn,no));deny(()=>S.dawn(item,{...dawn,kind:'long'},no));
    }
    for(const [n,id,rank,charges] of right){
      const item=owner(r,actor,charges);
      if(held.includes(id)){deny(()=>S.project(p,item,id));continue}
      const start=S.project(p,item,id);
      const choice=A.funding(start,id).find(x=>x.rank===rank);
      assert.equal(choice.staffRoute,r.id+'/'+n);assert.equal(choice.charges||0,charges);
      const after=A.spend(start,choice);
      const debit={before:charges||null,after:charges?0:null,pool:choice.pool,units:charges};
      const state={casters:{[actor]:start},spellItems:[item]};
      assert(S.exempt(state,actor,choice,debit));
      deny(()=>S.exempt(state,actor,{...choice,dc:30},debit));
      deny(()=>S.exempt({...state,spellItems:[item,item]},actor,choice,debit));
      const q={actor,id,provider:choice.provider,mode:choice.mode,rank};
      const run=draw=>S.settle([cold(item)],cold(start),cold(after),q,draw);
      if(charges){
        deny(()=>S.settle([item],start,start,q,no));
        const lost=run(()=>1),kept=run(()=>2),restored=run(d=>d);
        assert.deepEqual(kept.caster,p);assert.equal(kept.items[0].remaining,0);
        assert.equal(lost.items[0].retired,r.empty==='none'?undefined:r.empty);
        if(r.empty!=='none')deny(()=>S.dawn(lost.items[0],{kind:'dawn',verified:true,instance:'wood',day:3},no));
        assert.equal(restored.items[0].remaining,r.surge?r.surge[1]+r.surge[2]:0);
        coverage.paid++;
      }else{
        assert.deepEqual(run(no),{items:[item],caster:p,last:null,surge:null});
        coverage.free++;
      }
    }
  }
 }
 return coverage;
}
function joined(){
 const results=[];
 for(const actor of seats){
   const {state:s,choice,other}=pilot(actor);
   const engine=create(lib,scene,[hold]);
   const p=caster(actor,'counterspell');
   p.components={canSpeak:false,freeHands:0,focusTypes:[],items:[],armorProficient:true};
   const item=owner(rows.find(r=>r.id==='dmg-item-237'),actor,5);
   s.casters[actor]=S.project(p,item,hold.id);s.spellItems=[item];
   s.units.guardian.saves={wis:0};
   const q={...choice,actor,id:hold.id,rank:5,targets:['guardian'],provider:'item-wood',mode:'use'};
   const quote=engine.quote(s,q);
   const commit=x=>engine.commit(x,q,quote,null,()=>2);
   const out=commit(s);
   assert.deepEqual(out,commit(cold(s)));assert.equal(out.effects[0].dc,p.dc);
   for(const patch of [{holder:other},{attunedTo:other},{remaining:4},{propertiesActive:false}])
     assert.throws(()=>commit({...s,spellItems:[{...item,...patch}]}));
   const result=S.settle(s.spellItems,s.casters[actor],out.casters[actor],q,()=>2);
   assert.deepEqual(result.caster,p);assert.equal(result.items[0].remaining,0);
   results.push({actor,id:q.id,rank:q.rank,dc:p.dc,spent:item.remaining,last:result.last});
 }
 return results;
}
if(require.main===module)console.log(JSON.stringify(process.argv.includes('--joined')?joined():check()));
module.exports={joined};
