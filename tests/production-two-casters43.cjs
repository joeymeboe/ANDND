// Only public maps and submitted choices. All successful states come from
// actual turns, including the seeds that exercise both concentration saves.
'use strict';
const BoardSample=require('./class-board54.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Square:S,Characters:C,createTactics,DMTactics:DM}=require('../campaign/game-runtime.cjs');
const doc={...require('../campaign/square.json'),startLevel:1,rest:true};
const api=C.creator2,copy=structuredClone;
const focuses=s=>s.concentrations||[];
const release=(s,id)=>BoardSample.outside(s,h=>{
  const sense=require('../campaign/session-senses43.cjs');
  assert(sense.focused(h,id));sense.endFocus(h,id);
});
const retreat='expeditious-retreat',faith='shield-of-faith';
function wizard(){
  const d=api.defaults('wizard');
  for(const field of ['class-book','class-prepared'])d.picks[field][3]=retreat;
  return d;
}
const cleric=()=>api.defaults('cleric');
function party(hero,ally=hero,seed=1832,map=doc){
  const builds=api.party(hero,{...ally,name:'Nova'});
  return BoardSample.engage(map,BoardSample.actors(map,seed,hero.cls,builds));
}
const step=(s,kind,fields={},map=doc)=>BoardSample.roll(map,s,{kind,revision:s.revision,...fields});
const tactic=(s,intent,id=s.battle.pending?.actorId??s.battle.active,map=doc)=>
  step(s,'tactic',{actorId:id,intent},map);
const act=(s,action,options={})=>tactic(s,{kind:'act',aim:{action,...options}});
const cast=(s,id,target)=>act(s,id,{slot:1,...(Array.isArray(target)?{targets:target}:target?{target}:{})});
const slots=s=>[s.actors.hero.slots[0],s.actors.ally.slots[0]];
const ctx=s=>({actor:BoardSample.owner(s),revision:s.revision,play:'two-casters'});
test('guided Hex offers six abilities and only confirmation spends a slot',()=>{
  const start=party(api.defaults('warlock')),context=ctx(start);
  const target=start.battle.units.guardian.name;
  for(const name of ['Strength','Dexterity','Constitution','Intelligence','Wisdom','Charisma']){
    const stat=name.slice(0,3).toLowerCase();
    const result=cold(BoardSample.confirm(doc,start,{action:'hex',target:'guardian',slot:1,ability:stat}));
    assert.equal(result.battle.units.hero.hexAbility,stat);
    assert.deepEqual(slots(result),[0,1]);
  }
  const hex={action:'hex',target:'guardian',slot:1};
  assert.equal(BoardSample.confirm(doc,start,hex).battle.units.hero.hexAbility,'str');
  assert.throws(()=>tactic(start,{kind:'act',aim:{...hex,ability:'stealth'}}));
});
function cold(s,map=doc){
  // A new document bypasses the per-document cache, forcing full replay.
  assert.deepEqual(BoardSample.verify(copy(map),copy(s)),s);
  return s;
}
function both(seed=1832){
  const start=party(cleric(),cleric(),seed);
  return cast(act(cast(start,'bless',['hero','ally']),'end'),faith,'ally');
}

test('two Wizards each pay one slot, cancel freely and keep independent clocks across re-entry',()=>{
  const start=party(wizard());
  const aim=tactic(start,{kind:'aim',aim:{action:retreat,slot:1}});
  const cancel=tactic(cold(aim),{kind:'cancel'});
  assert.deepEqual(slots(cancel),[2,2]);
  assert.throws(()=>tactic(cancel,{kind:'act',aim:{action:retreat,slot:1}},'ally'));
  assert.throws(()=>cast(cancel,'bless','hero'));
  const first=cast(cancel,retreat);
  assert.deepEqual(slots(first),[1,2]);
  assert.equal(first.battle.units.hero.move,start.battle.units.hero.move*2);
  assert.equal(first.battle.units.hero.bonus,false);
  assert.equal(first.battle.units.hero.action,true);
  assert.throws(()=>act(first,'quick-dash'));
  assert.throws(()=>cast(first,'magic-missile',['guardian']));
  const second=cast(act(first,'end'),retreat);
  assert.deepEqual(slots(second),[1,1]);
  const outside=cold(act(second,'withdraw'));
  assert.equal(outside.concentration,undefined);
  assert.deepEqual(focuses(outside),['hero','ally'].map(caster=>({caster,spell:retreat,targets:[caster],left:99})));
  const elapsed=BoardSample.elapsed(outside,5);
  const back=cold(BoardSample.engage(doc,elapsed));
  assert.equal(back.battle.units.hero.focusSeconds,5);
  assert.equal(back.battle.units.ally.focusSeconds,5);
  const dash=act(back,'quick-dash');
  assert.equal(dash.battle.units.hero.move,back.battle.units.hero.move*2);
  assert.deepEqual(slots(dash),[1,1]);
  assert.throws(()=>act(dash,'quick-dash'));
  const recast=cold(act(cast(back,retreat),'withdraw'));
  assert.deepEqual(slots(recast),[0,1]);
  assert.deepEqual(focuses(recast),[
    {caster:'hero',spell:retreat,targets:['hero'],left:99},
    {caster:'ally',spell:retreat,targets:['ally'],left:98,seconds:5}
  ]);
  const tick=cold(BoardSample.elapsed(recast,1));
  assert.deepEqual(focuses(tick).map(f=>[f.left,f.seconds]),[[99,1],[97,undefined]]);
  const ended=cold(release(tick,'ally'));
  assert.deepEqual(focuses(ended),focuses(tick).slice(0,1));
  assert.throws(()=>release(ended,'ally'));
  assert.throws(()=>release(ended));
  for(const mutate of [
    s=>s.concentrations[0].seconds++,s=>s.concentrations[0].caster='ally',
    s=>s.actors.hero.slots[0]++,s=>delete s.concentrations
  ]){
    const forged=copy(recast);mutate(forged);
    assert.throws(()=>BoardSample.verify(copy(doc),forged));
  }
});

test('two clerics retain separate effects and only the affected clock expires, splits or ends',()=>{
  const focus=both();
  assert.deepEqual(slots(focus),[1,1]);
  assert.ok(focus.battle.units.ally.blessed&&focus.battle.units.ally.faith);
  const dismissed=act(focus,'end-focus');
  assert.ok(dismissed.battle.units.ally.blessed&&!dismissed.battle.units.ally.faith);
  assert.equal(dismissed.battle.units.hero.focus,'bless');
  assert.deepEqual(slots(dismissed),[1,1]);
  const out=cold(act(focus,'withdraw'));
  const view=BoardSample.engage(doc,out).battle;
  assert.ok(view.units.hero.blessed&&!view.units.hero.faith);
  assert.ok(view.units.ally.blessed&&view.units.ally.faith);
  const last=BoardSample.elapsed(out,53);
  assert.equal(focuses(last)[0].seconds,5);
  const expired=cold(BoardSample.elapsed(last,1));
  assert.deepEqual(focuses(expired),[{caster:'ally',spell:faith,targets:['ally'],left:90}]);
  const separate=release(act(cast(act(cast(party(wizard()),retreat),'end'),retreat),'withdraw'),'ally');
  assert.deepEqual(focuses(separate).map(f=>f.caster),['hero']);
  assert.equal(BoardSample.engage(doc,separate).battle.units.hero.focus,retreat);
  for(const duration of ['short','long']){
    const rest=cold(BoardSample.outside(BoardSample.elapsed(out,duration==='short'?3600:28800),h=>{
      for(const [id,a] of Object.entries(h.sheets))h.sheets[id]=duration==='short'?C.shortRest(a):C.longRest(a);
    }));
    assert.deepEqual(focuses(rest),[]);
    assert.deepEqual(slots(rest),duration==='short'?[1,1]:[2,2]);
  }
});

test('Bless includes its own concentration save and ends independently on a failed check',()=>{
  for(const [seed,success] of [[573,true],[918,false]]){
    const after=cold(tactic(act(both(seed),'end'),{kind:'auto'}));
    const {units,rolls}=after.battle;
    const save=rolls.findIndex(r=>r.kind==='concentration');
    assert.ok(save>=0);
    assert.deepEqual(rolls.slice(save,save+2).map(r=>[r.actorId,r.kind,r.value]),
      [['hero','concentration',success?7:1],['hero','bless',3]]);
    assert.equal(units.hero.focus,success?'bless':'');
    assert.equal(!!units.ally.blessed,success);
    assert.equal(units.ally.focus,faith);
    assert.equal(units.ally.faith,true);
    assert.deepEqual(slots(after),[1,1]);
  }
});

test('overlapping spells grant a single bonus, and another caster can maintain it',()=>{
  const start=party(cleric());
  const one=cast(start,'bless','hero'),two=cast(act(one,'end'),'bless','hero');
  assert.ok(act(two,'end-focus').battle.units.hero.blessed);
  const after=cold(tactic(act(two,'end'),{kind:'auto'}));
  assert.ok(after.battle.units.hero.blessed);
  assert.equal(after.battle.units.hero.focus,'bless');
  const stacked=cast(act(cast(party(cleric(),cleric(),918),faith,'hero'),'end'),faith,'hero');
  const defended=cold(tactic(act(stacked,'end'),{kind:'auto'}));
  assert.ok(defended.battle.log.some(line=>line.includes('18 vs 19 miss')));
  assert.equal(defended.actors.hero.hp,stacked.actors.hero.hp);
  const mixed=cast(act(cast(party(cleric(),wizard()),'bless','ally'),'end'),retreat);
  const attack=act(mixed,'fire-bolt',{slot:0,target:'guardian'});
  assert.equal(attack.battle.rolls.filter(r=>r.kind==='bless'&&r.actorId==='ally').length,1);
  assert.deepEqual(slots(attack),[1,1]);
});

test('a second eligible caster gets a fresh reaction after the first declines Feather Fall',()=>{
  const map=copy(doc),yard=map.floors[0],bard=api.defaults('bard');
  yard.heights=yard.rows.map(row=>Array(row.length).fill(0));yard.heights[5][2]=10;
  bard.picks['class-known'][0]='feather-fall';
  const start=party(wizard(),bard,1832,map);
  const falling=tactic(start,{kind:'act',aim:{action:'move',cell:{q:2,r:4}}},'hero',map);
  assert.equal(falling.battle.pending.actorId,'hero');
  const offered=cold(tactic(falling,{kind:'react',accept:false},'hero',map),map);
  assert.deepEqual(slots(offered),[2,2]);
  assert.equal(offered.battle.pending.actorId,'ally');
  assert.throws(()=>tactic(offered,{kind:'react',accept:true},'hero',map));
  const saved=cold(tactic(offered,{kind:'react',accept:true},'ally',map),map);
  assert.deepEqual(slots(saved),[2,1]);
  assert.ok(saved.battle.units.hero.reaction&&!saved.battle.units.ally.reaction);
  assert.equal(saved.actors.hero.hp,start.actors.hero.hp);
  const declined=cold(tactic(offered,{kind:'react',accept:false},'ally',map),map);
  assert.equal(declined.battle.pending,null);
  assert.ok(declined.actors.hero.hp<start.actors.hero.hp);
  assert.deepEqual(slots(declined),[2,2]);
});

test('a non-Wizard can accept Shield without spending the other caster’s reaction or slot',()=>{
  const s=party(api.defaults('sorcerer'));
  const hit=cold(tactic(act(act(s,'end'),'end'),{kind:'auto'}));
  assert.equal(hit.battle.pending.kind,'shield');
  const saved=cold(tactic(hit,{kind:'react',accept:true}));
  assert.deepEqual(slots(saved),[1,2]);
  assert.equal(saved.actors.hero.hp,s.actors.hero.hp);
  assert.ok(saved.battle.units.ally.reaction);
});

test('DM choices and direct controls agree on action costs, targets and optional concentration release',()=>{
  const s=party(cleric());
  const committed=cold(BoardSample.confirm(doc,s,{action:'bless',slot:1,targets:['hero','ally']}));
  assert.deepEqual(committed.actors,cast(s,'bless',['hero','ally']).actors);
  assert.ok(committed.battle.units.ally.blessed);
  const released=act(committed,'end-focus');
  assert.equal(released.battle.units.hero.focus,'');
  assert.equal(released.battle.units.hero.action,committed.battle.units.hero.action);
  const T=createTactics(S.map(doc).adapter(s));
  assert.ok(T.preview(s.battle,{action:'bless',targets:['hero','hero'],slot:1}).reason);
  assert.ok(T.preview(s.battle,{action:'bless',targets:['guardian'],slot:1}).reason);
  assert.ok(T.preview(s.battle,{action:faith,target:'hero',slot:0}).reason);
  assert.throws(()=>cast(committed,faith,'ally'));
});
