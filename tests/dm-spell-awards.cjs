'use strict';
const assert=require('node:assert/strict');
const R=require('../campaign/dm-spell-awards.cjs'),L=require('../campaign/dm-spell-lists.cjs');
const {index}=require('./dm-spell-grants.cjs'),A=require('../campaign/spell-access.cjs');
const {pilot,library}=require('./spell-engine/pilot.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const groups=index().groups,cold=x=>JSON.parse(JSON.stringify(x));
const proof=(actor,n)=>({actor,group:'dmg-reward-'+n,instance:'gift',verified:true,revision:L.digest});
const no=()=>assert.fail('unexpected roll');
function run(){
 let denials=0,requests=0;
 function deny(f){assert.throws(f);denials++}
 for(const actor of ['hero','ally']){
  const other=actor==='ally'?'hero':'ally';
  for(const [n,values] of [[468,1],[469,null],[470,null],[473,3],[475,3],[481,6]]){
    const h=proof(actor,n),s=R.issued(h),rows=R.offers(h,s,actor);
    assert.equal(s.remaining,values);
    assert.deepEqual(rows.map(x=>x.id),groups.get(h.group).routes.flatMap(r=>r.spells));
    deny(()=>R.offers(h,s,other));deny(()=>R.offers({...h,actor:other},s,actor));
    deny(()=>R.issued({...h,verified:false}));deny(()=>R.issued({...h,group:'xml-item-2'}));
    for(const q of rows){
      assert.equal(q.components,false);
      assert.equal(q.time,'action');assert.equal(q.dc,values===null?15:null);
      for(const bad of [{actor:other},{rank:q.rank+1},{units:q.units+1},{id:'wish'},{serial:22},{instance:'new'}])
        deny(()=>R.pay(h,s,{...q,...bad}));
      const first=R.pay(h,s,q);assert.deepEqual(first,R.pay(cold(h),cold(s),cold(q)));requests++;
      deny(()=>R.pay(h,first,q));
      if(n===468){
        const event={kind:'short',actor,instance:'gift',verified:true,serial:1,ordinal:1,complete:true};
        const back=R.recover(h,first,event);assert.equal(back.remaining,1);
        deny(()=>R.recover(h,back,event));deny(()=>R.recover(h,first,{...event,complete:false}));
        deny(()=>R.project(A.derive(library,{actor,cls:'fighter',level:3,mods:{}}),h,s,q));
      }else if(values===3){
        let b=first;
        for(let i=1;i<3;i++)b=R.pay(h,b,R.offers(h,b,actor)[0]);
        assert(b.retired);assert.equal(R.offers(h,b,actor).length,0);
      }else if(n===481){
        const b=R.pay(h,first,R.offers(h,first,actor)[0]);
        assert(b.retired);assert.equal(b.remaining,0);
      }else assert.equal(R.offers(h,first,actor)[0].units,0);
    }
  }
 }
 return {requests,denials};
}
function joined(){
 const results=[];
 for(const actor of ['hero','ally']){
   const {state:s,choice,other}=pilot(actor);
   const authority=proof(actor,481),balance=R.issued(authority);
   const p=A.derive(library,{actor,cls:'fighter',level:5,mods:{}});
   p.components={freeHands:0,items:[],focusTypes:[],canSpeak:false,armorProficient:true};
   const selected=R.offers(authority,balance,actor)[0];
   s.spellAwards=[{proof:authority,state:balance}];s.awardsActive=true;
   s.casters[actor]=R.project(p,authority,balance,selected);
   s.units[other].exhaustion=2;s.units[other].position={q:1,r:0};
   const q={...choice,id:selected.id,rank:selected.rank,provider:selected.provider,mode:'use',
     targets:[other],condition:'exhaustion'};
   const engine=create(library,require('./spell-engine/pilot.cjs').scene);
   const plan=engine.plan(s,q);
   assert.deepEqual(plan.debit.award,{instance:'gift',before:6,after:2,units:4});
   assert.equal(plan.approval.material,null);
   const commit=v=>engine.commit(v,q,plan.approval,null,no);
   const after=commit(s);
   assert.deepEqual(after,commit(cold(s)));
   assert.throws(()=>commit({...s,awardsActive:false}));
   assert.throws(()=>commit({...s,spellAwards:[]}));
   assert.throws(()=>commit({...s,spellAwards:[{proof:authority,state:{...balance,remaining:4}}]}));
   const {state:final,cost}=R.settle(s,after,q);
   assert.equal(final.units[other].exhaustion,1);
   assert.deepEqual(final.casters[actor],p);
   assert.deepEqual(R.offers(authority,final.spellAwards[0].state,actor).map(x=>x.id),['lesser-restoration']);
   assert.throws(()=>R.settle(final,after,q));
   assert.throws(()=>R.settle(s,s,q));
   results.push({actor,...cost});
 }
 return results;
}
console.log(JSON.stringify(process.argv.includes('--joined')?joined():run()));
