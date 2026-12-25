'use strict';
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const B=require('../campaign/dm-spell-book.cjs'),P=require('../campaign/spell-preparation.cjs');
const {funding}=require('../campaign/spell-access.cjs');
const cold=s=>JSON.parse(JSON.stringify(s));
const rows=[];
const no=()=>assert.fail('unearned roll');
for(const actor of ['hero','ally']){
  const policy={actor,level:3,cls:'wizard'};
  let book=P.create(lib,{...policy,level:1,mods:{int:2},cantrips:['light','mage-hand','fire-bolt']},
    {prepared:['identify','magic-missile','alarm'],learned:['mage-armor','identify','magic-missile','alarm','shield','sleep']});
  book=P.advance(lib,book,{...book.actor,level:2,subclass:'school-of-evocation'},['charm-person','feather-fall']);
  book=P.advance(lib,book,{...book.actor,level:3},['invisibility','mirror-image']);
  for(const [id,minutes,copper] of [['scorching-ray',120,5000],['gentle-repose',240,10000]]){
    const s={book,policy,revision:4,budget:{minutes:240,copper:10000,bookAvailable:true},
      arcana:{proficiency:1,plain:true},item:{group:'item-spell-scroll',owner:actor,held:true,
        identified:true,quantity:1,instance:'copy',ref:lib.reference(id)}};
    const initial=cold(s),q=B.plan(lib,s);
    assert.deepEqual(q.cost,{minutes,copper});assert.equal(q.skill.dc,12);assert.equal(q.skill.mod,4);
    assert.deepEqual(B.plan(lib,cold(s)),q);
    const window={complete:true,uninterrupted:true,actor,revision:4,minutes};
    for(const patch of [{revision:3},{uninterrupted:false},{minutes:minutes-1},{complete:false}])
      assert.throws(()=>B.finish(lib,s,q,{...window,...patch},no));
    for(const mutate of [x=>x.revision++,x=>x.arcana.plain=false,x=>x.arcana.proficiency=2,
      x=>x.item.instance='other',x=>x.item.owner='unknown',x=>x.item.held=false,x=>x.item.identified=false,
      x=>x.policy.actor='unknown',x=>x.budget.copper=copper-1,x=>x.budget.minutes=minutes-1,
      x=>x.budget.bookAvailable=false,x=>x.book.actor.subclass='school-of-fake'])
      {const bad=cold(s);mutate(bad);assert.throws(()=>B.finish(lib,bad,q,window,no))}
    for(const illegal of ['light','invisibility','cure-wounds','fireball','gift-of-alacrity'])
      assert.throws(()=>B.plan(lib,{...s,item:{...s.item,ref:lib.reference(illegal)}}));
    for(const die of [7,8]){
      let draws=0;
      const out=B.finish(lib,s,cold(q),window,d=>{assert.equal(d,20);draws++;return die});
      const {state:t,roll}=out;
      assert.equal(draws,1);assert.equal(roll.passes,die===8);
      assert.deepEqual(out,B.finish(lib,cold(s),q,window,()=>die));
      assert.equal(t.item.quantity,0);assert.equal(t.revision,5);
      assert.equal(t.budget.minutes,240-minutes);assert.equal(t.budget.copper,10000-copper);
      assert.deepEqual(t.book.prepared,book.prepared);
      assert.throws(()=>B.finish(lib,t,q,window,no));
      const c=B.profile(lib,cold(t));
      assert.equal(c.lists.learned.includes(id),die===8);
      assert.deepEqual(funding(c,id).map(g=>g.mode),die===8&&id==='gentle-repose'?['ritual']:[]);
      if(roll.passes){
        for(const edit of [src=>src.actor='other',src=>src.roll.die[0]--,src=>src.roll.total++,
          src=>src.proficiency=2,src=>src.roll.passes=false]){
          const changed=cold(t);edit(changed.book.copied[0].source);
          assert.throws(()=>B.profile(lib,changed));
        }
        const prepared=[...book.prepared,id,'shield'];
        const rest={kind:'long-rest',complete:true,minutes:100,bookAvailable:true};
        const v=B.inspect(lib,t).view;
        const next=P.prepare(v,t.book,prepared,rest).state;
        const after=B.profile(lib,{...t,book:next},{'slot-2':1});
        assert.equal(funding(after,id).filter(g=>g.mode==='slot').length,1);
        assert.equal(after.pools['slot-2'].remaining,1);
        assert.throws(()=>P.prepare(v,t.book,prepared,{...rest,complete:false}));
      }
      rows.push({actor,id,minutes,copper,die,learned:roll.passes,consumed:t.item.quantity===0});
    }
    assert.deepEqual(s,initial);
  }
}
console.log(JSON.stringify(rows));
