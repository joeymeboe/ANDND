// Shared rules only. No campaign data, real journal, device, or provider.
'use strict';
const BoardSample=require('./class-board54.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Characters:C,Square:S,createTactics,DMTactics:DM,Area,combatCost}=require('../campaign/game-runtime.cjs');
const K=C.creator2,G=C.growth;
const doc={...require('../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const cold=x=>JSON.parse(Area.canonical(x));
const act=(action,target)=>({kind:'act',aim:{action,...target&&{target}}});
const strike=act('strike','guardian'),end=act('end'),decide=accept=>({kind:'react',accept});
const rolls=(b,kind)=>b.rolls.filter(d=>d.kind===kind);
function draft(cls,options={},origin){
  const d=K.defaults(cls);
  if(origin)d.origin=origin;
  for(const [k,v] of Object.entries(options))d.picks[k]=[v];
  return K.adjust(d);
}
function entry(cls,{ally='fighter',seed=1356,options={},origin,allyOrigin,allyOptions}={}){
  return BoardSample.actors(doc,seed,cls,K.party(draft(cls,options,origin),{...draft(ally,allyOptions,allyOrigin),name:'Echo'}));
}
function grow(actor,to,advanced={}){
  for(let level=2;level<=to;level++)actor=G.apply(actor,{level,picks:G.options(actor,level,advanced).picks});
  return actor;
}
function setup(cls,level=1,options={}){
  const s=entry(cls,options);
  if(options.solo)s.members=['hero'];
  s.actors.hero=grow(s.actors.hero,level,options.advanced);
  s.actors.ally=grow(s.actors.ally,options.allyLevel||1);
  if(options.edit)options.edit(s);
  const map=S.map(options.armor?{...doc,encounter:{...doc.encounter,template:'animated-armor'}}:doc).adapter(s);
  const T=createTactics(options.surprise?{...map,get:(...args)=>({...map.get(...args),surprised:['guardian']})}:map);
  const b=T.create(s,s.floor,options.foes);
  assert.equal(T.owner(b),'hero');
  // Match the existing Square handoff for advanced profiles without making
  // those profiles claimable from a client or editing a saved adventure.
  function verify(board){
    if(board.result)return;
    const actors=structuredClone(s.actors);
    for(const id of s.members){
      const u=board.units[id],a=actors[id];
      for(const k of ['hp','dead','potions','wind','surge','slots','resources'])a[k]=structuredClone(u[k]);
      K.syncAmmo(a,u);
      C.validate(a);
    }
    T.validate(cold(board),{...s,actors});
  }
  function step(board,intent){
    const id=T.owner(board),saved=cold(board),next=T.step(board,id,intent);
    assert.deepEqual(board,saved);
    const tape=next.rolls.slice(board.rolls.length);
    assert.deepEqual(T.step(saved,id,cold(intent),tape),next);
    verify(next);
    return next;
  }
  verify(b);
  return {b,T,s,step};
}
function square(s,intent){
  const next=BoardSample.roll(doc,s,{kind:'tactic',actorId:BoardSample.owner(s),intent,revision:s.revision});
  assert.deepEqual(BoardSample.verify(cold(doc),cold(next)),next);
  return next;
}
test('Rage costs one charge and a bonus action, boosts a Strength hit, and respects consent and restore',()=>{
  const s=BoardSample.engage(doc,entry('barbarian'));
  const planned=square(s,{kind:'aim',aim:{action:'rage'}});
  const cancelled=square(planned,{kind:'cancel'});
  assert.equal(cancelled.actors.hero.resources.rage,2);
  assert.equal(cancelled.battle.units.hero.bonus,true);
  const r=square(planned,{kind:'confirm'});
  assert.equal(r.actors.hero.resources.rage,1);
  assert.equal(r.battle.units.hero.bonus,false);
  assert.throws(()=>square(r,act('rage')));
  const normal=square(s,strike),enhanced=square(r,strike);
  assert.deepEqual(rolls(enhanced.battle,'damage').map(x=>x.value),rolls(normal.battle,'damage').map(x=>x.value));
  assert.equal(normal.battle.units.guardian.hp-enhanced.battle.units.guardian.hp,2);
  const retired=square(enhanced,act('withdraw'));
  assert.equal(retired.actors.hero.resources.rage,1);
  assert.equal(C.shortRest(retired.actors.hero).resources.rage,1);
  assert.equal(C.longRest(retired.actors.hero).resources.rage,2);
  const corrupt=cold(r);corrupt.battle.units.hero.resources.rage=2;
  assert.throws(()=>BoardSample.verify(doc,corrupt));
  assert.equal(square(r,end).battle.units.hero.rageUntil,undefined);
});
test('a miss sustains Rage, incoming damage halves, knockdown saves have advantage and Reckless expires',()=>{
  const {b,step,T}=setup('barbarian',3,{solo:true});
  const r=step(b,act('rage')),miss=step(r,strike);
  assert.match(T.preview(r,strike.aim).text,/Rage \+2 damage/);
  assert.equal(miss.units.guardian.hp,b.units.guardian.hp);
  const turn=step(miss,end);
  assert.equal(turn.units.hero.rageUntil,11);
  const hit=step(turn,{kind:'auto'});
  const raw=rolls(hit,'bite').reduce((n,d)=>n+d.value,3);
  assert.equal(b.units.hero.hp-hit.units.hero.hp,Math.floor(raw/2));
  assert.equal(rolls(hit,'knockdown').length,2);
  const ended=step(hit,act('end-rage'));
  assert.equal(ended.units.hero.rageUntil,undefined);
  assert.equal(ended.units.hero.bonus,false);
  const reckless=act('reckless-attack','guardian');
  assert.match(T.preview(b,reckless.aim).text,/Advantage/);
  const reck=step(b,reckless);
  assert.equal(rolls(reck,'attack').length,2);
  assert.throws(()=>step(reck,strike));
  const incoming=step(step(reck,end),{kind:'auto'});
  assert.equal(rolls(incoming,'attack').length,4);
  assert.equal(incoming.units.hero.reckless,undefined);
});
test('Monk spends a bonus once after Attack; Flurry requires immediate use and two unarmed rolls',()=>{
  const {b,step}=setup('monk',3);
  const martial=act('martial-arts','guardian');
  const flurry={kind:'act',aim:{action:'flurry-of-blows',targets:['guardian']}};
  assert.throws(()=>step(b,martial));assert.throws(()=>step(b,flurry));
  const attacked=step(b,strike);
  const bonus=step(attacked,martial);
  assert.equal(bonus.units.hero.resources.ki,3);
  assert.equal(rolls(bonus,'damage').at(-1).sides,4);
  assert.throws(()=>step(bonus,flurry));
  const rapid=step(attacked,flurry);
  assert.equal(rolls(rapid,'attack').length,3);
  assert.deepEqual(rolls(rapid,'damage').map(d=>d.sides),[6,4,4]);
  assert.equal(rapid.units.hero.resources.ki,2);
  assert.throws(()=>step(rapid,martial));
  assert.throws(()=>step(attacked,{kind:'act',aim:{...flurry.aim,targets:['guardian','ally']}}));
  const moved=step(attacked,{kind:'act',aim:{action:'move',cell:{q:3,r:2}}});
  assert.throws(()=>step(moved,flurry));
  assert.equal(step(moved,martial).units.hero.bonus,false);
  const topple=step(attacked,{kind:'act',aim:{...flurry.aim,action:'flurry-topple'}});
  assert(rolls(topple,'open-hand').length);
  const disrupt=step(attacked,{kind:'act',aim:{...flurry.aim,action:'flurry-disrupt'}});
  assert.equal(disrupt.units.guardian.disruptedBy,'hero');
});
test('ki and Cunning Action keep the normal action, and an empty pool refuses every ki technique',()=>{
  for(const cls of ['monk','rogue']){
    const {b,step}=setup(cls,2);
    for(const [id,field] of (cls==='monk'?[['step-of-the-wind','move'],['step-disengage','disengaged'],
      ['patient-defense','dodge']]:[['cunning-dash','move'],['cunning-disengage','disengaged']])){
      const next=step(b,act(id)),a=next.units.hero;
      assert(a.action&&!a.bonus);
      assert.equal(a[field],field==='move'?b.units.hero.move*2:true);
      if(cls==='monk')assert.equal(a.resources.ki,1);
      assert.throws(()=>step(next,act(id)));
    }
  }
  const none=setup('monk',2,{edit:s=>s.actors.hero.resources.ki=0});
  for(const id of ['step-of-the-wind','step-disengage','patient-defense'])assert.throws(()=>none.step(none.b,act(id)));
  const novice=setup('monk');
  assert.throws(()=>novice.step(novice.b,act('patient-defense')));
});
test('Bard grants one ally die; a cold saved recipient can spend or decline after the d20 with no reaction',()=>{
  const s=BoardSample.engage(doc,entry('bard'));
  assert.throws(()=>square(s,act('bardic-inspiration','hero')));
  const grant=square(s,act('bardic-inspiration','ally'));
  assert.equal(grant.actors.hero.resources['bardic-inspiration'],2);
  assert.deepEqual(grant.battle.units.ally.inspiration,{caster:'hero',left:100});
  const pending=square(square(grant,end),strike);
  assert.equal(pending.battle.pending.kind,'inspiration');
  assert.equal(rolls(pending.battle,'damage').length,0);
  assert(BoardSample.choices(doc,pending).some(c=>c.intent.kind==='react'&&c.intent.accept));
  const refused=square(pending,decide(false));
  assert(refused.battle.units.ally.inspiration);
  assert.equal(rolls(refused.battle,'inspiration').length,0);
  const used=square(cold(pending),decide(true));
  assert.equal(used.battle.units.ally.inspiration,undefined);
  assert(used.battle.units.ally.reaction);
  assert.equal(used.battle.units.ally.action,pending.battle.units.ally.action);
  assert.equal(rolls(used.battle,'attack').length,1);
  assert.equal(rolls(used.battle,'inspiration')[0].sides,6);
  assert.throws(()=>square(used,decide(true)));
  const roam=square(grant,act('withdraw'));
  assert.deepEqual(roam.inspirations,[{caster:'hero',target:'ally',left:99}]);
  const resumed=BoardSample.engage(doc,roam);
  assert.deepEqual(resumed.battle.units.ally.inspiration,{caster:'hero',left:99});
  assert.deepEqual(BoardSample.verify(cold(doc),cold(resumed)),resumed);
});
test('a waiting Bard’s die expires on the next round and a duplicate grant is refused',()=>{
  const edit=s=>{
    s.actors.ally.resources['bardic-inspiration']--;
    s.inspirations=[{caster:'ally',target:'hero',left:1,seconds:4}];
  };
  const {b,step}=setup('fighter',1,{solo:true,ally:'bard',edit});
  assert.equal(b.units.hero.inspiration.seconds,4);
  const next=step(step(b,end),{kind:'auto'});
  assert.equal(next.units.hero.inspiration,undefined);
  assert.throws(()=>setup('fighter',1,{ally:'bard',edit:s=>{edit(s);s.inspirations[0].left=101}}));
  const already=setup('bard',1,{edit:s=>{
    s.actors.hero.resources['bardic-inspiration']--;
    s.inspirations=[{caster:'hero',target:'ally',left:99}];
  }});
  assert.throws(()=>already.step(already.b,act('bardic-inspiration','ally')));
});
test('Inspiration then Smite resolves across interruptions without rerolling or double-charging',()=>{
  const {b,step}=setup('bard',1,{ally:'paladin',allyLevel:2,seed:1372});
  const granted=step(b,act('bardic-inspiration','ally'));
  const rolled=step(step(granted,end),strike);
  assert.equal(rolled.pending.kind,'inspiration');
  for(const spend of [true,false]){
    const hit=step(rolled,decide(spend));
    assert.equal(hit.pending.kind,'divine-smite');
    assert.equal(rolls(hit,'damage').length,0);
    const final=step(hit,decide(true));
    assert.equal(final.units.ally.slots[0],1);
    assert.equal(!!final.units.ally.inspiration,!spend);
    assert.equal(rolls(final,'attack').length,1);
    assert.equal(rolls(final,'inspiration').length,Number(spend));
    assert.equal(rolls(final,'divine-smite').length,2);
  }
});
test('Lay on Hands spends the exact pool amount on self or ally and revives a dying target',()=>{
  const {b,step}=setup('paladin',3,{edit:s=>{s.actors.ally.hp=1;s.actors.hero.hp-=9}});
  const self=step(b,act('lay-on-hands-9','hero'));
  assert.equal(self.units.hero.hp,b.units.hero.maxHp);
  assert.equal(self.units.hero.resources['lay-on-hands'],6);
  assert.equal(self.units.hero.action,false);assert.equal(self.units.hero.bonus,true);
  assert.throws(()=>step(b,act('lay-on-hands-10','hero')));
  assert.throws(()=>step(b,act('lay-on-hands-16','ally')));
  assert.throws(()=>step(b,act('lay-on-hands','guardian')));
  const down=cold(b);down.units.ally.hp=0;down.units.ally.failures=2;
  const rescue=step(down,act('lay-on-hands','ally'));
  assert.equal(rescue.units.ally.hp,1);assert.equal(rescue.units.ally.failures,0);
  assert.equal(rescue.units.hero.resources['lay-on-hands'],14);
  assert.throws(()=>step(rescue,act('lay-on-hands','ally')));
});
test('Smite follows a hit only; replay preserves the hit and charged slot before doubled critical dice',()=>{
  for(const [seed,count] of [[1356,2],[1521,4],[1334,0]]){
    const {b,step}=setup('paladin',2,{seed});
    const hit=step(b,strike);
    if(!count){assert.equal(hit.pending,null);continue}
    assert.equal(hit.pending.kind,'divine-smite');
    const no=step(hit,decide(false)),yes=step(hit,decide(true));
    assert.equal(no.units.hero.slots[0],2);assert.equal(yes.units.hero.slots[0],1);
    assert.equal(rolls(yes,'divine-smite').length,count);
    assert.equal(rolls(yes,'attack').length,1);
    assert.equal(yes.units.hero.reaction,true);
    assert.throws(()=>step(yes,decide(true)));
    const wrong=cold(hit);wrong.pending.hit.total++;
    assert.throws(()=>step(wrong,decide(true)));
  }
  const {b,step}=setup('paladin',2,{options:{'gear-ready':'unarmed'}});
  assert.equal(step(b,strike).pending,null);
});
test('A Halfling’s post-Lucky d20 is the one restored for the Smite decision',()=>{
  const {b,step}=setup('paladin',2,{origin:'Halfling',seed:1334});
  const hit=step(b,strike);
  assert.equal(rolls(hit,'attack')[0].value,1);
  assert.equal(hit.pending.kind,'divine-smite');
  assert.equal(hit.pending.hit.nat,rolls(hit,'lucky')[0].value);
  const resolved=step(hit,decide(true));
  assert.equal(rolls(resolved,'lucky').length,1);
  assert.equal(rolls(resolved,'divine-smite').length,2);
});
test('Life distributes to half health, War has optional Guided Strike and a separately paid bonus attack',()=>{
  const life=setup('cleric',2,{edit:s=>{s.actors.hero.hp=1;s.actors.ally.hp=1}});
  const healed=life.step(life.b,act('preserve-life','ally'));
  assert.equal(healed.units.ally.hp,Math.floor(healed.units.ally.maxHp/2));
  assert.equal(healed.units.hero.hp+healed.units.ally.hp,12);
  assert.equal(healed.units.hero.resources['channel-divinity'],0);
  const {b,step}=setup('cleric',2,{options:{'class-subclass':'war'}});
  const war=act('war-priest','guardian');
  assert.throws(()=>step(b,war));
  const hit=step(b,strike);assert.equal(hit.pending.kind,'guided-strike');
  const guided=step(hit,decide(true));
  assert.equal(guided.units.hero.resources['channel-divinity'],0);
  assert.equal(step(hit,decide(false)).units.hero.resources['channel-divinity'],1);
  const extra=step(guided,war);
  assert.equal(extra.units.hero.resources['war-priest'],b.units.hero.resources['war-priest']-1);
  assert.equal(rolls(extra,'attack').length,2);
  assert.throws(()=>step(extra,war));
});
test('Flexible Casting reconciles both slot levels and point caps on a bonus action',()=>{
  for(const level of [1,2]){
    const make=act('create-slot-'+level),convert=act('convert-slot-'+level);
    const {b,step}=setup('sorcerer',3,{edit:s=>s.actors.hero.slots[level-1]--});
    const result=step(b,make),hero=result.units.hero;
    assert.equal(hero.slots[level-1],hero.profile.maxSlots[level-1]);
    assert.equal(hero.resources['sorcery-points'],3-level-1);
    assert(hero.action&&!hero.bonus);
    assert.throws(()=>step(result,convert));
    assert.throws(()=>step(b,convert));
    const spent=setup('sorcerer',3,{edit:s=>s.actors.hero.resources['sorcery-points']=0});
    const traded=spent.step(spent.b,convert).units.hero;
    assert.equal(traded.slots[level-1],spent.b.units.hero.slots[level-1]-1);
    assert.equal(traded.resources['sorcery-points'],level);
    assert.throws(()=>spent.step(spent.b,make));
  }
  assert.equal(combatCost('flurry-of-blows'),'Bonus action · 1 ki');
  assert.equal(combatCost('lay-on-hands-15'),'Action · 15 healing points');
  assert.equal(combatCost('lay-on-hands-99'),null);
  assert.equal(combatCost('unknown'),null);
});
test('level 3 Hunter damage needs an injured target and the selected prey feature',()=>{
  const advanced={'growth-subclass':['hunter']};
  const full=setup('ranger',3,{advanced}),injured=setup('ranger',3,{advanced,foes:{guardian:30}});
  assert.equal(rolls(full.step(full.b,strike),'colossus-slayer').length,0);
  assert.match(injured.T.preview(injured.b,strike.aim).text,/Colossus Slayer/);
  const hit=injured.step(injured.b,strike);
  assert.equal(rolls(hit,'colossus-slayer').length,1);
  assert.equal(hit.units.hero.colossusUsed,true);
  assert.equal(injured.step(hit,end).units.hero.colossusUsed,undefined);
  const other=setup('ranger',3,{advanced:{...advanced,'growth-prey':['horde-breaker']},foes:{guardian:30}});
  assert.equal(rolls(other.step(other.b,strike),'colossus-slayer').length,0);
});
test('Assassinate grants first-turn advantage, only a surprised target makes an ordinary hit critical',()=>{
  const advanced={'growth-subclass':['assassin']};
  for(const surprise of [false,true]){
    const {b,step}=setup('rogue',3,{advanced,surprise});
    const hit=step(b,strike);
    assert.equal(rolls(hit,'attack').length,2);
    assert.equal(rolls(hit,'damage').length,surprise?2:1);
    assert.equal(rolls(hit,'sneak').length,surprise?4:2);
  }
});
test('Vow spends the active Paladin’s Channel Divinity and grants advantage against the named foe',()=>{
  const {b,step}=setup('paladin',3,{advanced:{'growth-subclass':['oath-of-vengeance']}});
  const vow=act('vow-of-enmity','guardian');
  assert.throws(()=>step(b,act('vow-of-enmity','ally')));
  const sworn=step(b,vow);
  assert.deepEqual(sworn.units.hero.vow,{target:'guardian',until:11});
  assert.equal(sworn.units.hero.resources['channel-divinity'],0);
  assert(!sworn.units.hero.bonus&&sworn.units.hero.action);
  assert.throws(()=>step(sworn,vow));
  const hit=step(sworn,strike);
  assert.equal(rolls(hit,'attack').length,2);
  assert.equal(hit.pending.kind,'divine-smite');
  assert.equal(step(hit,decide(false)).units.hero.slots[0],3);
});
test('battle maneuvers charge on the declared event, grant one die and reject an unlearned maneuver',()=>{
  const learned=ids=>({'growth-subclass':['battle-master'],'growth-maneuvers':ids});
  const hits=learned(['trip-attack','distracting-strike','goading-attack']);
  const {b,step}=setup('fighter',3,{advanced:hits});
  const miss=setup('fighter',3,{advanced:hits,seed:1334});
  for(const id of hits['growth-maneuvers']){
    const hit=step(b,act(id,'guardian'));
    assert.equal(hit.units.hero.resources['combat-superiority'],3);
    assert.equal(rolls(hit,id).length,1);
    assert.equal(rolls(hit,id)[0].sides,8);
    assert.equal(miss.step(miss.b,act(id,'guardian')).units.hero.resources['combat-superiority'],4);
    if(id==='distracting-strike'){
      assert.equal(hit.units.guardian.distracted.caster,'hero');
      const other=step(step(hit,end),strike);
      assert.equal(rolls(other,'attack').length,3);
      assert.equal(other.units.guardian.distracted,undefined);
    }else assert.equal(rolls(hit,id+'-save').length,1);
  }
  const prepaid=learned(['lunging-attack','precision-attack','trip-attack']);
  const other=setup('fighter',3,{advanced:prepaid,seed:1334});
  for(const id of ['lunging-attack','precision-attack']){
    assert.throws(()=>step(b,act(id,'guardian')));
    const tried=other.step(other.b,act(id,'guardian'));
    assert.equal(tried.units.hero.resources['combat-superiority'],3);
    assert.equal(rolls(tried,'damage').length,0);
    assert.equal(rolls(tried,id).length,id==='precision-attack'?1:0);
  }
});
test('Four Elements techniques require the selected discipline and charge the reviewed ki count',()=>{
  for(const id of ['fist-of-unbroken-air','water-whip']){
    const advanced={'growth-subclass':['way-of-the-four-elements'],'growth-discipline':[id]};
    const {b,step}=setup('monk',3,{advanced});
    for(const n of [2,3]){
      const action=id+(n===3?'-3':'');
      const hit=step(b,act(action,'guardian'));
      assert.equal(rolls(hit,id).length,n+1);
      assert.equal(rolls(hit,action+'-save').length,1);
      assert.equal(hit.units.hero.resources.ki,3-n);
      assert.equal(hit.units.hero.action,false);
      assert.equal(hit.units.hero.bonus,true);
    }
    assert.throws(()=>step(b,act(id==='water-whip'?'fist-of-unbroken-air':'water-whip','guardian')));
    assert.throws(()=>step(b,act(id+'-4','guardian')));
  }
});
test('Light cleric affects hostile targets only and spends Channel Divinity once',()=>{
  const options={'class-subclass':'light'};
  const {b,step,T}=setup('cleric',2,{options});
  const light=act('radiance-of-the-dawn');
  const seen={...b,units:{hero:b.units.hero,ally:b.units.ally}};
  assert.match(T.actions(seen).find(a=>a.id===light.aim.action).reason,/No opponent/);
  const used=step(b,light);
  assert.equal(rolls(used,'radiance-of-the-dawn').length,2);
  assert.equal(rolls(used,'radiance-of-the-dawn-save').length,1);
  assert(used.units.guardian.hp<b.units.guardian.hp);
  assert.equal(used.units.ally.hp,b.units.ally.hp);
  assert.equal(used.units.hero.resources['channel-divinity'],0);
  const depleted=setup('cleric',2,{options,edit:s=>s.actors.hero.resources['channel-divinity']=0});
  assert.throws(()=>depleted.step(depleted.b,light));
});
test('Tides of Chaos cancels disadvantage on an attack and cannot be borrowed by another subclass',()=>{
  const {b,step,T}=setup('sorcerer',1,{options:{'class-subclass':'wild-magic'}});
  const special=act('tides-of-chaos','guardian');
  assert.match(T.preview(b,strike.aim).text,/Disadvantage/);
  assert.doesNotMatch(T.preview(b,special.aim).text,/advantage/i);
  const used=step(b,special);
  assert.equal(rolls(used,'attack').length,1);
  assert.equal(rolls(step(b,strike),'attack').length,2);
  assert.equal(used.units.hero.resources['tides-of-chaos'],0);
  const other=setup('sorcerer');
  assert.throws(()=>other.step(other.b,special));
});
const wild={'class-subclass':'wild-magic'},tides='tides-of-chaos';
test('Opt-in applies to initiative once, including Lucky on die two, and rejects duplicate, missing or unfunded owners',()=>{
  const options={solo:true,options:wild,origin:'Halfling',seed:1309};
  const {T,b,s}=setup('sorcerer',1,{...options,edit:s=>s.tidesReady=['hero']});
  assert.deepEqual(b.rolls.map(r=>r.value),[15,1,3,3]);
  assert.equal(b.units.hero.initiative,15+b.units.hero.profile.initiative);
  assert.equal(b.units.hero.resources[tides],0);
  assert.equal(s.actors.hero.resources[tides],1);
  assert.deepEqual(T.create(cold(s),s.floor,null,cold(b.rolls)),b);
  assert.throws(()=>T.step(b,'hero',act('tides-save')));
  const normal=setup('sorcerer',1,options);
  assert.equal(rolls(normal.b,'initiative').filter(r=>r.actorId==='hero').length,1);
  for(const tidesReady of [['ally'],['hero','hero'],['other'],true])
    assert.throws(()=>T.create({...s,tidesReady},s.floor));
  const depleted=cold(s);depleted.actors.hero.resources[tides]=0;
  assert.throws(()=>T.create(depleted,s.floor));
  assert.throws(()=>setup('sorcerer',1,{edit:v=>v.tidesReady=['hero']}));
  const fake=cold(b);delete fake.units.hero.tidesStart;
  assert.throws(()=>T.validate(fake,depleted));
});
test('Tides can be armed for a spell attack, cancelled, or deliberately spent on a primary attack',()=>{
  const {b,T,step}=setup('sorcerer',1,{options:wild,ally:'sorcerer',allyOptions:wild});
  const arm=act('tides-attack'),shot=act('fire-bolt','guardian');
  const prepared=step(b,arm);
  assert.equal(prepared.units.hero.action,true);assert.equal(prepared.units.hero.bonus,true);
  assert.equal(prepared.units.hero.resources[tides],1);
  assert.equal(prepared.rolls.length,b.rolls.length);
  assert.throws(()=>step(prepared,arm));assert.throws(()=>step(prepared,act('tides-save')));
  assert.throws(()=>step(b,act('tides-attack','ally')));
  const cancel=step(prepared,act('tides-hold'));
  assert.equal(cancel.units.hero.resources[tides],1);assert(!cancel.units.hero.tidesPlan);
  assert.throws(()=>step(cancel,act('tides-hold')));
  assert.equal(rolls(step(cancel,shot),'fire-bolt').filter(r=>r.sides===20).length,2);
  const used=step(prepared,shot);
  assert.equal(rolls(used,'fire-bolt').filter(r=>r.sides===20).length,1);
  assert.equal(used.units.hero.resources[tides],0);assert(!used.units.hero.tidesPlan);
  assert.equal(used.units.ally.resources[tides],1);
  const special=step(step(b,act('tides-save')),act(tides,'guardian'));
  assert(!special.units.hero.tidesPlan);assert.equal(special.units.hero.resources[tides],0);
  assert.equal(combatCost(arm.aim.action),'No action · This fight');
  assert.match(T.preview(b,arm.aim).text,/1 use on roll/);
});
test('Check or save reservation survives an interrupted opponent turn and a declined Shield, and consumes exactly once',()=>{
  const {b,T,step}=setup('sorcerer',1,{options:wild,solo:true,seed:1361});
  const planned=step(b,act('tides-save'));
  const resolve=start=>{
    const ask=step(step(start,end),{kind:'auto'});
    assert.equal(ask.pending.kind,'shield');assert.equal(ask.units.hero.resources[tides],1);
    return step(ask,decide(false));
  };
  const used=resolve(planned),normal=resolve(b);
  assert.deepEqual(rolls(used,'knockdown').map(r=>r.value),[6,20]);
  assert.deepEqual(rolls(normal,'knockdown').map(r=>r.value),[6]);
  assert(normal.units.hero.prone);assert(!used.units.hero.prone);
  assert.equal(used.units.hero.resources[tides],0);assert(!used.units.hero.tidesPlan);
  assert.equal(normal.units.hero.resources[tides],1);
  assert.throws(()=>T.step(used,'hero',act('tides-save')));
});
test('Tides ignores redundant advantage, save spells without an attack and withdrawal with an unspent reserve',()=>{
  const {b,T,step}=setup('sorcerer',1,{options:wild,solo:true});
  const ready=step(b,act('tides-attack'));
  const guided=cold(ready);guided.units.guardian.guided=true;
  const redundant=act(tides,'guardian');
  assert.match(T.preview(guided,redundant.aim).reason,/Already have advantage/);
  assert.throws(()=>T.step(guided,'hero',redundant));
  const hit=T.step(guided,'hero',strike);
  assert.equal(hit.units.hero.tidesPlan,'attack');assert.equal(hit.units.hero.resources[tides],1);
  const acid=step(ready,act('acid-splash','guardian'));
  assert.equal(acid.units.hero.resources[tides],1);assert.equal(acid.units.hero.tidesPlan,'attack');
  const exit=step(ready,act('withdraw'));
  assert.equal(exit.result,'withdrawal');assert.equal(exit.units.hero.resources[tides],1);
  const wrong=setup('sorcerer');
  assert.throws(()=>wrong.step(wrong.b,act('tides-save')));
  const fake=cold(b);fake.units.hero.tidesPlan='other';
  assert.throws(()=>T.validate(fake,setup('sorcerer',1,{options:wild,solo:true}).s));
});
test('Sacred Weapon grants its holder the Charisma attack bonus and ends after ten rounds',()=>{
  const {b,step,T}=setup('paladin',3,{advanced:{'growth-subclass':['oath-of-devotion']}});
  const charged=step(b,act('sacred-weapon'));
  assert.equal(charged.units.hero.sacred.weapon,'longsword');
  assert.equal(charged.units.hero.resources['channel-divinity'],0);
  assert(!charged.units.hero.action&&charged.units.hero.bonus);
  const next=cold(charged);
  next.units.hero.action=true;
  assert.match(T.preview(next,strike.aim).text,/Sacred Weapon \+\d+ to hit/);
  const hit=step(next,strike);
  const p=next.units.hero.profile;
  assert.equal(hit.pending.hit.total,hit.pending.hit.nat+p.primary.bonus+Math.max(1,p.mods.cha));
  const almost=cold(charged);
  almost.round=10;
  const expired=step(step(step(almost,end),end),{kind:'auto'});
  assert.equal(expired.round,11);
  assert.equal(expired.units.hero.sacred,undefined);
  assert(T.preview(expired,{action:'sacred-weapon'}).reason);
});
test('Warding Flare pauses before a d20 and supports both answers, including an enemy opportunity attack',()=>{
  const options={'class-subclass':'light'};
  const {b,step}=setup('cleric',2,{solo:true,options});
  const prompt=step(step(b,end),{kind:'auto'});
  assert.equal(prompt.pending.kind,'warding-flare');
  assert.equal(rolls(prompt,'attack').length,0);
  for(const yes of [true,false]){
    const n=step(prompt,decide(yes));
    assert.equal(n.units.hero.resources['warding-flare'],3-Number(yes));
    assert.equal(rolls(n,'attack').length,yes?2:1);
    assert.equal(n.round,2);
  }
  const move={kind:'act',aim:{action:'move',cell:{q:1,r:1}}};
  const start=step(b,move);
  assert.equal(start.pending.kind,'warding-flare');
  assert.equal(start.units.hero.q,2);
  const done=step(start,decide(true));
  assert.equal(done.units.hero.q,1);
  assert(!done.units.hero.reaction&&!done.units.guardian.reaction);
  assert.equal(rolls(done,'attack').length,2);
  assert.throws(()=>step(start,{...decide(true),plain:true}));
  const spent=setup('cleric',1,{solo:true,options,edit:s=>s.actors.hero.resources['warding-flare']=0});
  assert(!spent.step(spent.step(spent.b,end),{kind:'auto'}).pending);
});
test('Wrath of the Storm follows damage, offers a damage type, then independently offers Destructive Wrath',()=>{
  const options={'class-subclass':'tempest'};
  const {b,step}=setup('cleric',2,{solo:true,seed:1358,options});
  const prompt=step(step(b,end),{kind:'auto'});
  assert.equal(prompt.pending.kind,'wrath-of-the-storm');
  assert.equal(prompt.units.hero.hp,b.units.hero.hp-12);
  const declined=step(prompt,decide(false));
  assert.equal(declined.units.guardian.hp,b.units.guardian.hp);
  assert.equal(declined.units.hero.resources['wrath-of-the-storm'],3);
  const paid=step(prompt,decide(true));
  assert.equal(paid.pending.kind,'wrath-type');
  assert.equal(paid.units.hero.resources['wrath-of-the-storm'],2);
  assert(!paid.units.hero.reaction);
  assert.throws(()=>step({...paid,pending:{...paid.pending,command:paid.sequence}},decide(true)));
  for(const lightning of [true,false]){
    const offer=step(paid,decide(lightning));
    assert.equal(offer.pending.kind,'destructive-wrath');
    assert.equal(offer.pending.type,lightning?'lightning':'thunder');
    const ordinary=step(offer,decide(false)),max=step(offer,decide(true));
    assert.equal(rolls(ordinary,'wrath-of-the-storm').length,2);
    assert.equal(ordinary.units.hero.resources['channel-divinity'],1);
    assert.equal(rolls(max,'wrath-of-the-storm').length,0);
    assert.equal(rolls(max,'wrath-of-the-storm-save').length,1);
    assert.equal(max.units.hero.resources['channel-divinity'],0);
    assert.equal(max.units.guardian.hp,b.units.guardian.hp-8);
    assert.equal(max.units.hero.hp,prompt.units.hero.hp);
    assert.equal(rolls(max,'attack').length,1);
    assert.equal(max.round,2);
  }
  const first=setup('cleric',1,{solo:true,seed:1361,options});
  const hit=first.step(first.step(first.b,end),{kind:'auto'});
  const used=first.step(first.step(hit,decide(true)),decide(false));
  assert.equal(used.pending,null);
  assert.equal(rolls(used,'wrath-of-the-storm').length,2);
  const down=setup('cleric',1,{solo:true,seed:1358,options});
  const out=down.step(down.step(down.b,end),{kind:'auto'});
  assert.equal(out.units.hero.hp,0);
  assert.equal(out.pending,null);
});
test('Fiend gains one temporary HP pool for finishing blows, including attacks, spells and returned damage',()=>{
  const foes={guardian:1},solo=true,seed=1357;
  const row={spell:'dark-ones-blessing',caster:'hero',target:'hero',hp:5};
  for(const action of [strike,act('eldritch-blast','guardian'),{kind:'act',aim:{action:'arms-of-hadar',slot:1}}]){
    const {b,step,T}=setup('warlock',2,{solo,seed,foes});
    const n=step(b,action);
    assert.equal(n.result,'victory');
    assert.deepEqual(n.units.hero.buffs,[row]);
    assert.deepEqual(T.buffs(n),[row]);
  }
  for(const hp of [3,5]){
    const armor={spell:'armor-of-agathys',caster:'hero',target:'hero',hp,slot:1,left:600};
    const {b,step}=setup('warlock',2,{solo,seed,foes,edit:s=>s.buffs=[armor]});
    assert.deepEqual(step(b,strike).units.hero.buffs,[hp<5?row:armor]);
  }
  const {b,step}=setup('warlock',2,{solo,seed:1358,foes});
  const protectedHero=step(b,{kind:'act',aim:{action:'armor-of-agathys',slot:1}});
  const reflected=step(step(protectedHero,end),{kind:'auto'});
  assert.equal(reflected.result,'victory');
  assert.deepEqual(reflected.units.hero.buffs,[row]);
  const other=setup('warlock',2,{solo,seed,foes,options:{'class-subclass':'archfey'}});
  assert.equal(other.step(other.b,strike).units.hero.buffs,undefined);
});
test('Fey Presence charm prevents attacks on the caster only, frighten imposes disadvantage and both expire',()=>{
  const options={'class-subclass':'archfey'};
  const {b,T,step}=setup('warlock',1,{solo:true,options});
  const charm=act('fey-charm','guardian'),frighten=act('fey-frighten','guardian');
  for(const use of [charm,frighten]){
    const affected=step(b,use);
    assert.equal(affected.units.guardian.fey.id,use.aim.action);
    assert.equal(affected.units.hero.resources['fey-presence'],0);
    assert.equal(affected.units.hero.action,false);
    const next=step(step(affected,end),{kind:'auto'});
    assert.equal(rolls(next,'attack').length,use===charm?0:2);
    assert.throws(()=>step(next,use));
    assert.equal(step(next,end).units.guardian.fey,undefined);
  }
  const move={kind:'act',aim:{action:'move',cell:{q:1,r:1}}};
  const protectedHero=step(b,charm);
  assert(T.preview(b,move.aim).risk&&!T.preview(protectedHero,move.aim).risk);
  const safe=step(protectedHero,move);
  assert.equal(rolls(safe,'attack').length,0);
  const group=setup('warlock',1,{options,seed:1360});
  const n=group.step(group.b,charm);
  const attacked=group.step(group.step(group.step(n,end),end),{kind:'auto'});
  assert.equal(attacked.units.hero.hp,n.units.hero.hp);
  assert(attacked.units.ally.hp<n.units.ally.hp);
  const saves=setup('warlock',1,{options});
  assert.equal(saves.step(saves.b,charm).units.guardian.fey,undefined);
  assert.throws(()=>step(b,act('fey-charm','hero')));
});
test('Half-Orc survival can lead to Wrath. A kill on a walk settles the last enemy immediately',()=>{
  const options={'class-subclass':'tempest'},seed=1358,solo=true;
  const {b,step}=setup('cleric',1,{options,seed,solo,origin:'Half-Orc',edit:s=>s.actors.hero.hp=6});
  const survive=step(step(b,end),{kind:'auto'});
  assert.equal(survive.pending.kind,'relentless-endurance');
  const retaliate=step(survive,decide(true));
  assert.equal(retaliate.pending.kind,'wrath-of-the-storm');
  const final=step(step(retaliate,decide(true)),decide(false));
  assert.equal(rolls(final,'attack').length,1);
  assert.equal(final.units.hero.hp,1);
  assert.equal(final.units.hero.resources['relentless-endurance'],0);
  const walk=setup('cleric',2,{options,seed,solo,foes:{guardian:1}});
  const answer=walk.step(walk.b,{kind:'act',aim:{action:'move',cell:{q:1,r:1}}});
  const win=walk.step(walk.step(walk.step(answer,decide(true)),decide(true)),decide(true));
  assert.equal(win.result,'victory');
  assert.equal(win.continuation,null);
});
test('Construct immunities block Warding Flare and Fey Presence. Tempest resumes a second slam only once',()=>{
  const armor=true,seed=1358,solo=true;
  const light=setup('cleric',2,{armor,seed,solo,options:{'class-subclass':'light'}});
  const normal=light.step(light.step(light.b,end),{kind:'auto'});
  assert.equal(normal.pending,null);
  assert.equal(rolls(normal,'attack').length,2);
  const fey=setup('warlock',1,{armor,seed,solo,options:{'class-subclass':'archfey'}});
  for(const id of ['fey-charm','fey-frighten']){
    const spell=act(id,'guardian');
    assert.match(fey.T.preview(fey.b,spell.aim).reason,/immune/);
    assert.throws(()=>fey.step(fey.b,spell));
  }
  const {b,step}=setup('cleric',2,{armor,seed,solo,options:{'class-subclass':'tempest'}});
  const first=step(step(b,end),{kind:'auto'});
  assert.equal(first.pending.kind,'wrath-of-the-storm');
  assert.equal(first.continuation.slams,1);
  const after=step(step(step(first,decide(true)),decide(true)),decide(true));
  assert.equal(after.pending,null);
  assert.equal(after.continuation,null);
  assert.equal(rolls(after,'attack').length,2);
  assert.equal(after.units.guardian.hp,b.units.guardian.hp-16);
});
const breath='breath-weapon',east={action:breath,cell:{q:3,r:1}},south={action:breath,cell:{q:2,r:2}};
const dragon=(lineage,extra={})=>({origin:'Dragonborn',options:{'origin-ancestry':lineage},...extra});
test('All ten 2014 lineages use their own damage type and save, one shared 2d6 roll and matching resistance',()=>{
  const line={Black:'acid',Blue:'lightning',Brass:'fire',Bronze:'lightning',Copper:'acid'};
  const cone={Gold:'fire',Green:'poison',Red:'fire',Silver:'cold',White:'cold'};
  for(const [lineage,type] of Object.entries({...line,...cone})){
    const {b,T,step}=setup('fighter',lineage==='Silver'?3:1,dragon(lineage));
    const u=b.units.hero;
    assert.deepEqual(u.profile.resistances,[type]);
    const p=T.preview(b,east);
    assert.equal(p.reason,'');
    assert.match(p.text,line[lineage]?/5 × 30 ft line/:/15 ft cone/);
    const dc=8+u.profile.proficiency+u.profile.mods.con;
    const save=['poison','cold'].includes(type)?'CON':'DEX';
    assert(p.text.includes('2d6 '+type+' · DC '+dc+' '+save+' for half'));
    const hit=step(b,{kind:'act',aim:east});
    const raw=rolls(hit,breath).reduce((n,d)=>n+d.value,0);
    assert.equal(rolls(hit,breath).length,2);
    assert.equal(rolls(hit,'breath-save').length,1);
    const pass=rolls(hit,'breath-save')[0].value+2>=dc;
    assert.equal(b.units.guardian.hp-hit.units.guardian.hp,pass?Math.floor(raw/2):raw);
    assert.equal(hit.units.hero.resources[breath],0);
    assert(!hit.units.hero.action&&hit.units.hero.bonus);
    assert.deepEqual(hit.units.hero.slots,u.slots);
    assert.equal(rolls(hit,'attack').length,0);
  }
});
test('The breath preview and decline are free. Only the owner spends the charge and rests restore it',()=>{
  const allies={allyOrigin:'Dragonborn',allyOptions:{'origin-ancestry':'White'}};
  const s=BoardSample.engage(doc,entry('fighter',dragon('Silver',allies)));
  const T=createTactics(S.map(doc).adapter(s));
  const preview=T.preview(s.battle,east);
  assert(!preview.reason&&preview.text.includes('Dire wolf'));
  assert.equal(combatCost(breath),'Action · 1 breath use');
  const aimed=square(s,{kind:'aim',aim:east});
  const cancelled=square(aimed,{kind:'cancel'});
  assert.equal(cancelled.actors.hero.resources[breath],1);
  assert.equal(rolls(cancelled.battle,breath).length,0);
  const hit=square(aimed,{kind:'confirm'});
  assert.equal(hit.actors.hero.resources[breath],0);
  assert.equal(hit.actors.ally.resources[breath],1);
  const surge=setup('fighter',2,dragon('Red'));
  const continued=surge.step(surge.step(surge.b,{kind:'act',aim:east}),act('surge'));
  assert.throws(()=>surge.step(continued,{kind:'act',aim:east}));
  const out=square(hit,act('withdraw'));
  assert.equal(out.actors.hero.resources[breath],0);
  assert.equal(C.shortRest(out.actors.hero).resources[breath],1);
  assert.equal(C.longRest(out.actors.hero).resources[breath],1);
  const human=setup('fighter');
  assert.throws(()=>human.step(human.b,{kind:'act',aim:east}));
  assert.throws(()=>square(s,{kind:'act',aim:{action:breath,cell:{q:3,r:2}}}));
  assert.throws(()=>square(s,{kind:'act',aim:{action:breath,cell:{q:1,r:1}}}));
});
test('The cone widens, lines go farther, allies are at risk, and poison respects immunity and advantage',()=>{
  const fixture=(lineage,q,r,allyOrigin='Tiefling')=>setup('fighter',1,dragon(lineage,{
    allyOrigin,edit:s=>Object.assign(s.foe,{q,r})
  }));
  const wide=fixture('Red',3,4),straight=fixture('Brass',3,4);
  const p=wide.T.preview(wide.b,south);
  assert(p.risk&&p.text.includes('Party at risk'));
  assert.deepEqual(p.affected,['guardian','ally']);
  assert.deepEqual(straight.T.preview(straight.b,south).affected,['ally']);
  const area=wide.step(wide.b,{kind:'act',aim:south});
  const raw=rolls(area,breath).reduce((n,d)=>n+d.value,0);
  assert.equal(rolls(area,breath).length,2);
  assert.equal(rolls(area,'breath-save').length,2);
  const ally=wide.b.units.ally;
  const save=rolls(area,'breath-save').find(r=>r.actorId==='ally').value+ally.profile.dexSave;
  const dc=8+wide.b.units.hero.profile.proficiency+wide.b.units.hero.profile.mods.con;
  assert.equal(ally.hp-area.units.ally.hp,Math.floor(raw/(save>=dc?4:2)));
  const short=fixture('Gold',2,5),long=fixture('Brass',2,5);
  assert.deepEqual(short.T.preview(short.b,south).affected,['ally']);
  assert.deepEqual(long.T.preview(long.b,south).affected,['guardian','ally']);
  const green=fixture('Green',2,4,'Dwarf');
  const poisoned=green.step(green.b,{kind:'act',aim:south});
  assert.equal(rolls(poisoned,'breath-save').filter(r=>r.actorId==='ally').length,2);
  const sense=setup('fighter',1,dragon('Red',{ally:'barbarian',allyLevel:2}));
  assert.equal(rolls(sense.step(sense.b,{kind:'act',aim:south}),'breath-save').length,2);
  const orc=setup('fighter',1,dragon('Red',{allyOrigin:'Half-Orc',edit:s=>s.actors.ally.hp=1}));
  const impact=orc.step(orc.b,{kind:'act',aim:south});
  assert.equal(impact.pending.kind,'relentless-endurance');
  assert.equal(impact.pending.actorId,'ally');
  const survived=orc.step(impact,decide(true));
  assert.equal(survived.units.ally.hp,1);
  assert.equal(survived.units.hero.resources[breath],0);
  assert.equal(rolls(survived,breath).length,2);
  const armor=setup('fighter',1,dragon('Green',{armor:true}));
  assert.match(armor.T.preview(armor.b,east).reason,/immune/);
  assert.throws(()=>armor.step(armor.b,{kind:'act',aim:east}));
});
test('Infernal Legacy is a separate level 2 Hellish Rebuke once per long rest beginning at character level 3',()=>{
  const o={origin:'Tiefling',seed:1358,solo:true};
  const early=setup('fighter',2,o);
  assert.deepEqual(early.b.units.hero.profile.innate,['thaumaturgy']);
  assert.equal(early.step(early.step(early.b,end),{kind:'auto'}).pending,null);
  const {b,step,s}=setup('fighter',3,o);
  const legacy='infernal-legacy',rebuke='hellish-rebuke';
  assert(b.units.hero.profile.innate.includes(rebuke));
  const p=step(step(b,end),{kind:'auto'});
  assert.equal(p.pending.kind,rebuke);
  assert.equal(p.pending.innate,true);
  assert.equal(p.pending.slot,2);
  assert.match(p.pending.text,/No slot/);
  assert.throws(()=>step({...p,pending:{...p.pending,slot:1}},decide(true)));
  assert.throws(()=>step({...p,pending:{...p.pending,innate:false}},decide(true)));
  const pass=step(p,decide(false));
  assert.equal(pass.units.hero.resources[legacy],1);
  assert.equal(rolls(pass,rebuke).length,0);
  const accepted=step(p,decide(true));
  assert.equal(rolls(accepted,rebuke).length,3);
  assert.equal(accepted.units.hero.resources[legacy],0);
  assert.deepEqual(accepted.units.hero.slots,b.units.hero.slots);
  const dc=8+b.units.hero.profile.mods.cha+b.units.hero.profile.proficiency;
  assert(accepted.log.some(line=>line.includes('DEX')&&line.endsWith('vs '+dc)));
  const spent={...s.actors.hero,resources:{...accepted.units.hero.resources}};
  assert.equal(C.shortRest(spent).resources[legacy],0);
  assert.equal(C.longRest(spent).resources[legacy],1);
});
test('A Tiefling can decline one retaliation and pay for only the chosen alternative',()=>{
  const o={origin:'Tiefling',seed:1358,solo:true};
  const {b,step}=setup('warlock',3,{...o,options:{'class-known':'hellish-rebuke'}});
  const offer=step(step(b,end),{kind:'auto'});
  const pact=step(offer,decide(false));
  assert.equal(pact.pending.kind,'hellish-rebuke');
  assert.equal(pact.pending.innate,undefined);
  const charged=step(pact,decide(true));
  assert.equal(charged.units.hero.resources['infernal-legacy'],1);
  assert.equal(charged.units.hero.slots[1],b.units.hero.slots[1]-1);
  assert.equal(rolls(charged,'attack').length,1);
  const innate=step(offer,decide(true));
  assert.deepEqual(innate.units.hero.slots,b.units.hero.slots);
  assert.equal(innate.units.hero.resources['infernal-legacy'],0);
  const tempest=setup('cleric',3,{...o,options:{'class-subclass':'tempest'}});
  const first=tempest.step(tempest.step(tempest.b,end),{kind:'auto'});
  assert.equal(first.pending.kind,'wrath-of-the-storm');
  const second=tempest.step(first,decide(false));
  assert.equal(second.pending.kind,'hellish-rebuke');
  const used=tempest.step(second,decide(true));
  assert.equal(used.units.hero.resources['wrath-of-the-storm'],first.units.hero.resources['wrath-of-the-storm']);
  assert.equal(used.units.hero.resources['infernal-legacy'],0);
  assert.equal(rolls(used,'attack').length,1);
});
