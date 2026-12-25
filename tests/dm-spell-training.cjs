'use strict';
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const A=require('../campaign/spell-access.cjs'),X=require('../campaign/dm-spell-access.cjs');
const T=require('../campaign/dm-spell-training.cjs'),K=require('../campaign/dm-spell-learning.cjs');
const L=require('../campaign/dm-spell-lists.cjs'),P=require('../campaign/spell-preparation.cjs');
const R=require('../campaign/dm-spell-rights.cjs');
const {record,wizard}=require('./dm-spell-access.cjs'),{pick}=require('./dm-spell-learning.cjs');
const ordinary=cls=>require('../evidence/production/spells/1.6/r3/lists.json').ordinary.find(r=>r.owner===cls).spells;
const cold=x=>JSON.parse(JSON.stringify(x)),observations=[];
let refusals=0;
const reject=fn=>{assert.throws(fn);refusals++};
function known(actor,cls){
  const level=cls==='warlock'?16:4,r=record(actor,cls,level),h=r.policy;
  const training={cls,actor,verified:true,levels:cls==='warlock'?[4,12,16]:[4],unspent:true};
  r.training=training;
  const steps=r.steps=[];
  let ledger;
  for(let i=1;i<=level;i++){
    const p=K.options(lib,h,steps,training),step=pick(p);
    if(!training.levels.includes(i)){
      assert(!p.training);
      if(i===3)reject(()=>K.advance(lib,h,steps,{...step,training:{from:'light',to:'message'}},training));
    }else{
      const rank=i===4?0:i===12?6:7;
      const {from,choices}=p.training.find(t=>t.rank===rank);
      const starting=K.replay(lib,{...h,level:i-1},steps,r.mods,{},
        {...training,levels:training.levels.filter(n=>n<i)}).caster;
      const held=new Set(starting.grants.map(g=>g.id));
      assert.deepEqual(choices,lib.entries.filter(x=>x.level===rank&&!held.has(x.id)&&
        !x.tags.includes('restricted')&&ordinary(cls).includes(x.id)&&L.hasSource(x,h.books)).map(x=>x.id).sort());
      const to=choices.find(x=>!step.cantrips.includes(x));
      assert(to);const before=cold(steps);
      for(const v of [[{from,to}],{from,to:'unknown'},{from,to:from},{from:'unknown',to},{from,to,rank},
          {from,to:rank?'light':'magic-missile'}])
        reject(()=>K.advance(lib,h,steps,{...step,training:v},training));
      assert.deepEqual(before,steps);
      step.training={from,to};
      for(const a of [undefined,{...training,verified:false},{...training,unspent:false},
          {...training,actor:'other'},{...training,levels:[3]}])
        reject(()=>K.advance(lib,h,steps,step,a));
      const rec={...r,steps:K.advance(lib,h,steps,step,training),policy:{...h,level:i},
        training:{...training,levels:training.levels.filter(n=>n<=i)}};
      const caster=X.rebuild(lib,rec);
      assert.deepEqual(caster,X.rebuild(lib,cold(rec)));
      assert(!A.funding(caster,from).length&&A.funding(caster,to).length);
      if(rank===6){
        const after=R.restore(caster,ledger);
        assert(!A.funding(after,to).length);
        assert.equal(after.pools['arcanum-6'].remaining,0);
      }
      observations.push({actor,cls,level:i,rank,from,to,choices});
    }
    steps.push(step);
    if(i===11){
      const old=X.rebuild(lib,{...r,policy:{...h,level:i},training:{...training,levels:[4]}});
      ledger=R.record(R.begin(old),A.spend(old,A.funding(old,step.arcanum)[0]),0);
    }
  }
  X.rebuild(lib,r);
}
function prepared(actor,cls){
  const level={cleric:4,druid:4,artificer:2,wizard:3}[cls];
  const r=cls==='wizard'?wizard(actor):record(actor,cls,1),h=r.policy;
  const wizardly=cls==='wizard';
  const view=()=>L.view(lib,h);
  if(!wizardly){
    const ids=L.lists(lib,h).options;
    const cantrips=ids.filter(id=>!lib.lookup(id).level).slice(0,cls==='cleric'?3:2);
    const prepared=ids.filter(id=>lib.lookup(id).level===1).slice(0,cls==='artificer'?3:4);
    r.book=P.create(view(),{actor,cls,level:1,mods:r.mods,cantrips},{prepared});
  }
  let prior;
  for(let i=2;i<=level;i++){
    if(!wizardly)prior=cold(r);
    h.level=i;
    const a=cold(r.book.actor);a.level=i;
    if(i===4)a.cantrips.push(L.lists(lib,h).options.find(id=>!lib.lookup(id).level&&!a.cantrips.includes(id)));
    r.book=P.advance(view(),r.book,a,wizardly?(i===2?['sleep','mage-armor']:['misty-step','web']):[]);
  }
  const e={kind:wizardly?'long-rest':'advance',actor,cls,level,edition:lib.edition,complete:true,serial:1,
    authorized:true,...wizardly?{consulted:true,formulas:true,bookAvailable:true}:{versatility:cls!=='artificer'}};
  const before=cold(r),table=T.window(lib,r,e,prior),{from,choices}=table[0],to=choices[0];
  assert.deepEqual(choices,lib.entries.filter(x=>!x.level&&ordinary(cls).includes(x.id)&&
    L.hasSource(x,h.books)&&!x.tags.includes('restricted')&&!r.book.actor.cantrips.includes(x.id)).map(x=>x.id).sort());
  const next=T.practice(lib,r,e,{from,to},prior),p=X.rebuild(lib,cold(next));
  assert.deepEqual(before,r);assert.equal(p.lists.cantrips.includes(from),false);
  assert(A.funding(p,to).length);
  assert.deepEqual(next.book.prepared,r.book.prepared);assert.deepEqual(next.book.learned,r.book.learned);
  for(const bad of [{actor:'other'},{level:level-1},{authorized:false},{complete:false},{serial:0},
    {edition:'old'},...wizardly?[{consulted:false},{formulas:false},{bookAvailable:false}]:
      cls!=='artificer'?[{versatility:false}]:[]])
    reject(()=>T.practice(lib,r,{...e,...bad},{from,to},prior));
  for(const v of [{from,to:from},{from,to:'alarm'},{from,to,other:'extra'},{from:'missing',to}])
    reject(()=>T.practice(lib,r,e,v,prior));
  reject(()=>T.practice(lib,next,e,{from:to,to:from},prior));
  if(!wizardly)reject(()=>T.practice(lib,next,{...e,serial:2},{from:to,to:from},prior));
  observations.push({actor,cls,level,rank:0,from,to,choices});
}
for(const actor of ['hero','ally']){
  for(const cls of ['bard','sorcerer','warlock'])known(actor,cls);
  for(const cls of ['cleric','druid','wizard','artificer'])prepared(actor,cls);
}
console.log(JSON.stringify({refusals,observations}));
