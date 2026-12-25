// Public encounter fixtures. Keep all additional class and ammunition state
// inside the creator 2 owner. Rebuild every persistent outcome from JSON.
'use strict';
const BoardSample=require('./class-board54.cjs');
const assert=require('node:assert/strict'),{test}=require('node:test');
const {Area,Characters:C,Square:S,DMTactics:DM,createTactics}=require('../campaign/game-runtime.cjs');
const K=C.creator2,G=C.growth;
const near={...require('../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const far={...near,start:{hero:[1,1],ally:[2,2]}};
const cold=x=>JSON.parse(Area.canonical(x));
const replay=(doc,s)=>assert.deepEqual(BoardSample.verify(cold(doc),cold(s)),s);
const act=(action,target)=>({kind:'act',aim:{action,...(target?{target}:{})}});
const hit=(id='strike')=>act(id,'guardian');
const count=(b,kind)=>b.rolls.filter(r=>r.kind===kind).length;
function draft(cls,fields={},style){
  const d=K.defaults(cls);
  if(style)d.picks['class-style']=[style];
  for(const [k,v] of Object.entries(fields))d.picks['gear-'+k]=[v];
  return K.adjust(d);
}
const archer=()=>draft('rogue',{ready:'shortbow'});
function start(hero,doc=near,seed=1356,ally=K.defaults('fighter')){
  const party=K.party(hero,{...ally,name:'Echo'});
  const s=BoardSample.engage(doc,BoardSample.actors(doc,seed,hero.cls,party));
  const map=S.map(doc).adapter(s);
  return {s,b:s.battle,map,T:createTactics(map)};
}
function step(doc,s,intent){
  const b=s.battle;
  return BoardSample.roll(doc,s,{kind:'tactic',actorId:b.pending?.actorId??b.active,intent,revision:s.revision});
}
test('arrows spend once on confirm, even on a miss, and stay spent after withdrawal, rest and advancement',()=>{
  for(const seed of [1356,1334]){
    const {s,b,T}=start(archer(),far,seed);
    const max=b.units.hero.profile.ammoMax;
    assert.deepEqual(max,{arrows:20});
    assert.equal(s.actors.hero.ammo,undefined);
    const aim=step(far,s,{kind:'aim',aim:hit().aim});
    assert.equal(step(far,aim,{kind:'cancel'}).actors.hero.ammo,undefined);
    assert.throws(()=>T.step(aim.battle,'ally',{kind:'confirm'}));
    const fired=step(far,aim,{kind:'confirm'}),a=fired.actors.hero,u=fired.battle.units.hero;
    assert.equal(count(fired.battle,'damage'),seed===1356?1:0);
    assert.equal(u.ammo.arrows,19);assert.equal(u.ammoSpent.arrows,1);
    assert.equal(a.ammo.arrows,19);assert.equal(fired.actors.ally.ammo,undefined);
    assert.equal(C.profile(a).loadHundredths,b.units.hero.profile.loadHundredths-5);
    assert.throws(()=>step(far,fired,hit()));
    const out=step(far,fired,act('withdraw'));assert(!out.recovery);
    const next=BoardSample.engage(far,out);
    assert.equal(next.battle.units.hero.ammo.arrows,19);assert(!next.battle.units.hero.ammoSpent);
    replay(far,next);
    for(const other of [C.shortRest(a),C.longRest(a),G.apply(a,{level:2,picks:G.options(a,2,{}).picks})]){
      assert.equal(other.ammo.arrows,19);C.profile(other);
    }
    for(const ammo of [null,{},[],{arrows:20},{arrows:21},{arrows:-1},{arrows:2.5},{arrows:18,bolts:0}])
      assert.throws(()=>C.profile({...a,ammo}));
    assert.throws(()=>K.syncAmmo(cold(a),b.units.hero));
    assert.throws(()=>K.syncAmmo(cold(a),fired.battle.units.ally));
    const tampered=cold(fired);tampered.battle.units.hero.ammoSpent.arrows=2;
    assert.throws(()=>BoardSample.verify(cold(far),tampered));
  }
});
test('empty balance blocks only affected attacks, including on an ally',()=>{
  const {s,T}=start(draft('fighter'),far,2,archer());
  const a=s.actors.ally;a.ammo={arrows:1};
  const b=T.create({...s,seed:2},s.floor);
  assert.equal(T.owner(b),'ally');
  const spent=T.step(b,'ally',hit());
  const u=spent.units.ally;assert.equal(u.ammo.arrows,0);assert.equal(u.hasAmmo,false);
  assert(!spent.units.hero.ammo);assert.equal(u.profile.ammoMax.arrows,20);
  u.action=true;
  for(const id of ['strike','plain-strike']){
    assert.match(T.preview(spent,hit(id).aim).reason,/ammunition/);
    assert.throws(()=>T.step(spent,'ally',hit(id)));
  }
  const next=T.step(spent,'ally',act('ready-dagger'));
  assert.equal(next.units.ally.readyWeapon,'dagger');
  assert.equal(next.units.ally.hasAmmo,undefined);
  assert.equal(next.units.ally.ammo.arrows,0);
  assert(!next.units.ally.action);
});
test('purchases retain bundle counts, spending and load by type after canonical key sorting',()=>{
  const funds={mode:'funds','buy-1':'arrows','count-1':'2','buy-2':'bullets','buy-3':'bolts',
    'buy-4':'needles','buy-5':'sling','buy-6':'blowgun','buy-7':'shortbow'};
  const max={arrows:40,bullets:20,bolts:20,needles:50};
  for(const [ready,type,unit] of [['shortbow','arrows',5],['sling','bullets',7.5],['blowgun','needles',2]]){
    const {s,b,T}=start(draft('fighter',{...funds,ready}));
    const p=b.units.hero.profile;assert.deepEqual(p.ammoMax,max);
    const used=step(near,s,hit()),u=used.battle.units.hero;
    assert.deepEqual(u.ammo,{...max,[type]:max[type]-1});
    assert.deepEqual(u.ammoSpent,{[type]:1});
    assert.equal(u.profile.loadHundredths,Math.round(p.loadHundredths-unit));
    replay(near,used);
    const fake=cold(used.battle);fake.units.hero.ammoSpent={};
    assert.throws(()=>T.validate(fake,used));
  }
});
test('victory grants a single optional one-minute search, rounded down per owner and type',()=>{
  let {s}=start(archer(),far);
  assert.throws(()=>BoardSample.roll(far,s,{kind:'recover-ammo'}));
  for(let n=0;!s.battle.result&&n<20;n++){
    const b=s.battle,id=b.active;
    s=step(far,s,id==='guardian'?{kind:'auto'}:b.units[id].action?hit():act('end'));
  }
  assert.equal(s.outcome,'victory');assert.equal(s.actors.hero.ammo.arrows,17);
  const L=require('../campaign/dm-house-lifecycle43.cjs');
  assert.deepEqual(s.ammoSearch.counts,{hero:{arrows:1}});replay(far,s);
  const search=state=>BoardSample.outside(state,h=>L.search(h,[],{
    canSee:()=>true,tick:(_,seconds)=>assert.equal(seconds,60),effect:()=>{}
  }));
  const found=search(s);
  assert.equal(found.actors.hero.ammo.arrows,18);assert(!found.ammoSearch);
  assert.throws(()=>search(found));
  const forged=cold(s);forged.ammoSearch.counts.hero.arrows=3;assert.throws(()=>BoardSample.verify(cold(far),forged));
  replay(far,found);
});
test('readying gear, changing a shield and drawing during an attack honor interaction and action costs',()=>{
  const {s,b,T}=start(draft('fighter'));
  const rows=b=>T.actions(b).map(x=>x.id);
  assert(!rows(b).includes('ready-crossbow'));assert(b.units.hero.profile.shield);
  assert.throws(()=>step(near,s,act('ready-crossbow')));
  const stowed=step(near,s,act('stow-shield')),u=stowed.battle.units.hero;
  assert(!u.action);assert.equal(u.shieldWorn,false);assert.equal(T.ac(u),T.ac(b.units.hero)-2);
  assert.throws(()=>step(near,stowed,act('wear-shield')));
  const empty=step(near,stowed,act('stow-gear'));
  assert.equal(empty.battle.units.hero.readyWeapon,'unarmed');assert(empty.battle.units.hero.loadoutUsed);
  assert.throws(()=>step(near,empty,act('ready-crossbow')));replay(near,empty);
  const {s:f}=start(draft('fighter',{ready:'unarmed',guard:'none'},'archery'),far);
  const aim=step(far,f,{kind:'aim',aim:hit('strike-crossbow').aim});
  assert.match(T.preview(f.battle,hit('strike-crossbow').aim).text,/free interaction/);
  assert.equal(aim.battle.units.hero.readyWeapon,undefined);
  const fire=step(far,aim,{kind:'confirm'}),v=fire.battle.units.hero;
  assert.equal(v.readyWeapon,'crossbow');assert(v.loadoutUsed);assert(!v.action);
  assert.equal(v.ammo.bolts,19);assert.equal(v.ammoSpent.bolts,1);
  assert(!rows(fire.battle).includes('wear-shield'));replay(far,fire);
  const bare=step(near,s,hit('strike-unarmed'));
  assert(!bare.battle.units.hero.action);assert(!bare.battle.units.hero.readyWeapon);
  assert.equal(count(bare.battle,'damage'),0);replay(near,bare);
});
test('a pair needs two light items, uses one bonus, and respects Dueling and Two-Weapon Fighting',()=>{
  for(const style of ['dueling','two-weapon-fighting']){
    const d=draft('fighter',{martial:'shortsword',offhand:'shortsword'},style);
    const {s,b,T}=start(d);
    const first=step(near,s,act('pair-shortsword')),pair=first.battle;
    assert(pair.units.hero.action&&pair.units.hero.bonus);
    assert.equal(pair.units.hero.secondWeapon,'shortsword');
    assert.throws(()=>step(near,first,hit('offhand-shortsword')));
    assert.throws(()=>step(near,first,act('pair-shortsword')));
    const single=step(near,s,hit()),used=step(near,first,hit());
    assert.equal(used.battle.units.guardian.hp-single.battle.units.guardian.hp,style==='dueling'?2:0);
    const follow=hit('offhand-shortsword');
    assert.match(T.preview(used.battle,follow.aim).text,/Bonus action/);
    const spent=step(near,used,follow),after=spent.battle;
    assert(!after.units.hero.action&&!after.units.hero.bonus);
    assert.equal(after.units.hero.offhandFor,undefined);
    assert.equal(used.battle.units.guardian.hp-after.units.guardian.hp,
      after.rolls.at(-1).value+(style==='dueling'?0:b.units.hero.profile.damage));
    assert.throws(()=>step(near,spent,follow));replay(near,spent);
  }
  const solo=start(draft('fighter',{martial:'shortsword',offhand:'rapier'}));
  for(const id of ['pair-shortsword','pair-rapier','offhand-rapier'])
    assert.throws(()=>step(near,solo.s,id.startsWith('pair')?act(id):hit(id)));
});
test('alternate attacks use their own row and a rogue may save Sneak Attack for a bonus hit',()=>{
  const d=draft('rogue',{primary:'shortsword',ready:'shortsword'});
  const {s,T}=start(d),pair=step(near,s,act('pair-dagger'));
  const blade=step(near,pair,hit('strike-dagger'));
  assert.equal(blade.battle.rolls.find(r=>r.kind==='damage').sides,4);
  assert.equal(blade.battle.units.hero.offhandFor,'shortsword');
  assert(!T.preview(blade.battle,hit('offhand-shortsword').aim).sneak);
  assert.throws(()=>step(near,blade,hit('plain-offhand-shortsword')));
  const regular=step(near,blade,hit('offhand-shortsword'));
  assert.equal(count(regular.battle,'sneak'),1);replay(near,regular);
  const skipped=step(near,pair,hit('plain-strike'));
  const bonus=hit('offhand-dagger');
  assert.equal(T.preview(skipped.battle,bonus.aim).sneak,1);
  const saved=step(near,skipped,bonus);
  assert.equal(count(saved.battle,'sneak'),1);replay(near,saved);
  const none=step(near,skipped,hit('plain-offhand-dagger'));
  assert.equal(count(none.battle,'sneak'),0);replay(near,none);
});
test('Great Weapon Fighting is optional and replaces eligible critical dice just once',()=>{
  const d=draft('fighter',{martial:'greatsword'},'great-weapon-fighting');
  const {s,T}=start(d,near,1521),option=hit('reroll-greatsword');
  assert.match(T.preview(s.battle,option.aim).text,/once/);
  assert.equal(count(step(near,s,hit()).battle,'great-weapon-fighting'),0);
  const reroll=step(near,s,option),b=reroll.battle;
  assert.equal(count(b,'damage'),4);assert.equal(count(b,'great-weapon-fighting'),2);
  assert.deepEqual(b.rolls.slice(-6).map(r=>r.value),[1,6,6,1,2,6]);
  assert.equal(s.battle.units.guardian.hp-b.units.guardian.hp,6+6+2+6+b.units.hero.profile.damage);
  replay(near,reroll);
  for(const other of [draft('fighter',{martial:'greatsword'}),draft('fighter',{},'great-weapon-fighting')])
    assert.throws(()=>step(near,start(other).s,option));
});
test('Protection prompts its owner before the roll and can continue into a separate Shield decision',()=>{
  function attack(hero,stow){
    let {s}=start(hero,near,1356,draft('fighter',{},'protection'));
    for(let i=0;i<2&&s.battle.active!=='guardian';i++){
      if(stow&&s.battle.active==='ally')s=step(near,s,act('stow-shield'));
      s=step(near,s,act('end'));
    }
    return step(near,s,{kind:'auto'});
  }
  const s=attack(draft('fighter')),pending=s.battle.pending;
  assert.equal(pending.kind,'protection');assert.equal(pending.protectedId,'hero');
  assert.equal(BoardSample.owner(s),'ally');assert.equal(count(s.battle,'attack'),0);replay(near,s);
  assert.throws(()=>BoardSample.roll(near,s,{kind:'tactic',actorId:'hero',intent:{kind:'react',accept:true}}));
  const respond=(s,accept)=>step(near,s,{kind:'react',accept});
  const yes=respond(s,true),no=respond(s,false);
  assert.equal(count(yes.battle,'attack'),2);assert(!yes.battle.units.ally.reaction);
  assert.equal(count(no.battle,'attack'),1);assert(no.battle.units.ally.reaction);
  replay(near,yes);replay(near,no);
  const stowed=attack(draft('fighter'),true);assert(!stowed.battle.pending);
  assert.equal(count(stowed.battle,'attack'),1);replay(near,stowed);
  const shield=respond(attack(draft('wizard')),false);
  assert.equal(shield.battle.pending.kind,'shield');assert.equal(BoardSample.owner(shield),'hero');
  const cast=respond(shield,true);
  assert.equal(count(cast.battle,'attack'),1);replay(near,cast);
});
test('the actual shield and held item survive withdrawal, cold replay and re-entry',()=>{
  const {s,b,T}=start(draft('fighter')),issued=cold(s.actors.hero.inventory);
  const aim=step(near,s,{kind:'aim',aim:act('stow-shield').aim});
  assert(!aim.actors.hero.loadout&&!step(near,aim,{kind:'cancel'}).actors.hero.loadout);
  const changed=step(near,step(near,aim,{kind:'confirm'}),act('stow-gear'));
  const selection={readyWeapon:'unarmed',shieldWorn:false};
  const checkHeld=state=>{
    const a=state.actors.hero,p=C.profile(a);
    assert.deepEqual(a.loadout,selection);
    assert.deepEqual(a.inventory,issued);
    assert.equal(p.primary.id,'unarmed');assert(!p.shield);
    assert.equal(p.ac,T.ac(b.units.hero)-2);
    assert.equal(p.weapon,p.primary.name);
    assert.equal(p.attack,p.primary.bonus);
    assert(!state.actors.ally.loadout);
    replay(near,state);
  };
  checkHeld(changed);
  let room=step(near,changed,act('withdraw'));
  checkHeld(room);
  // Real two-way travel is exercised separately by the shared journey.
  // This public tactical input has no authoritative passage graph.
  const next=BoardSample.engage(near,cold(room));
  checkHeld(next);
  const u=next.battle.units.hero;
  assert.equal(T.primary(u).id,'unarmed');assert.equal(T.ac(u),C.profile(next.actors.hero).ac);
  assert(!u.loadoutUsed&&u.action&&u.bonus);
  assert.equal(T.actions(next.battle).find(r=>r.id==='ready-longsword').price,'Free interaction');
  const armed=step(near,next,act('ready-longsword'));
  assert.deepEqual(armed.actors.hero.loadout,{shieldWorn:false});
  const restored=step(near,armed,act('wear-shield'));
  assert(!Object.hasOwn(restored.actors.hero,'loadout'));
  assert.deepEqual(restored.actors.hero.inventory,issued);
  assert.equal(C.profile(restored.actors.hero).ac,T.ac(b.units.hero));
  replay(near,restored);
});
test('a pair persists through both rests and advancement without preserving a free off-hand attack',()=>{
  const builds=[
    [draft('rogue',{primary:'shortsword',ready:'shortsword'}),'dagger'],
    [draft('fighter',{martial:'shortsword',offhand:'shortsword'},'dueling'),'shortsword']
  ];
  for(const [d,id] of builds){
    const {s,T}=start(d);
    const paired=step(near,s,act('pair-'+id)),used=step(near,paired,hit());
    assert.equal(used.battle.units.hero.offhandFor,id);
    const exit=step(near,used,act('withdraw'));
    replay(near,exit);
    let a=cold(exit.actors.hero);
    const expected=C.profile(s.actors.hero).damage-(d.cls==='fighter'?2:0);
    const verify=actor=>{
      const p=C.profile(actor);
      assert.deepEqual(actor.loadout,{secondWeapon:id});
      assert.deepEqual(actor.inventory,s.actors.hero.inventory);
      assert.equal(p.damage,expected);assert.equal(p.primary.damage,expected);
      const world={...exit,seed:1356,actors:{...exit.actors,hero:actor}};
      const board=T.create(world,exit.floor);
      T.validate(cold(board),cold(world));
      const u=board.units.hero;
      assert.equal(u.secondWeapon,id);
      assert.equal(u.loadoutUsed,undefined);assert.equal(u.offhandFor,undefined);
      assert(!T.actions(board).some(r=>r.id==='offhand-'+id));
      assert(T.actions(board).some(r=>r.id==='stow-second'));
    };
    verify(a);verify(C.shortRest(a));verify(C.longRest(a));
    for(const level of [2,3]){
      const before=a;
      a=G.apply(a,{level,picks:G.options(a,level,{}).picks});
      assert.notEqual(before.loadout,a.loadout);
      verify(cold(a));
    }
  }
});
test('an ally changes only their own equipment and a synthetic ammunition debit leaves it intact',()=>{
  const {s,T}=start(draft('fighter'),far,2,archer());
  assert.equal(T.owner(s.battle),'ally');
  const swapped=step(far,s,act('ready-dagger'));
  const out=step(far,swapped,act('withdraw'));
  const next=BoardSample.engage(far,cold(out));
  const u=next.battle.units.ally;
  assert.equal(T.primary(u).id,'dagger');assert.equal(u.hasAmmo,undefined);
  assert.equal(next.actors.hero.loadout,undefined);
  assert.deepEqual(next.actors.ally.loadout,{readyWeapon:'dagger'});
  assert.deepEqual(next.actors.ally.inventory,s.actors.ally.inventory);
  replay(far,next);
  const a=cold(out.actors.ally);
  K.syncAmmo(a,{id:'ally',profile:C.profile(a),ammo:{arrows:19}});
  assert.equal(C.profile(a).primary.id,'dagger');
  assert.equal(a.ammo.arrows,19);
});
test('issued choices, ownership, quantities and canonical loadout fields remain authoritative',()=>{
  const {s,b,T}=start(draft('fighter')),a=s.actors.hero;
  for(const loadout of [null,[],{},false,{shieldWorn:0},{shieldWorn:true},{readyWeapon:'longsword'},
    {readyWeapon:'crossbow'},{readyWeapon:'nonexistent'},{readyWeapon:'__proto__'},
    {readyWeapon:'unarmed',secondWeapon:'longsword'},{loadoutUsed:true},{offhandFor:'longsword'},
    {shieldWorn:false,secondWeapon:'longsword'},{shieldWorn:false,inventory:[]}]){
    assert.throws(()=>C.profile({...a,loadout}));
    assert.throws(()=>K.actor({...draft('fighter'),loadout}));
  }
  const noCopy=start(draft('fighter',{martial:'shortsword',offhand:'rapier'}));
  assert.throws(()=>C.validate({...noCopy.s.actors.hero,loadout:{secondWeapon:'shortsword'}}));
  const forged=cold(noCopy.s.actors.hero);
  forged.inventory.find(row=>row.type==='shortsword').quantity=2;
  forged.loadout={secondWeapon:'shortsword'};
  assert.throws(()=>C.validate(forged));
  const noShield=start(archer()).s.actors.hero;
  assert.throws(()=>C.validate({...noShield,loadout:{readyWeapon:'unarmed',shieldWorn:true}}));
  const actor=cold(a);
  assert.throws(()=>K.syncLoadout(actor,b.units.ally));
  assert.throws(()=>K.syncLoadout(actor,{...b.units.hero,readyWeapon:'crossbow'}));
  assert.throws(()=>K.syncLoadout(actor,{...b.units.hero,shieldWorn:false,profile:{...b.units.hero.profile,ac:50}}));
  assert.deepEqual(actor,a);
  const stowed=step(near,s,act('stow-shield'));
  assert.throws(()=>T.validate(cold(stowed.battle),s));
  assert.throws(()=>T.validate(cold(b),stowed));
  const tampered=cold(stowed);delete tampered.actors.hero.loadout;
  assert.throws(()=>BoardSample.verify(near,tampered));
});
test('the House lifecycle copies held gear and ammunition independently of later room ammunition costs',()=>{
  // Only the pure sheet operations. No geometry, campaign or journal is opened.
  const lifecycle=require('../campaign/dm-house-lifecycle43.cjs');
  const {s,T}=start(draft('fighter',{ready:'unarmed',guard:'none'},'archery'),far);
  const fired=step(far,s,hit('strike-crossbow'));
  const sheet=cold(s.actors.hero);
  lifecycle.sync(sheet,fired.battle.units.hero);
  assert.deepEqual(sheet.loadout,{readyWeapon:'crossbow'});
  assert.equal(sheet.ammo.bolts,19);
  assert.equal(C.profile(sheet).primary.id,'crossbow');
  const room={sheets:{hero:sheet},fight:{}};
  lifecycle.debit(room,'hero','bolts');
  assert.equal(sheet.ammo.bolts,18);
  const world={...s,actors:{...s.actors,hero:cold(sheet)}};
  const board=T.create(world,world.floor);
  T.validate(cold(board),cold(world));
  assert.equal(T.primary(board.units.hero).id,'crossbow');
  assert(board.units.hero.hasAmmo);
  assert.equal(board.units.hero.ammo.bolts,18);
  assert(!board.units.hero.ammoSpent&&!board.units.hero.loadoutUsed);
});
test('prior builders retain the old sheet and tactical reader',()=>{
  const legacy=C.creator.party(C.creator.defaults('fighter'),C.creator.defaults('wizard'));
  for(const d of [undefined,legacy]){
    const state=BoardSample.engage(near,BoardSample.actors(near,1356,'fighter',d));
    const T=createTactics(S.map(near).adapter(state));
    assert(!T.actions(state.battle).some(o=>o.id==='stow-gear'||o.id==='stow-shield'));
    const out=step(near,state,act('withdraw'));
    replay(near,out);
    assert.equal(out.actors.hero.creator,d?.creator);
    assert.equal(out.actors.hero.loadout,undefined);
    const forged=cold(out);
    forged.actors.hero.loadout={readyWeapon:'unarmed'};
    assert.throws(()=>BoardSample.verify(near,forged));
  }
});
