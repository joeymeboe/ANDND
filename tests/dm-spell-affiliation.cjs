'use strict';
// GGR Dimir and SCC Lorehold change class selection, never grant the spell for free.
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const X=require('../campaign/dm-spell-access.cjs'),K=require('../campaign/dm-spell-learning.cjs');
const A=require('../campaign/spell-access.cjs'),{record}=require('./dm-spell-access.cjs');
const {pick}=require('./dm-spell-learning.cjs'),cold=s=>JSON.parse(JSON.stringify(s));
const rows=[];
function history(actor,group,cls,level){
  const r=record(actor,cls,level),h=r.policy;
  h.books.push(group.split('-')[1]);
  const b=r.background={actor,edition:lib.edition,revision:r.revision,group,sourceAllowed:true,earned:true};
  const dimir=group.includes('dimir');
  if(dimir)r.training={actor,cls,levels:[4],verified:true,unspent:true};
  r.steps=[];
  while(r.steps.length<level){
    const p=K.options(lib,h,r.steps,r.training,b);
    const step=pick(p);
    if(dimir){
      if(p.level===1){
        assert(p.cantripOptions.includes('encode-thoughts'));
        assert(!p.any.includes('pass-without-trace'));
        step.cantrips=['light','fire-bolt','mage-hand','minor-illusion'];
      }
      if(p.level===3)step.learn=['pass-without-trace'];
      if(p.level===4){
        assert(p.training.find(u=>u.from==='light').choices.includes('encode-thoughts'));
        step.training={from:'light',to:'encode-thoughts'};
        if(step.cantrips.includes('encode-thoughts'))step.cantrips=['ray-of-frost'];
      }
    }else{
      assert(!p.any.includes('spirit-guardians'));
      if(p.level===1)step.learn=['identify','armor-of-agathys'];
    }
    r.steps=K.advance(lib,h,r.steps,step,r.training,b);
  }
  const profile=X.rebuild(lib,cold(r)),copy=cold(r);
  const id=dimir?'pass-without-trace':'identify';
  const funds=A.funding(profile,id);
  assert.deepEqual(funds.map(t=>[t.provider,t.mode,t.pool,t.stat]),[['class','slot',dimir?'slot-2':'pact','cha']]);
  if(dimir){
    assert.equal(A.funding(profile,'encode-thoughts').length,1);
    assert(!profile.lists.cantrips.includes('light'));
    const early=cold(r);
    early.steps[0].learn[0]=id;
    assert.throws(()=>X.rebuild(lib,early),/known|spell|choice/i);
  }
  assert.throws(()=>X.rebuild(lib,{...r,background:undefined}),/known|spell|choice|training/i);
  assert.throws(()=>X.rebuild(lib,{...r,background:{...b,actor:'other'}}),/permission/);
  assert.deepEqual(r,copy);
  rows.push({actor,group,cls,level,id,cantrips:profile.lists.cantrips,funds});
}
history('hero','background-ggr-dimir-operative','sorcerer',4);
history('ally','background-scc-lorehold-student','warlock',1);
console.log(JSON.stringify({edition:lib.edition,rows},null,2));
