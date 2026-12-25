'use strict';
const assert=require('node:assert/strict');
const R=require('../campaign/dm-spell-rituals.cjs');
const A=require('../campaign/spell-access.cjs');
const X=require('../campaign/dm-spell-funding.cjs');
const {record,known,host}=require('./dm-spell-access.cjs');
const {pilot,library:lib}=require('./spell-engine/pilot.cjs');
const {completed}=require('../campaign/spell-engine/completion.cjs');
const feat='feat-phb-ritual-caster',ancient='optionalfeature-phb-book-of-ancient-secrets';
const cold=x=>JSON.parse(JSON.stringify(x));
const selections={
  bard:['identify','comprehend-languages'],cleric:['detect-magic','purify-food-and-drink'],
  druid:['speak-with-animals','detect-poison-and-disease'],sorcerer:['comprehend-languages','detect-magic'],
  warlock:['comprehend-languages','unseen-servant'],wizard:['alarm','identify']
};
const books=new Map();
function origin(actor,list,level){
  if(list){
    const r=record(actor,'fighter',level);
    r.origins=[{actor,group:feat,since:1,verified:true,scores:{int:16},list,picks:[...selections[list]],
      book:{actor,group:feat,instance:'folio',present:true,inHand:true}}];
    return r;
  }
  const key=actor+'-'+level;
  if(!books.has(key))books.set(key,known(actor,'warlock',level));
  const r=cold(books.get(key));
  r.features={actor,active:true,ritualsActive:true,verified:true,pact:'Tome',serial:0,
    used:[],blocked:[],learned:[{group:ancient,since:3,choices:['alarm','identify']}],
    book:{owner:actor,instance:'tome',present:true,inHand:true}};
  return r;
}
function source(actor,revision,id,kind){
  return {kind,actor,revision,instance:'other-book',verified:true,present:true,ref:lib.reference(id)};
}
function fixture(actor,list,level,id){
  const r=origin(actor,list,level);
  return {revision:8,record:r,group:list?feat:ancient,
    source:source(actor,8,id,lib.lookup(id).classes.includes('wizard')?'spellbook':'ritual-book'),
    budget:{minutes:1800,copper:75000}};
}
const book=r=>r.features?r.features.book:r.origins[0].book;
const action=q=>({actor:q.actor,revision:q.revision,complete:true,verified:true,
  uninterrupted:true,minutes:q.cost.minutes});
const grants=(p,id)=>A.funding(p,id).filter(g=>g.mode==='ritual');
function exercise(){
  let denials=0;
  const rows=[],casts=[];
  const deny=fn=>{assert.throws(fn);denials++};
  for(const actor of ['hero','ally']){
    const other=actor==='hero'?'ally':'hero';
    for(const [list,stat,level,id,rank] of [
      ['bard','cha',5,'leomunds-tiny-hut',3],['cleric','wis',11,'forbiddance',6],
      ['druid','wis',9,'commune-with-nature',5],['sorcerer','cha',5,'water-walk',3],
      ['warlock','cha',9,'contact-other-plane',5],['wizard','int',11,'drawmijs-instant-summons',6],
      [null,'cha',3,'detect-magic',1],[null,'cha',3,'augury',2],[null,'cha',5,'phantom-steed',3],
      [null,'cha',7,'divination',4],[null,'cha',9,'commune',5],[null,'cha',11,'forbiddance',6]
    ]){
      const s=fixture(actor,list,level,id),saved=cold(s),q=R.plan(lib,s),w=action(q);
      const prior=X.rebuild(lib,s.record);
      assert.equal(grants(prior,id).length,0);
      assert.equal(prior.grants.filter(x=>x.mode==='ritual').length,
        2+(list?0:prior.lists.learned.filter(x=>lib.lookup(x).tags.includes('ritual')).length));
      assert.deepEqual(q,R.plan(lib,cold(s)));
      assert.deepEqual(q.cost,{minutes:120*rank,copper:5000*rank});
      const out=R.finish(lib,s,q,w),t=out.state,p=X.rebuild(lib,cold(t.record));
      assert.deepEqual(out,R.finish(lib,cold(s),cold(q),cold(w)));
      assert.deepEqual(s,saved);
      assert.equal(t.revision,9);assert.deepEqual(t.budget,{minutes:1800-rank*120,copper:75000-rank*5000});
      assert.deepEqual(t.source,s.source);assert.deepEqual(p.lists,prior.lists);
      assert.deepEqual(p.pools,prior.pools);
      const funded=grants(p,id),g=funded[0];
      assert.equal(funded.length,1);
      assert.deepEqual([g.provider,g.origin,g.stat,g.rank,g.ritualBook,g.pool,g.dc],
        [list?'ritual-caster-copy':'ancient-secrets-copy',s.group,stat,rank,book(t.record).instance,
          null,8+p.proficiency+t.record.mods[stat]]);
      assert.equal(A.spend(p,g),p);
      deny(()=>A.spend(p,{...g,mode:'slot'}));
      deny(()=>R.plan(lib,fixture(actor,list,level-1,id)));
      deny(()=>R.finish(lib,t,q,w));
      deny(()=>R.plan(lib,{...t,source:{...s.source,revision:9}}));
      const absent=cold(t.record);Object.assign(book(absent),{present:false,inHand:false});
      assert.equal(grants(X.rebuild(lib,absent),id).length,0);
      for(const edit of [v=>v.source.instance='swapped',v=>v.cost.copper--,v=>v.level--,v=>v.source.ref.edition='stale']){
        const edited=cold(t.record);edit(book(edited).studies[0].quote);deny(()=>X.rebuild(lib,edited));
      }
      rows.push({actor,owner:list||'ancient',level,id,rank,stat,...q.cost,receipt:out.receipt.digest});
    }
    for(const list of ['wizard',null]){
      const s=fixture(actor,list,3,'detect-magic'),q=R.plan(lib,s),w=action(q);
      for(const patch of [{actor:other},{uninterrupted:false},{complete:false},{verified:false},{minutes:119},{revision:7}])
        deny(()=>R.finish(lib,s,q,{...w,...patch}));
      for(const change of [
        v=>v.pending=true,v=>v.interrupt=true,v=>v.revision++,v=>v.record.revision='stale',
        v=>v.source.kind='item-spell-scroll',v=>v.source.kind='transcribed-scroll',v=>v.source.kind='note',
        v=>v.source.actor=other,v=>v.source.revision++,v=>v.source.verified=false,v=>v.source.present=false,
        v=>v.source.instance=book(v.record).instance,v=>v.source.ref=lib.reference('alarm'),
        v=>v.source.ref=lib.reference('ceremony'),v=>v.source.ref=lib.reference('fire-bolt'),
        v=>v.source.ref=lib.reference('magic-missile'),v=>v.budget.minutes=119,v=>v.budget.copper=4999,
        v=>v.budget.copper=5000.25,v=>book(v.record).inHand=false,
        v=>Object.assign(book(v.record),{present:false,inHand:false})
      ]){
        const n=cold(s);change(n);deny(()=>R.plan(lib,n));
      }
      for(const change of [v=>v.source.instance='new',v=>book(v.record).instance='new',
        v=>v.budget.minutes++,v=>v.source.ref=lib.reference('find-familiar')]){
        const n=cold(s);change(n);deny(()=>R.finish(lib,n,q,w));
      }
      if(list){
        deny(()=>R.plan(lib,fixture(actor,list,3,'augury')));
        for(const change of [e=>e.scores.int=12,e=>e.since=4,e=>e.list='warlock',e=>e.book.actor=other]){
          const bad=cold(s);change(bad.record.origins[0]);deny(()=>R.plan(lib,bad));
        }
      }else{
        const unauthorized=fixture(actor,null,3,'augury');
        unauthorized.source.kind='spellbook';
        deny(()=>R.plan(lib,unauthorized));
        for(const change of [f=>f.pact='Chain',f=>f.book.owner=other,f=>f.learned[0].since=2,
          f=>f.learned[0].choices=['alarm','alarm'],f=>f.learned[0].choices=['alarm','augury'],
          f=>f.verified=false,f=>f.ritualsActive=false,f=>f.active=false,f=>f.learned=[]]){
          const bad=cold(s);change(bad.record.features);deny(()=>R.plan(lib,bad));
        }
        const old=cold(s.record);delete old.features.ritualsActive;
        const previous=host({[actor]:old,[other]:record(other,'fighter',1)});
        const modern=host({[actor]:s.record,[other]:record(other,'fighter',1)});
        assert.equal(X.query(lib,previous,actor,'alarm').external.length,1);
        for(const id of ['alarm','identify','comprehend-languages']){
          const offers=X.query(lib,modern,actor,id);
          assert.equal(offers.external.length,0);
          const direct=offers.routes.filter(x=>x.mode==='ritual');
          assert.equal(direct.length,1);assert.equal(direct[0].provider,'book-of-ancient-secrets');
          const changed=cold(modern);book(changed.records[actor]).instance='replaced';
          deny(()=>X.project(lib,changed,direct[0]));
        }
      }
      const t=R.finish(lib,s,q,w).state;
      const another={...t,source:source(actor,9,list?'gentle-repose':'augury','ritual-book')};
      deny(()=>R.plan(lib,another));
      another.source.instance='second-book';
      const quote=R.plan(lib,another),paid=R.finish(lib,another,quote,action(quote)).state;
      const ledger=book(paid.record);
      assert.equal(ledger.studies.length,2);assert.equal(quote.previous,ledger.studies[0].digest);
      assert.deepEqual(paid.budget,{minutes:1440,copper:60000});
      for(const mutate of [b=>b.studies.pop(),b=>b.studies.reverse(),b=>b.studies.shift(),
        b=>b.studies.push(b.studies[1]),b=>b.studyHead='stale',b=>b.studies[0].window.complete=false]){
        const bad=cold(paid.record);mutate(book(bad));deny(()=>X.rebuild(lib,bad));
      }
      const advanced=origin(actor,list,5);
      if(list)advanced.origins=cold(paid.record.origins);
      else advanced.features=cold(paid.record.features);
      assert.equal(grants(X.rebuild(lib,advanced),'detect-magic').length,1);
      const h=host({[actor]:advanced,[other]:record(other,'fighter',1)});
      const menu=X.query(lib,h,actor,'detect-magic');
      assert.equal(menu.routes.length,1);assert.equal(menu.external.length,0);
      const offer=menu.routes[0];
      assert.deepEqual([offer.ritualBook,offer.mode,offer.cost,offer.count],[ledger.instance,'ritual',0,null]);
      const lost=cold(h);Object.assign(book(lost.records[actor]),{present:false,inHand:false});
      deny(()=>X.project(lib,lost,offer));
      const {state,engine,choice}=pilot(actor);
      const caster=X.project(lib,h,offer);
      caster.components={armorProficient:true,canSpeak:true,freeHands:1,focusTypes:[],
        items:[{id:ledger.instance,type:'book',held:true,owner:actor,quantity:1}]};
      state.casters[actor]=caster;
      const request={...choice,id:'detect-magic',targets:[],provider:offer.provider,mode:'ritual'};
      deny(()=>engine.quote(state,request));
      state.context='field';
      const approval=engine.quote(state,request);
      assert.equal(approval.seconds,606);
      const draw=()=>assert.fail('unexpected draw');
      const start=engine.commit(state,request,approval,null,draw);
      const cancel=engine.progress(cold(start),2,0,true,draw);
      assert.equal(completed(start,cancel),null);
      const end=engine.progress(cold(start),2,606,false,draw);
      assert.deepEqual(end,engine.progress(start,2,606,false,draw));
      assert.equal(completed(start,end).id,'detect-magic');
      assert.deepEqual(end.casters[actor].pools,caster.pools);
      assert.deepEqual(end.casters[other],state.casters[other]);
      casts.push({actor,origin:offer.provider,seconds:approval.seconds,cost:offer.cost});
    }
  }
  return {revision:25,edition:lib.edition,denials,rows,casts};
}
if(require.main===module)console.log(JSON.stringify(exercise(),null,2));
module.exports={exercise};
