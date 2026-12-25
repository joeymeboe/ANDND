'use strict';
// Public synthetic starts. Load a second browser-like realm, with no desktop
// reader or storage, for cross checking the actual submitted choices.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {Characters:C,Area:A,AreaPlay:P,DMRules:R}=require('../campaign/game-runtime.cjs');
const {draft,expected}=require('../evidence/production/death-house/party43.json');
const rules=require('../campaign/production-rules.cjs').createRules(C);
const sources=['spell-data','dm-rules','player-content','characters','creator-origins','creator-classes','creator-gear','creator-rules'];
const src=sources.map(k=>fs.readFileSync(path.join(__dirname,'../game/'+k+'.js'),'utf8')).join('\n;');
const phone=vm.runInNewContext(src+'\n;Characters');
const K=C.creator2,client=phone.creator2;
const copy=x=>JSON.parse(JSON.stringify(x));
const change=(d,picks)=>K.adjust({...d,picks:{...d.picks,...picks}});
const area=(creator=2,classes=Object.keys(K.classes))=>A.read(A.pack({
  format:1,campaign:'harbor',area:'dock',revision:1,rules:'5e-2014',title:'Harbor',
  startLevel:1,entry:'jetty',places:[{id:'jetty',name:'Jetty',text:'Two sails.'}],
  clock:null,people:[],items:[],routes:[],facts:[{id:'clue',text:'A gull.',knows:[]}],
  heroes:{creator,classes,packs:[]},
  events:[{on:'check',skill:'Stealth',id:'hide',at:'jetty',dc:13,label:'Hide',fact:'clue'}]}));
const a=area();
const state=partyBuild=>P.create(a,{play:'c'.repeat(32),seed:7,partyBuild,rng:2});
const stats={ // hit die, HP, armor, initiative, trained skills, cantrips, level 1 slots
  barbarian:[12,14,14,2,4,0,0],bard:[8,10,13,2,5,2,2],cleric:[8,10,17,1,4,3,2],
  druid:[8,10,15,2,4,2,2],fighter:[10,12,19,2,4,0,0],monk:[8,10,15,3,4,0,0],
  paladin:[10,12,18,0,4,0,0],ranger:[10,12,14,3,5,0,0],rogue:[8,10,14,3,6,0,0],
  sorcerer:[6,9,15,2,4,4,2],warlock:[8,10,13,2,4,2,1],wizard:[6,8,12,2,4,3,2]
};
test('the named example rebuilds either role, accepts a change and rejects a forged grant',()=>{
  const actors=K.members(draft);
  for(const [id,a] of Object.entries(actors)){
    const p=C.profile(a),values={...p,scores:a.scores,slots:a.slots,load:p.loadHundredths/100};
    for(const [key,value] of Object.entries(expected[id]))assert.deepEqual(values[key],value,id+' '+key);
    const who=d=>id==='hero'?d:d.ally;
    const other=copy(draft);who(other).picks['origin-language']=['Giant'];
    assert.ok(C.profile(K.members(other)[id]).languages.includes('Giant'));
    for(const edit of [
      x=>x.hp=100,x=>x.creator=1,x=>x.picks['class-skills'].fill('Stealth'),x=>x.picks['origin-language']=['Common'],
      x=>delete x.picks['gear-mode'],x=>x.picks['gear-ready']=['unowned'],x=>x.picks.extra=['stale'],
      x=>x.picks['note-flaws']=['<bad>'],x=>delete x.picks['class-skills'][0],x=>x.picks['note-bonds']=['x'.repeat(81)]
    ]){
      const bad=copy(draft);edit(who(bad));assert.throws(()=>K.members(bad));
    }
    for(const edit of [x=>x.hp++,x=>x.scores.dex++,x=>x.inventory[0].owner='other',x=>x.slots[2]=1,
      x=>x.skills.push('Nature'),x=>x.level++,x=>x.resources.unknown=1,x=>x.legacy=true]){
      const bad=copy(a);edit(bad);assert.throws(()=>C.profile(bad));
    }
  }
  assert.throws(()=>K.members({...draft,ally:{...draft.ally,name:draft.name.toLowerCase()}}));
  assert.throws(()=>K.members({...draft,creator:1}));
  assert.equal(P.canBuild(area(1,['fighter','rogue']),draft),false);
  assert.equal(P.canBuild(area(2,['fighter']),draft),false);
  assert.throws(()=>state(undefined));
  assert.equal(P.canBuild(a,C.creator.party(C.creator.defaults('fighter'),C.creator.defaults('rogue'))),false);
});
test('independent phone and desktop agree for all ordered pairs including two of one class',()=>{
  assert.deepEqual(Object.keys(K.classes),Object.keys(stats));
  assert.equal(Object.keys(K.origins).length,9);assert.equal(Object.keys(K.backgrounds).length,13);
  for(const cls of Object.keys(stats)){
    const d=client.defaults(cls);
    const actor=K.actor(JSON.parse(A.canonical(copy(d)))),p=C.profile(actor);
    assert.deepEqual([p.hitDie,p.maxHp,p.ac,p.initiative,p.trained.length,actor.cantrips.length,p.maxSlots[0]],stats[cls],cls);
    assert.deepEqual(copy(client.actor(d)),actor);
    assert.deepEqual(copy(phone.profile(client.actor(d))),p);
    assert.deepEqual(JSON.parse(A.canonical({actor,p})),{actor,p});
    assert.ok(actor.inventory.every(x=>x.owner==='hero'));
    assert.deepEqual(R.fromCharacter(C,actor).tools,p.tools);
    for(const ally of Object.keys(stats)){
      const pair=client.party(d,{...client.defaults(ally),name:'Alex'});
      const raw=JSON.parse(A.canonical(copy(pair))),s=state(raw);
      assert.deepEqual(P.character(a,'hero',s),actor);
      const companion=P.character(a,'ally',s);
      assert.deepEqual(companion,copy(client.actor(pair.ally,'ally')));
      assert.ok(companion.inventory.every(x=>x.owner==='ally'));
      assert.equal(companion.name,'Alex');
    }
  }
});
test('every race and background resolver composes with every class and its legal fields',()=>{
  for(const cls of Object.keys(stats)){
    const base=K.defaults(cls);
    for(const origin of Object.keys(K.origins))for(const background of Object.keys(K.backgrounds)){
      const d=K.adjust({...base,origin,background}),r=K.review(d);
      const label=[cls,origin,background].join('/');
      assert.deepEqual(K.adjust(d),d,label);
      assert.deepEqual(K.abilityPlan(d.ability,d).scores,r.actor.scores);
      assert.equal(r.profile.maxHp,stats[cls][0]+r.profile.mods.con+r.origin.hpPerLevel+(r.training.hpPerLevel||0));
      assert.equal(r.profile.speed*5,r.gear.speed);
      const fields=K.options(d).fields;
      assert.deepEqual(fields.map(f=>f.id).sort(),Object.keys(d.picks).sort());
      for(const f of fields){
        assert.equal(d.picks[f.id].length,f.count,label+' '+f.id);
        if(f.options)assert.ok(d.picks[f.id].every(x=>Object.hasOwn(f.options,x)),label+' '+f.id);
      }
      if(r.gear.overCapacity)assert.throws(()=>K.actor(d));else assert.deepEqual(K.actor(d),r.actor);
    }
  }
});
test('all four score methods, fixed HP and rolled evidence survive reopening',()=>{
  const d=K.defaults('sorcerer');
  for(const ability of [d.ability,{...d.ability,method:'point'},{...d.ability,method:'manual'},K.rollAbilities(()=>5)]){
    const hero=K.adjust({...d,origin:'Dwarf',ability});
    assert.deepEqual(K.fromDraft(hero),hero);
    const a=K.actor(hero),p=C.profile(a);
    assert.equal(p.maxHp,6+p.mods.con+2);
    assert.equal(a.scores.con,ability.base.con+2);
    const wild=change(hero,{'class-subclass':['wild-magic']});
    assert.equal(C.profile(K.actor(wild)).maxHp,p.maxHp-1);
    if(ability.method==='roll'){
      const other=copy(hero);other.ability.rolls[0][0]=6;assert.throws(()=>K.actor(other));
    }
  }
});
test('Stealth follows worn armor in the decision, reader and replay for either actor',()=>{
  const fighter=K.defaults('fighter'),light=change(fighter,{'gear-wear':['none']});
  const expert=change(K.defaults('rogue'),{'class-expertise':['Stealth','thieves']});
  const paladin=K.defaults('paladin');
  for(const [d,penalty] of [[fighter,true],[light,false],[expert,false],[paladin,true]]){
    for(const id of ['hero','ally']){
      const other=K.defaults('bard');
      let s=state(id==='hero'?K.party(d,other):K.party(other,d));
      const issue=x=>s=P.step(a,s,P.request(a,s,x));
      if(id==='ally')issue({verb:'switch'});
      const actor=P.character(a,id,s);
      issue({verb:'check',id:'hide'});issue({verb:'confirm'});
      const roll=s.rolls.at(-1);
      assert.equal('second'in roll,penalty);
      assert.equal(rules.reader(actor,a.events[0],roll).modifier,roll.add);
      assert.deepEqual(P.reconstruct(a,copy(s)),s);
      if(d===expert){
        assert.equal(roll.add,7);
        assert.equal(rules.compare(actor,{kind:'ability',ability:'dex',tool:'thieves',dc:12},[11]).modifier,7);
      }
    }
  }
});
test('Two casters have separate resources, correct rest cycles and no extra slot grants',()=>{
  for(const cls of ['wizard','warlock','cleric','bard']){
    const d=K.defaults(cls),{hero,ally}=K.members(K.party(d,{...d,name:'Other'}));
    hero.slots[0]--;const after=C.shortRest(hero);
    assert.equal(after.slots[0],ally.slots[0]-(cls==='warlock'?0:1));
    if(cls==='wizard'){
      const restored=C.shortRest(hero,{recover:[1,0,0]});
      assert.equal(restored.recovery,0);assert.deepEqual(restored.slots,ally.slots);
    }
    assert.deepEqual(C.longRest(after).slots,ally.slots);
    assert.deepEqual(ally.slots,C.profile(ally).maxSlots);
  }
});
test('Knowledge training contributes twice without granting Rogue tool expertise',()=>{
  const d=change(K.defaults('cleric'),{'class-subclass':['knowledge']});
  const actor=K.actor(d),p=C.profile(actor);
  assert.equal(p.expertise.length,2);
  for(const skill of p.expertise){
    const ability=C.skillAbilities[skill];
    assert.equal(rules.compare(actor,{kind:'skill',ability,skill,dc:12},[10]).modifier,p.mods[ability]+4);
  }
  assert.throws(()=>rules.compare(actor,{kind:'ability',tool:'thieves',ability:'dex',dc:12},[10]));
});
