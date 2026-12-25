'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const lib=require('./spell-source-join.cjs');
const Access=require('../campaign/spell-access.cjs');
const prep=require('../campaign/spell-preparation.cjs');
const reload=s=>JSON.parse(JSON.stringify(s));
const profile=(s,spent)=>Access.derive(lib,prep.input(lib,reload(s)),spent);
const modes=(s,id)=>Access.funding(profile(s),id).map(g=>g.mode);
const mage={actor:'hero',cls:'wizard',level:1,mods:{int:2},cantrips:['fire-bolt','light','ray-of-frost']};
const page=['identify','detect-magic','magic-missile','feather-fall','mage-armor','alarm'];
const picks=['magic-missile','mage-armor','detect-magic'];
const create=(actor=mage,learned=page,prepared=picks)=>prep.create(lib,actor,{learned,prepared});
const start=create();
const step=(s,learned,change={})=>prep.advance(lib,s,{...s.actor,level:s.actor.level+1,...change},learned);
const second=step(start,['sleep','shield'],{subclass:'school-of-evocation'});
const third=step(second,['misty-step','invisibility']);
const rest={kind:'long-rest',complete:true,bookAvailable:true,minutes:100};
const funds={bookAvailable:true,copper:5000,minutes:120};
const book=id=>({kind:'spellbook',ref:lib.reference(id)});

test('wizard creation, advancement and ritual access depend on the spellbook',()=>{
  assert.deepEqual(profile(start).lists,{cantrips:mage.cantrips,learned:page,prepared:picks,
    always:[],rituals:['identify','detect-magic','alarm']});
  assert.deepEqual(modes(start,'identify'),['ritual']);
  assert.deepEqual(modes(start,'detect-magic'),['slot','ritual']);
  assert.deepEqual(modes(start,'sleep'),[]);
  assert.deepEqual(modes(second,'sleep'),[]);
  assert.deepEqual(profile(third).lists.learned,[...page,'sleep','shield','misty-step','invisibility']);
  assert.deepEqual(profile(third).lists.prepared,picks);
  for(const spells of [page.slice(1),[...page,'shield'],['shield','shield',...page.slice(2)],
    ['misty-step',...page.slice(1)],['light',...page.slice(1)],['bless',...page.slice(1)]])
    assert.throws(()=>create(mage,spells));
  for(const spells of [['sleep'],['sleep','sleep'],['sleep','alarm'],['sleep','light'],['sleep','misty-step']])
    assert.throws(()=>step(start,spells));
  assert.throws(()=>step(start,['shield','sleep'],{actor:'ally'}));
  assert.throws(()=>step(start,['shield','sleep'],{level:3}));
  assert.throws(()=>create(mage,page,['shield',...picks.slice(1)]));
  assert.throws(()=>create(mage,page,picks.slice(1)));
  assert.throws(()=>create(mage,page,[...picks,'identify']));
  assert.throws(()=>create(mage,page,['identify','identify','alarm']));
  assert.throws(()=>prep.input(lib,{...third,edition:'obsolete'}));
  assert.deepEqual(create(),start);
});

test('copy a found spell at exact time and copper, apply Savant only to the matching school',()=>{
  const snapshot=reload(third);
  const out=prep.copy(lib,third,book('shatter'),funds);
  assert.deepEqual(out.cost,{minutes:120,copper:5000});
  assert.deepEqual(out.remaining,{bookAvailable:true,copper:0,minutes:0});
  assert.deepEqual(out.state.learned,third.learned);
  assert.deepEqual(out.state.copied.map(x=>x.source.ref.id),['shatter']);
  assert.deepEqual(modes(out.state,'shatter'),[]);
  assert.throws(()=>prep.copy(lib,out.state,book('shatter'),funds));
  assert.throws(()=>prep.copy(lib,third,book('web'),funds));
  const full=prep.copy(lib,out.state,book('magic-mouth'),{...funds,minutes:240,copper:10000});
  assert.deepEqual(full.cost,{minutes:240,copper:10000});
  assert.deepEqual(modes(full.state,'magic-mouth'),['ritual']);
  assert.deepEqual(modes(out.state,'magic-mouth'),[]);
  assert.deepEqual(third,snapshot);
  const altered=reload(out.state);
  altered.copied[0].copper=0;
  assert.throws(()=>profile(altered));
  const choices=['shatter','invisibility',...picks];
  const prepared=prep.prepare(lib,reload(out.state),choices,{...rest,minutes:7});
  assert.equal(prepared.minutes,7);
  assert.deepEqual(modes(prepared.state,'shatter'),['slot']);
  assert.deepEqual(Access.funding(profile(prepared.state,{'slot-2':2}),'shatter'),[]);
  assert.throws(()=>prep.prepare(lib,out.state,choices,{...rest,minutes:6}));
});

test('unaffordable, duplicate, stale, wrong-class and unauthorized copies leave history intact',()=>{
  const before=reload(start),budget=reload(funds);
  for(const patch of [{copper:4999},{minutes:119},{bookAvailable:false},{copper:NaN}])
    assert.throws(()=>prep.copy(lib,start,book('shield'),{...funds,...patch}));
  for(const source of [book('identify'),book('light'),book('bless'),book('misty-step'),
    {...book('shield'),kind:'scroll'},{kind:'spellbook',ref:{...book('shield').ref,edition:'old'}}])
    assert.throws(()=>prep.copy(lib,start,source,{...funds,copper:100000,minutes:2000}));
  assert.deepEqual(start,before);
  assert.deepEqual(funds,budget);
});

test('long-rest window and current ability determine the final list, never erase domain spells',()=>{
  const actor={actor:'ally',cls:'cleric',level:1,mods:{wis:2},always:['bless','cure-wounds']};
  const ids=['command','detect-magic','guiding-bolt'];
  const s=prep.create(lib,actor,{prepared:ids}),before=reload(s);
  assert.deepEqual(modes(s,'bless'),['slot']);
  assert.deepEqual(modes(s,'detect-magic'),['slot','ritual']);
  for(const patch of [{kind:'short-rest'},{kind:'combat'},{complete:false},{minutes:2}])
    assert.throws(()=>prep.prepare(lib,s,ids,{...rest,...patch}));
  for(const bad of [['bless',...ids.slice(1)],['identify',...ids.slice(1)],['aid',...ids.slice(1)],
    ids.slice(1),[...ids,'sanctuary']])assert.throws(()=>prep.prepare(lib,s,bad,rest));
  assert.throws(()=>prep.prepare(lib,s,ids,{...rest,mods:{wis:1}}));
  const reduced=prep.prepare(lib,s,['command','sanctuary'],{...rest,mods:{wis:1}}).state;
  assert.deepEqual(profile(reduced).lists.always,actor.always);
  assert.deepEqual(modes(reduced,'detect-magic'),[]);
  assert.deepEqual(modes(reduced,'cure-wounds'),['slot']);
  const expanded=prep.prepare(lib,reduced,[...ids,'sanctuary'],{...rest,mods:{wis:3}}).state;
  assert.equal(profile(expanded).lists.prepared.length,4);
  assert.equal(profile(expanded).dc,13);
  assert.throws(()=>step(s,[],{always:['cure-wounds']}));
  assert.throws(()=>prep.copy(lib,s,book('shield'),funds));
  assert.throws(()=>prep.prepare(lib,start,picks,{...rest,bookAvailable:false}));
  assert.deepEqual(before,s);
});

test('full and half prepared casters reconstruct ordinary lists and distinguish ritual permissions',()=>{
  const rows=[
    ['cleric',3,{wis:1},['command','sanctuary','detect-magic','aid'],true],
    ['druid',3,{wis:1},['entangle','goodberry','detect-magic','pass-without-trace'],true],
    ['artificer',3,{int:1},['identify','detect-magic'],true],
    ['paladin',3,{cha:1},['bless','detect-magic'],false],
    ['paladin',2,{cha:-1},['detect-magic'],false]
  ];
  for(const [cls,level,mods,prepared,ritual] of rows){
    const a={cls,level,mods,actor:'ally'};
    const s=prep.create(lib,a,{prepared});
    assert.deepEqual(profile(s).lists.prepared,prepared);
    assert.equal(modes(s,'detect-magic').includes('ritual'),ritual);
    assert.throws(()=>prep.create(lib,a,{prepared:prepared.slice(1)}));
    assert.throws(()=>prep.create(lib,a,{prepared:[...prepared,'cure-wounds']}));
    assert.throws(()=>prep.create(lib,a,{prepared,learned:['shield']}));
  }
  const one=prep.create(lib,{actor:'ally',cls:'paladin',level:1,mods:{cha:5}},{prepared:[]});
  assert.deepEqual(profile(one).grants,[]);
  const eligible={...one.actor,level:2,mods:{cha:1}};
  const paladin=prep.advance(lib,one,eligible,[],['bless','detect-magic']);
  assert.deepEqual(modes(paladin,'detect-magic'),['slot']);
  assert.throws(()=>prep.advance(lib,one,eligible));
  assert.throws(()=>prep.advance(lib,paladin,{...eligible,level:3},[],['bless','command']));
  const promoted=step(paladin,[],{always:['bless','sanctuary']});
  assert.deepEqual(profile(promoted).lists.prepared,['detect-magic']);
  assert.deepEqual(modes(promoted,'bless'),['slot']);
  assert.deepEqual(modes(promoted,'sanctuary'),['slot']);
  assert.throws(()=>prep.create(lib,{...one.actor},{prepared:['bless']}));
});

test('optional entries require a grant and all 13 restricted entries stay out of ordinary lists',()=>{
  const wiz3=step(step(create({...mage,optional:true}),['sleep','shield']),['misty-step','augury']);
  assert.deepEqual(modes(wiz3,'augury'),['ritual']);
  assert.throws(()=>step(second,['misty-step','augury']));
  const restricted=lib.entries.filter(row=>row.tags.includes('restricted'));
  assert.equal(restricted.length,13);
  const higher={actor:'hero',cls:'cleric',level:13,mods:{wis:0},optional:true};
  const prepared=lib.entries.filter(row=>row.classes.includes('cleric')&&row.level===1).slice(0,13).map(row=>row.id);
  const cleric=prep.create(lib,higher,{prepared});
  let wizard=third;
  for(let level=4;level<=13;level++){
    const already=profile(wizard).lists.learned;
    const pair=lib.entries.filter(row=>row.level>=1&&row.level<=2&&row.classes.includes('wizard')&&
      !already.includes(row.id)).slice(0,2).map(row=>row.id);
    wizard=step(wizard,pair);
  }
  for(const {id,level} of restricted){
    assert(!profile(cleric).lists.learned.includes(id));
    assert.throws(()=>prep.copy(lib,wizard,book(id),{...funds,copper:50000,minutes:1000}));
    const rejected=level?{always:[id]}:{cantrips:[id]};
    assert.throws(()=>prep.create(lib,{...higher,...rejected},{prepared}));
  }
  assert.equal(profile(wizard).maxLearnedRank,7);
  const seventh=prep.copy(lib,wizard,book('teleport'),{...funds,copper:35000,minutes:840});
  assert.deepEqual(seventh.cost,{copper:35000,minutes:840});
  assert.deepEqual(modes(seventh.state,'teleport'),[]);
  const next=prep.prepare(lib,seventh.state,['teleport',...profile(wizard).lists.learned.slice(0,14)],rest);
  assert.deepEqual(modes(next.state,'teleport'),['slot']);
  assert.deepEqual(Access.funding(profile(next.state),'teleport').map(x=>x.rank),[7]);
});
