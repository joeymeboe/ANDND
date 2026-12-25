'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,batch,confirm,noRoll,denied}=require('./water-walk.cjs');
const {object}=require('./nondetection.cjs');
const rule=require('../../../campaign/spell-levels/3/remove-curse.cjs');
const curse=id=>({kind:'curse',id,reversible:true});
const plain={kind:'blinded',id:'blind'};
function prepare({state:s,proof,other,q}){
  Object.assign(proof,{standard:true,touch:true});
  s.units[other].conditions=[curse('oath'),plain,curse('bane')];
  s.units[q.actor].conditions=[curse('unrelated')];
  s.effects=[{spell:'bestow-curse',target:other,caster:'guardian',rank:3,instance:9,start:0,until:60,
    condition:'curse',conditionId:'debt',reversible:true,concentration:true}];
}
function run(){
  const records=batch(rule,prepare,({other,q},out)=>{
    eq(out.units[other].conditions,[plain]);eq(out.effects,[]);
    eq(out.units[q.actor].conditions,[curse('unrelated')]);eq(out.last.rolls,[]);
  });
  for(const actor of ['hero','ally']){
    const get=()=>fixture(rule,actor,3,'field',{standard:true,touch:true});
    const f=get(),t=f.other;prepare(f);
    denied(f,[s=>s.units[t].conditions[0].reversible=false,s=>s.units[t].conditions[2].id='oath',
      s=>s.units[t].conditions[2].item='ring',s=>s.effects[0].suppressed=true,
      s=>s.units[t].hidden=true,s=>s.casters[actor].grants=[]]);
    const old=f.engine.quote(f.state,f.q);
    f.proof.touch=false;assert.throws(()=>f.engine.commit(f.state,f.q,old,null,noRoll));
    const x=get();
    object(x,{conditions:[plain,curse('oath'),curse('bane')],cursedMagicItem:false});
    eq(confirm(x).units.book.conditions,[plain]);
    const y=get();y.proof.attunementVerified=true;
    const item=object(y,{cursedMagicItem:true,attunedTo:t,carriedBy:t,conditions:[{...curse('bond'),intrinsic:true}]});
    y.state.units[t].attuned=['book','ring'];
    const out=confirm(y);
    eq(out.units[t].attuned,['ring']);eq(out.units.book,{...item,attunedTo:null});
    denied(y,[s=>s.units[t].attuned=[],s=>s.units.book.attunedTo=actor,
      s=>s.units.book.destroyed=true,s=>s.spellItems=[{instance:'book'}]]);
    const untouched=get();
    eq(confirm(untouched).units,untouched.state.units);
  }
  return {id:rule.id,records,removedPerCreature:3,ordinaryObjects:2,retainedItemCurses:2,brokenBonds:2};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
