// Public Beacon Watch only. Hero and ally always start as accepted builds.
'use strict';
const BoardSample=require('./class-board54.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Characters:C,Square:S,createTactics,DMTactics:DM}=require('../campaign/game-runtime.cjs');
const K=C.creator2,base=cls=>K.defaults(cls);
const doc={...require('../campaign/square.json'),startLevel:1,rest:true};
const near={...doc,encounter:{...doc.encounter,at:[2,4]}};
const armor={...doc,encounter:{...doc.encounter,template:'animated-armor'}};
const north={q:2,r:4},guardian={target:'guardian'},first={...guardian,slot:1};
const start=(d,map=doc,seed=1832,other=d)=>BoardSample.actors(map,seed,d.cls,K.party(d,{...other,name:'Nova'}));
const party=(d,map=doc,seed=1832,other=d)=>BoardSample.engage(map,start(d,map,seed,other));
const tactic=(s,intent,map=doc,id=s.battle.pending?.actorId??s.battle.active)=>
  BoardSample.roll(map,s,{kind:'tactic',actorId:id,intent,revision:s.revision});
const act=(s,action,details={},map=doc)=>tactic(s,{kind:'act',aim:{action,...details}},map);
const spell=(cls,key,id)=>{
  const d=base(cls);d.picks['class-'+key][0]=id;return K.adjust(d);
};
const cold=(s,map=doc)=>{
  assert.deepEqual(BoardSample.verify(structuredClone(map),structuredClone(s)),s);
  return s;
};
const rules=(s,map=doc)=>createTactics(S.map(map).adapter(s));
const rolls=(s,id)=>s.battle.rolls.filter(r=>r.kind===id);
const context=s=>({actor:BoardSample.owner(s),revision:s.revision,play:'caster-check'});
const guarded=u=>[u.hp,u.stable,u.successes,u.failures];
const auto=(s,map=doc)=>tactic(s,{kind:'auto'},map);

test('dying hero, same actor and price through the DM and board, no automatic spend',()=>{
  const s=party(base('cleric'),near,1840),down=auto(act(s,'end',{},near),near);
  assert.equal(down.battle.active,'ally');
  assert.deepEqual(guarded(down.battle.units.hero),[0,false,0,0]);
  const use={slot:1,target:'hero'};
  const preview=tactic(down,{kind:'aim',aim:{action:'healing-word',...use}},near);
  const cancel=tactic(cold(preview,near),{kind:'cancel'},near);
  assert.deepEqual(cancel.actors,down.actors);
  assert.deepEqual(cancel.battle.rolls,down.battle.rolls);
  assert.throws(()=>tactic(down,{kind:'act',aim:{action:'healing-word',...use}},near,'hero'));
  assert.throws(()=>act(down,'healing-word',{target:'hero',slot:2},near));
  const healing=cold(BoardSample.confirm(near,down,{action:'healing-word',...use}),near);
  assert.deepEqual(healing.actors,act(down,'healing-word',use,near).actors);
  // 2 on the d4, +3 Wisdom, +3 Disciple of Life.
  assert.deepEqual(guarded(healing.battle.units.hero),[8,false,0,0]);
  assert.deepEqual(healing.actors.hero.slots,[2,0,0]);
  assert.deepEqual(healing.actors.ally.slots,[1,0,0]);
  assert.equal(rolls(healing,'healing-word')[0].actorId,'ally');
  assert.equal(healing.battle.units.ally.bonus,false);
  assert.equal(healing.battle.units.ally.action,true);
  assert.throws(()=>act(healing,'healing-word',use,near));
  assert.throws(()=>act(healing,'cure-wounds',use,near));
  assert.throws(()=>act(healing,'inflict-wounds',first,near));
  const follow=act(healing,'sacred-flame',guardian,near);
  assert.equal(follow.battle.units.ally.action,false);
  assert.deepEqual(follow.actors.ally.slots,[1,0,0]);
  const cure=cold(act(down,'cure-wounds',use,near),near);
  assert.equal(cure.actors.hero.hp,cure.battle.units.hero.maxHp);
  assert.equal(rolls(cure,'cure-wounds')[0].sides,8);
  assert.equal(cure.battle.units.ally.action,false);
  assert.throws(()=>act(cure,'healing-word',use,near));
  assert.throws(()=>act(s,'cure-wounds',{target:'ally',slot:1},near));
});

test('Spare the Dying clears death saves without granting HP or consuming a spell slot',()=>{
  const s=party(base('cleric'),near,1835);
  const dying=auto(auto(act(act(s,'end',{},near),'end',{},near),near),near);
  assert.equal(dying.battle.units.hero.failures,1);
  const stable=cold(act(dying,'spare-the-dying',{target:'hero'},near),near);
  assert.deepEqual(guarded(stable.battle.units.hero),[0,true,0,0]);
  assert.deepEqual(stable.battle.rolls,dying.battle.rolls);
  assert.deepEqual(stable.actors.ally.slots,[2,0,0]);
  assert.equal(stable.battle.units.ally.action,false);
  assert.throws(()=>act(s,'spare-the-dying',{target:'ally'},near));
});

test('cantrips, touch attacks and ranged attacks roll the right dice and enforce sight, slots and range',()=>{
  const cases=[
    [base('cleric'),'sacred-flame','dex',8],
    [base('sorcerer'),'acid-splash','dex',6],
    [spell('sorcerer','cantrips','poison-spray'),'poison-spray','con',12,near],
    [base('warlock'),'eldritch-blast',null,10],
    [base('druid'),'produce-flame',null,8],
    [spell('druid','cantrips','thorn-whip'),'thorn-whip',null,6,near],
    [spell('wizard','cantrips','shocking-grasp'),'shocking-grasp',null,8,near],
    [base('cleric'),'inflict-wounds',null,10,near,1,3]
  ];
  for(const [d,id,save,sides,map=doc,slot=0,count=1] of cases){
    const s=party(d,map),after=cold(act(s,id,{...guardian,slot},map),map);
    const added=after.battle.rolls.slice(s.battle.rolls.length);
    assert.equal(added.length,1+count,id);
    assert.equal(added[0].kind,save||id,id);
    assert.equal(added[0].actorId,save?'guardian':'hero',id);
    assert.equal(added[0].sides,20);
    assert(added.slice(1).every(r=>r.kind===id&&r.sides===sides&&r.actorId==='hero'));
    const amount=added.slice(1).reduce((n,r)=>n+r.value,0);
    assert.equal(after.foe.hp,s.foe.hp-amount,id);
    assert.equal(after.actors.hero.slots[0],s.actors.hero.slots[0]-slot);
    assert.equal(after.battle.units.hero.action,false);
    assert.equal(after.battle.units.guardian.reaction,id!=='shocking-grasp');
    assert.throws(()=>act(s,id,{target:'ally',slot},map));
  }
  const s=party(base('cleric'));
  assert.throws(()=>act(s,'inflict-wounds',first));
  assert.throws(()=>act(s,'sacred-flame',first));
  assert.throws(()=>act(s,'eldritch-blast',guardian));
  const silent=structuredClone(doc);silent.floors[0].silence=[[2,5]];
  const quiet=party(base('cleric'),silent);
  assert.match(rules(quiet,silent).preview(quiet.battle,{action:'sacred-flame',...guardian}).reason,/Silence/);
  const plated={...near,encounter:{...near.encounter,template:'animated-armor'}};
  const guarded=party(base('bard'),plated);
  assert.match(rules(guarded,plated).preview(guarded.battle,{action:'vicious-mockery',...guardian}).reason,/immune/);
  const cover=structuredClone(doc);cover.floors[0].rows[2]='.l.l..';
  const covered=party(base('cleric'),cover);
  const T=rules(covered,cover);
  assert.match(T.preview(covered.battle,{action:'guiding-bolt',...first}).text,/Cover/);
  assert.doesNotMatch(T.preview(covered.battle,{action:'sacred-flame',...guardian}).text,/Cover/);
  assert.equal(act(covered,'sacred-flame',guardian,cover).foe.hp,34);
});

test('Guiding Bolt and Vicious Mockery apply once. The actor who cast a timed spell owns its expiration',()=>{
  const guided=cold(act(party(base('cleric')),'guiding-bolt',first));
  const tag=guided.battle.units.guardian.guided;
  assert.equal(tag.caster,'hero');
  assert.equal(rolls(guided,'guiding-bolt').length,5);
  const again=act(act(guided,'end'),'guiding-bolt',first);
  assert.equal(rolls(again,'guiding-bolt').filter(r=>r.actorId==='ally'&&r.sides===20).length,2);
  assert.notEqual(again.battle.units.guardian.guided?.caster,'hero');
  const forged=structuredClone(guided);forged.battle.units.guardian.guided.until++;
  assert.throws(()=>rules(guided).validate(forged.battle,forged));
  assert.throws(()=>BoardSample.verify(structuredClone(doc),forged));
  const mocked=cold(act(party(base('bard')),'vicious-mockery',guardian));
  assert.equal(mocked.battle.units.guardian.mocked.caster,'hero');
  const response=cold(auto(act(act(mocked,'end'),'end')));
  assert.equal(rolls(response,'attack').length,2);
  assert.equal(response.battle.units.guardian.mocked,undefined);
  const ray=spell('sorcerer','known','ray-of-sickness');
  const sick=cold(act(party(ray),'ray-of-sickness',first));
  assert.equal(sick.battle.units.guardian.poisoned.caster,'hero');
  assert.equal(rolls(sick,'con').length,1);
  const next=auto(act(act(sick,'end'),'end'));
  assert.equal(next.battle.active,'hero');
  assert(next.battle.units.guardian.poisoned);
  assert.equal(act(next,'end').battle.units.guardian.poisoned,undefined);
  const touch=spell('wizard','cantrips','chill-touch');
  const chilled=act(party(touch),'chill-touch',guardian);
  assert.equal(chilled.battle.units.guardian.chilled.caster,'hero');
  const held=cold(auto(act(act(chilled,'end'),'end')));
  assert.equal(held.battle.pending.kind,'shield');
  assert(held.battle.units.guardian.chilled);
  const turn=cold(tactic(held,{kind:'react',accept:false}));
  assert.equal(turn.battle.active,'hero');
  assert.equal(turn.battle.units.guardian.chilled,undefined);
});

test('area spells show friendly fire, share damage, push on failure only and cost one slot',()=>{
  const burn=spell('sorcerer','known','burning-hands');
  const map=structuredClone(near);map.start.ally=[3,3];
  const opening=party(burn,map),T=rules(opening,map),aim={cell:north,slot:1};
  const preview=T.preview(opening.battle,{action:'burning-hands',...aim});
  assert(preview.risk);
  assert.deepEqual(preview.affected,['ally','guardian']);
  assert.match(preview.text,/Nova.*Dire wolf.*Party at risk/);
  assert.throws(()=>act(opening,'burning-hands',{slot:1,cell:{q:1,r:4}},map));
  const after=cold(act(opening,'burning-hands',aim,map),map);
  assert.equal(rolls(after,'burning-hands').length,3);
  assert.equal(rolls(after,'dex').length,2);
  assert.equal(after.foe.hp,30);
  assert.equal(opening.actors.ally.hp-after.actors.ally.hp,3);
  assert.equal(after.actors.hero.slots[0],1);
  const thunder=spell('bard','known','thunderwave');
  const failed=cold(act(party(thunder,near),'thunderwave',aim,near),near);
  assert.equal(failed.foe.r,2);
  assert.equal(failed.foe.hp,30);
  const passed=cold(act(party(thunder,near,1833),'thunderwave',aim,near),near);
  assert.equal(passed.foe.r,4);
  assert.equal(passed.foe.hp,36);
  const warlock=spell('warlock','known','arms-of-hadar');
  const area=cold(act(party(warlock,near),'arms-of-hadar',{slot:1},near),near);
  assert.equal(rolls(area,'arms-of-hadar').length,2);
  assert.equal(area.battle.units.guardian.reaction,false);
  assert.equal(area.battle.units.ally.reaction,false);
  assert.equal(area.battle.units.hero.reaction,true);
  assert.equal(area.actors.hero.slots[0],0);
  assert.equal(area.actors.ally.slots[0],1);
});

function grow(d,map,learn,invocations,seed=1832){
  const s=start(d,map,seed),T=rules(s,map);
  for(const level of [2,3]){
    let opts=C.growth.options(s.actors.hero,level);
    if(level===3&&learn)for(const suffix of ['book','learn','prepared']){
      const id='growth-spell-'+suffix;
      if(!opts.fields.find(f=>f.id===id)?.options[learn])continue;
      const old=opts.picks[id];
      opts.picks[id]=[learn,...old.filter(x=>x!==learn)].slice(0,old.length);
      opts=C.growth.options(s.actors.hero,level,opts.picks);
    }
    const {picks}=opts;
    if(invocations)picks['growth-invocations']=invocations;
    s.actors.hero=C.growth.apply(s.actors.hero,{level,picks});
  }
  s.actors.hero=C.longRest(s.actors.hero);
  const b=T.create(s,s.floor,{guardian:s.foe.hp});
  const run=(state,action,fields={})=>T.step(state,state.active,{kind:'act',aim:{action,...fields}});
  return {T,b,run,s};
}
test('real level-three choices give Shatter, upcasting and Agonizing Blast with deterministic replay',()=>{
  const sorcerer=spell('sorcerer','known','burning-hands');
  const {T,b}=grow(sorcerer,armor,'shatter');
  const request={kind:'act',aim:{action:'shatter',slot:2,cell:{q:3,r:1}}};
  const bad=structuredClone(request);bad.aim.slot=1;
  assert.throws(()=>T.step(b,'hero',bad));
  const missing=structuredClone(b);missing.units.hero.hasFocus=false;
  assert.match(T.preview(missing,request.aim).reason,/focus/);
  const result=T.step(b,'hero',request);
  const tape=result.rolls.slice(b.rolls.length);
  assert.equal(tape.filter(r=>r.kind==='con').length,2);
  assert.equal(tape.filter(r=>r.kind==='shatter'&&r.sides===8).length,3);
  assert.deepEqual(result.units.hero.slots,[4,1,0]);
  assert.deepEqual(T.step(b,'hero',request,tape),result);
  const divergent=structuredClone(tape);divergent.at(-1).value++;
  assert.throws(()=>T.step(b,'hero',request,divergent));
  const raised=grow(sorcerer,near,'shatter');
  const cast=raised.T.step(raised.b,'hero',{kind:'act',aim:{action:'burning-hands',slot:2,cell:north}});
  assert.equal(cast.rolls.filter(r=>r.kind==='burning-hands').length,4);
  const warlock=grow(base('warlock'),doc,null,['agonizing-blast','eldritch-spear']);
  const blast=warlock.T.step(warlock.b,'hero',{kind:'act',aim:{action:'eldritch-blast',...guardian}});
  const die=blast.rolls.find(r=>r.kind==='eldritch-blast'&&r.sides===10);
  assert.equal(37-blast.units.guardian.hp,die.value+blast.units.hero.profile.mods.cha);
});

test('Blade Ward lasts through the next turn, and temporary HP from Heroism follow the source',()=>{
  const bard=spell('bard','cantrips','blade-ward');
  const ward=cold(act(party(bard,near),'blade-ward',{},near),near);
  const next=cold(auto(act(act(ward,'end',{},near),'end',{},near),near),near);
  assert.equal(next.actors.hero.hp,6);
  assert(next.battle.units.hero.warded);
  assert.equal(act(next,'end',{},near).battle.units.hero.warded,undefined);
  const singer=spell('bard','known','heroism');
  const singing=act(party(singer,near),'heroism',{slot:1,target:'ally'},near);
  assert.equal(singing.battle.units.ally.heroBuffer,undefined);
  const ally=cold(act(singing,'end',{},near),near);
  assert.deepEqual(ally.battle.units.ally.heroBuffer,{caster:'hero',hp:3});
  const outside=cold(act(ally,'withdraw',{},near),near);
  assert.deepEqual(outside.concentrations,[{caster:'hero',spell:'heroism',targets:['ally'],left:9}]);
  const resume=cold(BoardSample.engage(near,outside),near);
  assert.equal(resume.battle.units.ally.heroic,true);
  const clear=act(resume,'end-focus',{},near);
  assert(!clear.battle.units.ally.heroic&&!clear.battle.units.ally.heroBuffer);
  const {T,b,run}=grow(base('bard'),near,'heroism');
  const pair=run(b,'heroism',{slot:2,targets:['hero','ally']});
  assert.equal(pair.units.hero.focusSecond,'ally');
  assert.deepEqual(pair.units.hero.slots,[4,1,0]);
  assert.equal(run(pair,'end').units.ally.heroBuffer.hp,3);
  assert(T.preview(b,{action:'heroism',slot:1,targets:['hero','ally']}).reason);
});

test('Blur, Barkskin and Divine Favor change the actual attack, including a separate smite decision',()=>{
  const map={...near,start:{...near.start,ally:[5,5]}};
  for(const [cls,id] of [['druid','barkskin'],['sorcerer','blur']]){
    const {T,b,run}=grow(base(cls),map,id);
    const defending=run(b,id,{slot:2,...(id==='barkskin'?{target:'hero'}:{})});
    assert.equal(defending.units.hero.focus,id);
    if(id==='barkskin')assert.equal(T.ac(defending.units.hero),16);
    const attack=T.step(run(run(defending,'end'),'end'),'guardian',{kind:'auto'});
    assert.equal(attack.rolls.filter(r=>r.kind==='attack').length,id==='blur'?2:1);
    assert.equal(attack.units.hero.hp,b.units.hero.hp);
    assert.equal(run(attack,'end-focus').units.hero.focus,'');
  }
  const {T,b,run}=grow(base('paladin'),near,'divine-favor');
  const empowered=run(b,'divine-favor',{slot:1});
  assert(!empowered.units.hero.bonus&&empowered.units.hero.action);
  const choice=run(empowered,'strike',guardian);
  assert.equal(choice.pending.kind,'divine-smite');
  const hit=T.step(choice,'hero',{kind:'react',accept:false});
  assert.equal(hit.rolls.filter(r=>r.kind==='divine-favor'&&r.sides===4).length,1);
  assert.deepEqual(hit.units.hero.slots,empowered.units.hero.slots);
});

test('Acid Arrow delays the second roll until after the target resolves its pending attack',()=>{
  const {T,b,run}=grow(base('wizard'),doc,'melfs-acid-arrow');
  const hit=run(b,'melfs-acid-arrow',{slot:2,...guardian});
  assert.equal(hit.units.guardian.acidArrow.caster,'hero');
  const held=T.step(run(run(hit,'end'),'end'),'guardian',{kind:'auto'});
  assert.equal(held.pending.kind,'shield');
  assert.equal(held.units.guardian.hp,31);
  const next=T.step(held,held.pending.actorId,{kind:'react',accept:false});
  assert.equal(next.units.guardian.hp,28);
  assert.equal(next.units.guardian.acidArrow,undefined);
  assert.equal(next.rolls.filter(r=>r.kind==='acid-arrow-delayed').length,2);
});

test('a protective spell survives withdrawal, elapsed seconds, and a second encounter without a duplicate grant',()=>{
  const wizard=base('wizard');
  wizard.picks['class-book'][0]=wizard.picks['class-prepared'][0]='mage-armor';
  const bard=spell('bard','known','longstrider');
  const a=party(wizard,doc,1832,bard);
  assert.throws(()=>act(a,'mage-armor',{slot:1,target:'ally'}));
  const shield=cold(act(a,'mage-armor',{slot:1,target:'hero'}));
  const T=rules(shield);
  assert.equal(T.ac(shield.battle.units.hero),15);
  const speeding=cold(act(act(shield,'end'),'longstrider',{slot:1,target:'ally'}));
  assert.equal(speeding.battle.units.ally.move,40);
  const out=cold(act(speeding,'withdraw'));
  assert.deepEqual(out.buffs,[
    {spell:'mage-armor',caster:'hero',target:'hero',left:4799},
    {spell:'longstrider',caster:'ally',target:'ally',left:599}
  ]);
  const elapsed=BoardSample.elapsed(out,11);
  const back=cold(BoardSample.engage(doc,elapsed));
  assert.equal(back.buffs,undefined);
  assert.equal(T.ac(back.battle.units.hero),15);
  assert.deepEqual(back.battle.units.ally.buffs,[{spell:'longstrider',caster:'ally',target:'ally',left:598,seconds:5}]);
  const forged=structuredClone(back);
  forged.battle.units.ally.buffs[0].seconds=6;
  assert.throws(()=>T.validate(forged.battle,forged));
  assert.throws(()=>BoardSample.verify(structuredClone(doc),forged));
  const later=BoardSample.elapsed(out,3600);
  assert.deepEqual(later.buffs,[{spell:'mage-armor',caster:'hero',target:'hero',left:4199}]);
});

test('Armor of Agathys absorbs the hit and retaliates once. False Life and invocations spend the proper slot',()=>{
  const ice=cold(act(party(base('warlock'),near),'armor-of-agathys',{slot:1},near),near);
  assert.equal(ice.battle.units.hero.buffs[0].hp,5);
  const attacked=cold(auto(act(act(ice,'end',{},near),'end',{},near),near),near);
  assert.equal(attacked.foe.hp,32);
  assert.equal(attacked.actors.hero.hp,6);
  assert.equal(attacked.battle.units.hero.buffs,undefined);
  const caster=spell('sorcerer','known','false-life');
  const live=cold(act(party(caster),'false-life',{slot:1}));
  assert.equal(live.battle.units.hero.buffs[0].hp,rolls(live,'false-life')[0].value+4);
  const past=cold(act(live,'withdraw'));
  const future=cold(BoardSample.engage(doc,past));
  assert.equal(future.battle.units.hero.buffs[0].hp,live.battle.units.hero.buffs[0].hp);
  assert.deepEqual(future.battle.rolls.map(r=>r.kind),['initiative','initiative','initiative']);
  const {T,b,run}=grow(base('warlock'),doc,null,['fiendish-vigor','armor-of-shadows']);
  const vigor=run(b,'false-life');
  assert(vigor.units.hero.buffs[0].hp>=5);
  assert.deepEqual(vigor.units.hero.slots,b.units.hero.slots);
  assert(!vigor.units.hero.action);
  assert(T.preview(b,{action:'mage-armor',target:'ally'}).reason);
  assert(T.preview(b,{action:'mage-armor',target:'hero'}).reason);
  assert.throws(()=>run(b,'false-life',{slot:1}));
});

test('Hellish Rebuke belongs to the damaged actor and resumes the interrupted turn once',()=>{
  const d=spell('warlock','known','hellish-rebuke');
  for(const map of [near,{...armor,encounter:{...armor.encounter,at:[2,4]}}]){
    const s=party(d,map);
    assert.throws(()=>act(s,'hellish-rebuke',first,map));
    const pending=cold(auto(act(act(s,'end',{},map),'end',{},map),map),map);
    assert.equal(pending.battle.pending.kind,'hellish-rebuke');
    assert.equal(pending.battle.pending.actorId,'hero');
    const use={kind:'react',accept:true};
    assert.throws(()=>tactic(pending,use,map,'ally'));
    const forged=structuredClone(pending);
    forged.battle.pending.slot=2;
    assert.throws(()=>BoardSample.verify(map,forged));
    const declined=cold(tactic(pending,{...use,accept:false},map),map);
    assert.equal(declined.actors.hero.slots[0],1);
    assert.equal(declined.foe.hp,s.foe.hp);
    const cast=cold(tactic(pending,use,map),map);
    assert.equal(cast.battle.pending,null);
    assert.equal(cast.actors.hero.slots[0],0);
    assert.equal(cast.actors.ally.slots[0],1);
    assert.equal(rolls(cast,'hellish-rebuke').length,2);
    assert.equal(rolls(cast,'attack').length,map===near?1:2);
    assert.equal(rolls(cast,'dex').length,1);
    if(map===near)assert.equal(cast.foe.hp,s.foe.hp-14);
  }
});

test('Bane applies once to enemy attacks and saves. Multiple sources can end separately',()=>{
  const d=spell('bard','known','bane');
  const s=party(d);
  assert.throws(()=>act(s,'bane',{slot:1,targets:['guardian','guardian']}));
  const one=cold(act(s,'bane',{slot:1,targets:['guardian']}));
  assert.equal(one.battle.units.guardian.baned,true);
  const both=cold(act(act(one,'end'),'bane',first));
  assert.equal(rolls(both,'cha').length,2);
  assert.equal(rolls(both,'bane').length,1);
  const single=cold(act(both,'end-focus'));
  assert.equal(single.battle.units.hero.focus,'bane');
  assert.equal(single.battle.units.guardian.baned,true);
  const attack=cold(auto(act(act(one,'end'),'end')));
  assert.equal(rolls(attack,'bane').length,1);
  assert.equal(rolls(attack,'attack').length,1);
  const save=cold(act(act(act(party(d,doc,1832,base('sorcerer')),'bane',first),'end'),'acid-splash',guardian));
  assert.equal(rolls(save,'bane').length,1);
  assert.equal(rolls(save,'dex').length,1);
  const forged=structuredClone(one);
  forged.battle.units.hero.focusGroup=['ally'];
  assert.throws(()=>rules(one).validate(forged.battle,forged));
});

test('Faerie Fire uses the same area for party and opponents, grants advantage and ends on exit',()=>{
  const d=base('bard'),cell={q:2,r:4};
  const s=party(d,near);
  const plan=rules(s,near).preview(s.battle,{action:'faerie-fire',slot:1,cell});
  assert.deepEqual(plan.affected,['hero','ally','guardian']);
  assert.equal(plan.risk,true);
  const fire=cold(act(s,'faerie-fire',{slot:1,cell},near),near);
  assert.deepEqual(fire.battle.units.hero.focusGroup,['ally','guardian']);
  assert.equal(rolls(fire,'dex').length,3);
  assert.equal(cold(act(fire,'withdraw',{},near),near).concentrations,undefined);
  const cast=act(party(d,doc,1832,base('sorcerer')),'faerie-fire',{slot:1,cell:{q:3,r:1}});
  const arc=cold(act(act(cast,'end'),'fire-bolt',guardian));
  assert.equal(rolls(arc,'fire-bolt').filter(r=>r.sides===20).length,2);
  const sameParty=act(party(d),'faerie-fire',{slot:1,cell:{q:3,r:1}});
  const loss=cold(auto(act(act(sameParty,'end'),'end')));
  assert.equal(loss.battle.units.hero.focus,'');
  assert.equal(loss.battle.units.guardian.outlined,undefined);
});

test('Witch Bolt repeats damage once per action without recasting, replacing the action breaks the link',()=>{
  const d=spell('sorcerer','known','witch-bolt');
  const hit=cold(act(party(d),'witch-bolt',first));
  assert.throws(()=>act(hit,'sustain-witch-bolt'));
  const next=cold(auto(act(act(hit,'end'),'end')));
  assert.equal(cold(act(next,'dodge')).battle.units.hero.focus,'');
  const continued=cold(act(next,'sustain-witch-bolt'));
  assert.deepEqual(rolls(continued,'witch-bolt').map(d=>d.sides),[20,12,12]);
  assert.equal(continued.actors.hero.slots[0],1);
  assert.equal(continued.battle.units.hero.action,false);
  assert.equal(continued.battle.units.guardian.arced,true);
  const stop=cold(act(continued,'end-focus'));
  assert.equal(stop.battle.units.guardian.arced,undefined);
});

test('Hex keeps its chosen ability, applies to its caster’s hits only and leaves saves alone',()=>{
  const d=base('warlock'),s=party(d);
  const aim={action:'hex',...first,ability:'dex'};
  assert.throws(()=>act(s,'hex',{...first,ability:'stealth'}));
  const choose=cold(tactic(s,{kind:'aim',aim}));
  assert.equal(choose.battle.aim.ability,'dex');
  assert.match(rules(s).preview(s.battle,aim).text,/DEX checks/);
  const mark=cold(tactic(choose,{kind:'confirm'}));
  assert.equal(mark.battle.units.hero.hexAbility,'dex');
  assert.equal(mark.battle.units.hero.bonus,false);
  assert.equal(mark.battle.units.hero.action,true);
  assert.equal(mark.actors.hero.slots[0],0);
  assert.equal(mark.actors.ally.slots[0],1);
  const hit=cold(act(mark,'eldritch-blast',guardian));
  assert.equal(rolls(hit,'hex').length,1);
  assert.equal(hit.foe.hp,30);
  const ally=cold(act(act(mark,'end'),'eldritch-blast',guardian));
  assert.equal(rolls(ally,'hex').length,0);
  assert.equal(ally.foe.hp,33);
  const paired=act(act(party(d,doc,1832,base('sorcerer')),'hex',{...first,ability:'dex'}),'end');
  const save=cold(act(paired,'acid-splash',guardian));
  assert.equal(rolls(save,'dex').length,1);
  assert.equal(cold(act(s,'hex',first)).battle.units.hero.hexAbility,'str');
  assert.equal(cold(act(mark,'end-focus')).battle.units.guardian.hexed,undefined);
  assert.equal(cold(act(mark,'withdraw')).concentrations,undefined);
});

test('Hunter’s Mark adds weapon damage only on the marked foe and consumes one ranger slot',()=>{
  const {b,run}=grow(base('ranger'),near,'hunters-mark');
  const marked=run(b,'hunters-mark',first);
  assert.equal(marked.units.hero.bonus,false);
  assert.equal(marked.units.hero.action,true);
  assert.equal(marked.units.hero.slots[0],2);
  const hit=run(marked,'strike',guardian);
  assert.equal(hit.rolls.filter(r=>r.kind==='hunters-mark'&&r.sides===6).length,1);
  assert.equal(hit.units.guardian.hp,28);
});

test('Shillelagh requires wood, changes only its held weapon and ends when stowed',()=>{
  const d=spell('druid','cantrips','shillelagh');
  const denied=party(d,near);
  assert.match(rules(denied,near).preview(denied.battle,{action:'shillelagh'}).reason,/club or quarterstaff/);
  d.picks['gear-primary']=['quarterstaff'];
  const s=party(K.adjust(d),near),T=rules(s,near);
  const cast=cold(act(s,'shillelagh',{},near),near);
  const w=T.primary(cast.battle.units.hero);
  assert.deepEqual([w.die,w.ability,w.damage,w.bonus],[8,'wis',3,5]);
  assert.equal(T.primary(cast.battle.units.ally).die,6);
  assert.equal(cast.battle.units.hero.bonus,false);
  assert.deepEqual(cast.actors.hero.slots,s.actors.hero.slots);
  const hit=cold(act(cast,'strike',guardian,near),near);
  assert.equal(rolls(hit,'damage')[0].sides,8);
  assert.equal(hit.foe.hp,31);
  assert.equal(cold(act(cast,'stow-gear',{},near),near).battle.units.hero.buffs,undefined);
  const exit=cold(act(cast,'withdraw',{},near),near);
  assert.deepEqual(exit.buffs,[{spell:'shillelagh',caster:'hero',target:'hero',weapon:'quarterstaff',left:9}]);
  const back=cold(BoardSample.engage(near,exit),near);
  assert.equal(T.primary(back.battle.units.hero).die,8);
});

test('True Strike grants only its caster advantage against the studied foe on the next turn',()=>{
  const d=spell('sorcerer','cantrips','true-strike');
  d.picks['class-cantrips'][1]='shocking-grasp';
  const s=party(K.adjust(d));
  const study=cold(act(s,'true-strike',guardian));
  assert.equal(study.battle.units.guardian.studied,true);
  const ally=cold(act(study,'end'));
  assert.equal(rolls(cold(act(ally,'ray-of-frost',guardian)),'ray-of-frost').filter(r=>r.sides===20).length,1);
  const prompt=cold(auto(act(ally,'end')));
  const next=cold(tactic(prompt,{kind:'react',accept:true}));
  const hit=cold(act(next,'shocking-grasp',guardian));
  assert.equal(rolls(hit,'shocking-grasp').filter(r=>r.sides===20).length,2);
  assert.equal(hit.battle.units.hero.focus,'');
  assert.equal(hit.battle.units.guardian.studied,undefined);
  const expires=cold(act(next,'end'));
  assert.equal(expires.battle.units.hero.focus,'');
  assert.equal(expires.battle.units.guardian.studied,undefined);
});

test('Dissonant Whispers spends one action and slot, moves on a failed save and preserves reaction on a success',()=>{
  const id='dissonant-whispers',d=base('bard');
  const s=party(d),ctx=context(s);
  const cast=cold(BoardSample.confirm(doc,s,{action:id,...first}));
  assert.equal(cast.battle.units.hero.action,false);
  assert.deepEqual(cast.foe,{q:2,r:0,hp:30});
  assert.deepEqual(cast.foe,act(s,id,first).foe);
  assert.equal(cast.battle.units.guardian.reaction,false);
  assert.equal(cast.battle.units.hero.action,false);
  assert.equal(cast.actors.hero.slots[0],1);
  assert.equal(cast.actors.ally.slots[0],2);
  assert.deepEqual(rolls(cast,id).map(r=>r.sides),[6,6,6]);
  const saved=cold(act(party(d,doc,1834),id,first));
  assert.deepEqual(saved.foe,{q:3,r:1,hp:29});
  assert.equal(saved.battle.units.guardian.reaction,true);
  const {b,run}=grow(d,doc);
  const up=run(b,id,{slot:2,...guardian});
  assert.equal(up.rolls.filter(r=>r.kind===id&&r.sides===6).length,4);
  const patron=base('warlock');
  patron.picks['class-subclass']=['great-old-one'];
  patron.picks['class-known'][0]=id;
  const pact=cold(act(party(K.adjust(patron)),id,first));
  assert.equal(pact.actors.hero.slots[0],0);
  assert.equal(pact.battle.units.guardian.reaction,false);
});

test('Dissonant Whispers refuses unsupported reaction exits and silence, still damages after Shocking Grasp',()=>{
  const id='dissonant-whispers',d=base('bard'),s=party(d,near);
  const preview=rules(s,near).preview(s.battle,{action:id,...first});
  assert.match(preview.reason,/interrupted movement/);
  assert.throws(()=>act(s,id,first,near));
  assert.equal(s.actors.hero.slots[0],2);
  const caster=spell('sorcerer','cantrips','shocking-grasp');
  const shock=act(party(caster,near,1832,d),'shocking-grasp',guardian,near);
  const before=act(shock,'end',{},near),after=cold(act(before,id,first,near),near);
  assert.equal(before.battle.units.guardian.reaction,false);
  assert.equal(after.battle.units.guardian.reaction,false);
  assert.deepEqual(after.foe,{...before.foe,hp:before.foe.hp-5});
  assert.equal(after.actors.ally.slots[0],1);
  const quiet=structuredClone(doc);quiet.floors[0].silence=[doc.encounter.at];
  const silent=party(d,quiet);
  assert.match(rules(silent,quiet).preview(silent.battle,{action:id,...first}).reason,/hear/);
  assert.throws(()=>act(silent,id,first,quiet));
  const metal={...armor,encounter:{...armor.encounter,at:[2,4]}};
  const construct=party(d,metal);
  assert.match(rules(construct,metal).preview(construct.battle,{action:id,...first}).reason,/immune/);
});

test('Thorn Whip offers an optional measured pull on a hit, without spending movement or reactions',()=>{
  const id='thorn-whip',d=spell('druid','cantrips',id),s=party(d);
  const normal=cold(act(s,id,guardian));
  assert.deepEqual(normal.foe,{q:3,r:1,hp:34});
  assert.deepEqual(normal.battle,cold(act(s,id,{...guardian,pull:0})).battle);
  for(const [pull,q,r] of [[5,3,2],[10,2,3]]){
    const effect=cold(act(s,id,{...guardian,pull}));
    assert.deepEqual(effect.foe,{q,r,hp:34});
    assert.deepEqual(effect.battle.rolls,normal.battle.rolls);
    assert.equal(effect.battle.pending,null);
    for(const who of ['hero','ally','guardian']){
      const before=s.battle.units[who],after=effect.battle.units[who];
      assert.equal(after.move,before.move);
      assert.equal(after.reaction,before.reaction);
    }
    assert.equal(effect.battle.units.hero.action,false);
    assert.deepEqual(effect.actors.hero.slots,s.actors.hero.slots);
  }
  const miss=party(d,doc,1846);
  assert.deepEqual(cold(act(miss,id,{...guardian,pull:10})).foe,miss.foe);
  const close=party(d,near);
  assert.throws(()=>act(close,id,{...guardian,pull:5},near));
  assert.equal(cold(act(close,id,guardian,near),near).foe.hp,34);
  const blocked=structuredClone(doc);
  blocked.floors[0].rows[2]='.llll.';
  const gap=party(d,blocked);
  assert.throws(()=>act(gap,id,{...guardian,pull:10},blocked));
  assert.equal(rules(gap,blocked).preview(gap.battle,{action:id,...guardian}).reason,'');
  const occupied=structuredClone(doc);
  occupied.start.ally=[3,2];
  const turn=party(d,occupied,1833);
  const diagonal=cold(act(turn,id,{...guardian,pull:5},occupied),occupied);
  assert.deepEqual(diagonal.foe,{q:2,r:2,hp:36});
  assert.equal(diagonal.battle.units.ally.q,3);
  assert.equal(diagonal.battle.pending,null);
  const giant=structuredClone(s.battle);giant.units.guardian.profile.size='Huge';
  assert(rules(s).preview(giant,{action:id,...guardian,pull:5}).reason);
  for(const pull of [-5,1,15,5.5,'5',null])assert.throws(()=>act(s,id,{...guardian,pull}));
  assert.equal(rules(close,near).preview(close.battle,{action:'strike',...guardian}).reason,'');
  assert.throws(()=>act(close,'strike',{...guardian,pull:5},near));
});

test('Thorn Whip confirmation is bound to the chosen target, distance, actor and revision',()=>{
  const d=spell('druid','cantrips','thorn-whip'),s=party(d),ctx=context(s);
  const long={action:'thorn-whip',target:'guardian',pull:10};
  assert.match(rules(s).preview(s.battle,long).text,/Pull 10 ft/);
  const after=cold(BoardSample.confirm(doc,s,long));
  assert.deepEqual(after.foe,{q:2,r:3,hp:34});
  assert.throws(()=>BoardSample.confirm(doc,after,long));
  const intent={kind:'aim',aim:{action:'thorn-whip',target:'guardian',pull:10}};
  const selected=cold(tactic(s,intent));
  assert.equal(selected.battle.aim.pull,10);
  const forged=structuredClone(selected);forged.battle.aim.pull=5;
  assert.throws(()=>BoardSample.verify(structuredClone(doc),forged));
  assert.throws(()=>tactic(selected,{kind:'confirm'},doc,'ally'));
  assert.throws(()=>BoardSample.roll(doc,selected,{kind:'tactic',actorId:'hero',intent:{kind:'confirm'},revision:s.revision}));
  const back=cold(tactic(selected,{kind:'cancel'}));
  assert.deepEqual(back.battle.rolls,s.battle.rolls);
  assert.deepEqual(back.foe,s.foe);
  assert.deepEqual(cold(tactic(selected,{kind:'confirm'})).foe,after.foe);
});
