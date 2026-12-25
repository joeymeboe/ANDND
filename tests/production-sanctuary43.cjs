// Public Beacon Watch, scratch turns only. Every step replays its own dice
// from a sorted cold copy, including interruptions before and after attacks.
'use strict';
const BoardSample=require('./class-board54.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Characters:C,Square:S,createTactics,DMTactics:DM,Area}=require('../campaign/game-runtime.cjs');
const K=C.creator2;
const doc={...require('../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const cold=x=>JSON.parse(Area.canonical(x));
const act=(action,target,slot)=>({kind:'act',aim:{action,...target&&{target},...slot&&{slot}}});
const end=act('end'),auto={kind:'auto'},react=accept=>({kind:'react',accept});
const ward=(target='hero',slot=1)=>act('sanctuary',target,slot);
const buff=(target='hero',caster='hero',left=10)=>({spell:'sanctuary',caster,target,left});
const dice=(b,id)=>b.rolls.filter(r=>r.kind===id).map(r=>r.value);
const saves=b=>dice(b,'sanctuary-save');
function sheet(cls,choices={}){
  const draft=K.defaults(cls);
  if(cls==='cleric')draft.picks['class-prepared'][0]='sanctuary';
  for(const [k,v] of Object.entries(choices))draft.picks[k]=[v];
  return K.adjust(draft);
}
function scene({hero='cleric',ally='fighter',options,other,seed=1356,level=1,template='dire-wolf',solo,buffs}={}){
  const map={...doc,encounter:{...doc.encounter,template}};
  const s=BoardSample.actors(map,seed,hero,K.party(sheet(hero,options),{...sheet(ally,other),name:'Echo'}));
  if(solo)s.members=['hero'];
  for(let i=2;i<=level;i++){
    const a=s.actors.hero;
    s.actors.hero=C.growth.apply(a,{level:i,picks:C.growth.options(a,i).picks});
  }
  if(buffs)s.buffs=buffs;
  const adapter=S.map(map).adapter(s),T=createTactics(adapter),b=T.create(s,s.floor);
  function validate(board){
    const actors=cold(s.actors);
    for(const k of s.members){
      const u=board.units[k];
      for(const key of ['hp','dead','potions','wind','surge','slots','resources'])actors[k][key]=cold(u[key]);
      K.syncAmmo(actors[k],u);
    }
    T.validate(cold(board),{...s,actors});
  }
  function step(board,intent){
    const before=cold(board),actor=T.owner(board),next=T.step(board,actor,intent);
    const tape=next.rolls.slice(board.rolls.length);
    assert.deepEqual(board,before);
    assert.deepEqual(cold(T.step(before,actor,cold(intent),tape)),cold(next));
    if(!next.result)validate(next);
    return next;
  }
  validate(b);
  return {s,b,T,adapter,step,validate};
}
function throughAttack(cfg={},target='hero'){
  const {b,step}=scene(cfg);
  let r=step(step(b,ward(target)),end);
  if(r.active==='ally')r=step(r,end);
  assert.equal(r.active,'guardian');
  return {r:step(r,auto),step};
}

test('cleric preview, cancellation, DM price, approved spend and transfer across boards',()=>{
  const {s}=scene();
  const opened=BoardSample.engage(doc,s);
  const context={actor:BoardSample.owner(opened),revision:opened.revision,play:'ward-test'};
  function play(value,intent){
    const next=BoardSample.roll(doc,value,{kind:'tactic',actorId:BoardSample.owner(value),intent,revision:value.revision});
    assert.deepEqual(BoardSample.verify(cold(doc),cold(next)),next);
    return next;
  }
  const planned=play(opened,{kind:'aim',aim:ward('ally').aim});
  assert.deepEqual(play(planned,{kind:'cancel'}).actors,opened.actors);
  assert.equal(planned.battle.units.ally.buffs,undefined);
  const spent=play(planned,{kind:'confirm'}),a=spent.battle.units.hero;
  assert.deepEqual(BoardSample.confirm(doc,opened,ward('ally').aim).actors,spent.actors);
  assert.deepEqual([a.action,a.bonus,a.focus,a.slots],[true,false,'',[1,0,0]]);
  assert.deepEqual(spent.battle.units.ally.buffs,[buff('ally')]);
  assert.throws(()=>play(spent,ward()));
  assert.throws(()=>play(spent,act('guiding-bolt','guardian',1)));
  const withdrawn=play(spent,act('withdraw'));
  assert.deepEqual(withdrawn.buffs,[buff('ally','hero',9)]);
  const returned=BoardSample.engage(doc,cold(withdrawn));
  assert.deepEqual(returned.battle.units.ally.buffs,withdrawn.buffs);
  assert.equal(returned.battle.units.ally.sanctuaryDC,a.profile.dc);
  assert.deepEqual(BoardSample.verify(doc,cold(returned)),returned);
});

test('30 ft single recipient, focus, silence, legal slots, Devotion and duration bounds',()=>{
  const {b,T,adapter,step}=scene({level:3});
  const aim=ward('ally',2).aim;
  assert.match(T.preview(b,aim).text,/Bonus action · Level 2 slot · WIS DC 13/);
  assert.equal(step(b,ward('ally',2)).units.ally.buffs[0].left,10);
  assert.match(createTactics({...adapter,distance:()=>35}).preview(b,aim).reason,/30 ft/);
  assert.equal(createTactics({...adapter,distance:()=>30}).preview(b,aim).reason,'');
  assert.match(createTactics({...adapter,cell:()=>({silence:true})}).preview(b,aim).reason,/Silence/);
  const without=cold(b);without.units.hero.hasFocus=false;
  assert.match(T.preview(without,aim).reason,/focus/);
  assert.throws(()=>step(b,ward('guardian')));
  assert.throws(()=>step(b,ward('ally',3)));
  assert.throws(()=>step(b,{kind:'act',aim:{action:'sanctuary',slot:2,targets:['hero','ally']}}));
  const paladin=scene({hero:'paladin',level:3});
  assert.equal(paladin.b.units.hero.profile.subclass,'oath-of-devotion');
  assert.equal(paladin.step(paladin.b,ward()).units.hero.sanctuaryDC,paladin.b.units.hero.profile.dc);
  for(const row of [buff('hero','hero',11),buff('hero','hero',0),buff('hero','ally'),{...buff(),dc:99}])
    assert.throws(()=>scene({buffs:[row]}));
  const existing=scene({solo:true,buffs:[buff('hero','hero',1)]});
  assert.match(existing.T.preview(existing.b,ward().aim).reason,/already/);
  const forged=cold(existing.b);forged.units.hero.sanctuaryDC=99;
  assert.throws(()=>existing.validate(forged));
  const expired=existing.step(existing.step(existing.b,end),auto);
  assert.equal(expired.units.hero.sanctuaryDC,undefined);
  assert.equal(expired.units.hero.buffs,undefined);
});

test('a miss or harmful spell removes the ward while Dodge, friendly casting and incoming damage keep it',()=>{
  const {b,step,T}=scene({solo:true});
  const initial=step(b,ward()),strike=act('strike','guardian');
  assert.match(T.preview(initial,strike.aim).text,/Ends Sanctuary/);
  const missed=step(initial,strike);
  assert.match(missed.log[0],/miss/);
  assert.equal(missed.units.hero.buffs,undefined);
  assert.equal(step(initial,act('sacred-flame','guardian')).units.hero.sanctuaryDC,undefined);
  assert.ok(step(initial,act('dodge')).units.hero.buffs);
  const fresh=scene({solo:true,buffs:[buff()]});
  assert.ok(fresh.step(fresh.b,act('bless','hero',1)).units.hero.buffs);
  const {r}=throughAttack({solo:true,seed:1358});
  assert.ok(r.units.hero.hp<r.units.hero.maxHp);
  assert.ok(r.units.hero.buffs);
});

test('retaliatory damage ends Sanctuary only on the triggering hit',()=>{
  const {b,step}=scene({hero:'warlock',ally:'cleric',options:{'class-known':'armor-of-agathys'},
    solo:true,seed:1357,buffs:[buff('hero','ally')]});
  const ready=step(b,act('armor-of-agathys',null,1));
  assert.ok(ready.units.hero.sanctuaryDC);
  const hit=step(step(ready,end),auto);
  assert.equal(hit.units.guardian.hp,b.units.guardian.hp-5);
  assert.equal(hit.units.hero.sanctuaryDC,undefined);
});

test('Bane applies separately to a Sanctuary save and the subsequent attack',()=>{
  const {b,step}=scene({options:{'class-prepared':'bane'},ally:'cleric',seed:1366});
  const next=step(step(b,act('bane','guardian',1)),end);
  const hit=step(step(step(next,ward()),end),auto);
  assert.deepEqual(saves(hit),[16]);
  assert.deepEqual(dice(hit,'bane'),[4,1]);
  assert.ok(hit.log.some(v=>v.includes('WIS 13 vs 13 · Passed')));
});

test('different checks per slam, bounded redirection, no attack if both wards succeed',()=>{
  const {r}=throughAttack({solo:true,template:'animated-armor'});
  assert.deepEqual(saves(r),[6,18]);
  assert.deepEqual(dice(r,'attack'),[3]);
  for(const seed of [1360,1371]){
    const {b,step}=scene({ally:'cleric',seed});
    const next=step(step(b,ward()),end);
    const result=step(step(step(next,ward('ally')),end),auto);
    assert.equal(saves(result).length,2);
    assert.equal(dice(result,'attack').length,seed===1360?1:0);
    assert.ok(result.log.some(v=>v.includes(seed===1360?'redirects the attack to Echo':'loses the attack')));
  }
});

test('a failed opportunity save spends the reaction without attacking a stationary ally',()=>{
  const {b,step}=scene({seed:1360});
  const r=step(step(b,ward()),{kind:'act',aim:{action:'move',cell:{q:1,r:1}}});
  assert.equal(r.units.hero.q,1);
  assert.equal(r.units.guardian.reaction,false);
  assert.deepEqual(saves(r),[1]);
  assert.deepEqual(dice(r,'attack'),[]);
});

test('Protection, Warding Flare and Shield resume once after the original Wisdom save',()=>{
  for(const [kind,cfg,target] of [
    ['protection',{other:{'class-style':'protection'}}],
    ['warding-flare',{solo:true,seed:1357,options:{'class-subclass':'light'}}],
    ['shield',{ally:'wizard',seed:1358},'ally']
  ]){
    const {r,step}=throughAttack(cfg,target);
    assert.equal(r.pending?.kind,kind);
    assert.equal(saves(r).length,1);
    for(const answer of [true,false]){
      const resumed=step(r,react(answer));
      assert.deepEqual(saves(resumed),saves(r));
      assert.equal(dice(resumed,'attack').length,answer&&kind!=='shield'?2:1);
      assert.equal(resumed.pending,null);
    }
  }
});

test('the caster can wait outside while Magic Missile is stopped or answered with Shield',()=>{
  for(const seed of [1356,1357]){
    const {b,T,step}=scene({hero:'wizard',ally:'cleric',seed,solo:true,template:'rune-armor',
      buffs:[{...buff('hero','ally',7),seconds:4}]});
    assert.equal(b.units.ally,undefined);
    const cast=step(step(b,end),auto);
    assert.ok(cast.units.guardian.missileSpent);
    assert.equal(saves(cast).length,1);
    if(seed===1356){
      assert.equal(cast.pending,null);
      assert.deepEqual(dice(cast,'magic-missile'),[]);
      const left=T.buffs(step(cast,act('withdraw')));
      assert.deepEqual(left,[{...buff('hero','ally',5),seconds:4}]);
    }else{
      assert.equal(cast.pending?.kind,'missile-shield');
      const shield=step(cast,react(true));
      assert.deepEqual(saves(shield),saves(cast));
      assert.deepEqual(dice(shield,'magic-missile'),[]);
      assert.ok(shield.units.hero.buffs);
      const declined=step(cast,react(false));
      assert.equal(dice(declined,'magic-missile').length,1);
      assert.deepEqual(saves(declined),saves(cast));
    }
  }
});

test('a diverted Magic Missile hits one legal replacement target once, before Shield is offered',()=>{
  const {r}=throughAttack({ally:'wizard',template:'rune-armor',seed:1365},'ally');
  assert.deepEqual(saves(r),[4]);
  assert.deepEqual(dice(r,'magic-missile'),[1]);
  assert.equal(r.pending,null);
  assert.equal(r.units.hero.hp,r.units.hero.maxHp-6);
  assert.equal(r.units.ally.hp,r.units.ally.maxHp);
});

test('friendly-fire areas bypass Sanctuary, and a warded caster hitting a foe loses their own ward',()=>{
  const {b,step}=scene({hero:'warlock',options:{'class-known':'arms-of-hadar'},ally:'cleric',
    buffs:[buff('hero','ally'),buff('ally','ally')]});
  const hit=step(b,act('arms-of-hadar',null,1));
  assert.deepEqual(saves(hit),[]);
  assert.ok(hit.units.ally.hp<b.units.ally.hp);
  assert.ok(hit.units.ally.buffs);
  assert.equal(hit.units.hero.buffs,undefined);
});
