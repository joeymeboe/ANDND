'use strict';
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const K=require('../campaign/dm-spell-learning.cjs'),L=require('../campaign/dm-spell-lists.cjs');
const P=require('../campaign/spell-preparation.cjs'),X=require('../campaign/dm-spell-access.cjs');
const {record,wizard}=require('./dm-spell-access.cjs'),{pick}=require('./dm-spell-learning.cjs');
const {funding}=require('../campaign/spell-access.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
function check(){
  const swaps=[],books=[];let denied=0;
  const fail=fn=>{assert.throws(fn);denied++};
  for(const actor of ['hero','ally']){
    for(const [name,from,to,again] of [['clockwork-soul','alarm','armor-of-agathys','shield'],
      ['aberrant-mind','mind-sliver','friends','true-strike']]){
      const rec=record(actor,'sorcerer',10,'subclass-tce-sorcerer-'+name),h=rec.policy;
      const steps=[];
      for(let level=1;level<=10;level++){
        const p=K.options(lib,h,steps),step=pick(p);
        const refuse=bad=>{
          const before=cold(steps);fail(()=>K.advance(lib,h,steps,{...step,swapBonus:bad}));
          assert.deepEqual(steps,before);
        };
        if(level===1)refuse({from,to});
        if(level===2){
          step.swapBonus={from,to};step.swap={from:'burning-hands',to:'magic-missile'};
          if(step.learn[0]==='magic-missile')step.learn[0]='sleep';
          for(const bad of [
            [{from,to}],{from,to:'misty-step'},{from,to:'fireball'},{from,to:'burning-hands'},
            {from:'burning-hands',to},{from,to,level},{from,to:from},{from,to:'charm-person'}
          ])refuse(bad);
          assert(p.replaceBonus.some(t=>t.from===from&&t.choices.includes(to)));
        }
        if(level===3){step.swapBonus={from:to,to:again};refuse({from,to})}
        if(level===10){
          const choices=p.replaceBonus;
          const options=L.get('sorcerer-swap-'+name);
          const rightSchools=name==='aberrant-mind'?['divination','enchantment']:['abjuration','transmutation'];
          for(const t of choices){
            const expected=options.routes.find(r=>r.rank===t.rank).spells;
            assert(t.choices.every(id=>expected.includes(id)&&rightSchools.includes(lib.lookup(id).school)&&
              lib.lookup(id).level===t.rank&&L.hasSource(lib.lookup(id),h.books)));
          }
          assert.equal(choices.length,name==='clockwork-soul'?10:11);
          swaps.push({actor,name,from,to,again,choices});
        }
        steps.push(step);
      }
      rec.steps=steps;
      const p=X.rebuild(lib,rec);
      assert.deepEqual(X.rebuild(lib,cold(rec)),p);
      const earned=K.replay(lib,h,steps,rec.mods);
      assert.equal(earned.featureSlots.find(t=>t.origin===from).id,again);
      assert.equal(earned.featureSlots.find(t=>t.origin===from).earned,1);
      assert(funding(p,again).length);assert(!funding(p,to).length);
      assert(funding(p,'magic-missile').length);
      const corrupt=cold(rec);corrupt.policy.books=[];
      fail(()=>X.rebuild(lib,corrupt));
    }
    for(const prior of [true,false]){
      const rec=wizard(actor),m=rec.mods;
      if(prior)rec.book.actor.cantrips[0]='minor-illusion';
      rec.policy.level=2;
      rec.school={id:'school-of-illusion',actor,verified:true};
      rec.illusion={actor,verified:true,earned:2,knewMinorIllusion:prior,choice:prior?'light':'minor-illusion'};
      const view=L.view(lib,rec.policy);
      rec.book=P.advance(view,rec.book,{...rec.book.actor,level:2,subclass:rec.school.id},['mage-armor','sleep']);
      const source={kind:'spellbook',ref:lib.reference('disguise-self')};
      const budget={copper:2500,minutes:60,bookAvailable:true};
      const original=cold(rec);
      for(const b of [{minutes:59},{copper:2499},{bookAvailable:false}])
        fail(()=>P.copy(view,rec.book,source,{...budget,...b}));
      assert.deepEqual(rec,original);
      const copied=P.copy(view,rec.book,source,budget);
      rec.book=copied.state;
      fail(()=>P.copy(view,rec.book,source,budget));
      const profile=X.rebuild(lib,rec);
      assert.equal(profile.lists.cantrips.length,4);assert(profile.lists.cantrips.includes('minor-illusion'));
      assert(!funding(profile,'disguise-self').length);
      assert.deepEqual(funding(profile,'alarm').map(x=>x.mode),['ritual']);
      const selected=['disguise-self','shield','sleep','magic-missile'],mods={...m,int:2};
      const rest={kind:'long-rest',complete:true,bookAvailable:true,minutes:4,mods};
      for(const x of [{complete:false},{kind:'short-rest'},{minutes:3},{bookAvailable:false}])
        fail(()=>P.prepare(view,rec.book,selected,{...rest,...x}));
      fail(()=>P.prepare(view,rec.book,[...selected,'alarm'],{...rest,minutes:5}));
      const next={...rec,mods,book:P.prepare(view,rec.book,selected,rest).state};
      const after=X.rebuild(lib,next);
      assert.deepEqual(after,X.rebuild(lib,cold(next)));
      assert.equal(after.dc,12);assert.equal(funding(after,'disguise-self').length,1);
      assert.deepEqual(funding(after,'alarm').map(x=>x.mode),['ritual']);
      for(const mutate of [r=>r.illusion.verified=false,r=>r.illusion.choice='shield',r=>r.school.actor='other',
        r=>r.book.copied[0].minutes=10,r=>r.book.actor.always.push('bless')]){
        const bad=cold(next);mutate(bad);fail(()=>X.rebuild(lib,bad));
      }
      books.push({actor,prior,choice:rec.illusion.choice,copy:copied.cost,prepared:after.lists.prepared,
        rituals:after.lists.rituals,dc:after.dc});
    }
  }
  return {books,swaps,denied};
}
if(require.main===module)console.log(JSON.stringify(check()));
