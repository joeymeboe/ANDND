// Public fixtures only. Compare displayed facts with the real resolver and
// ensure that collecting feedback leaves the replayed state exactly equal.
'use strict';
const SharedBoard=require('./class-board54.cjs');
const assert=require('node:assert/strict');
const {Square:S,Characters:{creator2:K},createTactics}=require('../campaign/game-runtime.cjs');
const F=require('../campaign/combat-feedback.cjs');
const B=require('../campaign/dm-house-battle43.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const origin=require('../campaign/square.json');
const doc={...origin,startLevel:1,rest:true,encounter:{...origin.encounter,at:[2,4],template:'animated-armor'}};
const party=['hero','ally'];
function scene(cls='fighter',seed=1832){
  const draft=K.party(K.defaults(cls),{...K.defaults('wizard'),name:'Nova'});
  const state=SharedBoard.engage(doc,SharedBoard.actors(doc,seed,cls,draft));
  return {party,board:state.battle,t:createTactics(S.map(doc).adapter(state))};
}
const act=(action,target='guardian')=>({kind:'act',aim:{action,...target&&{target}}});
function step(f,cmd){
  const rows=[{cause:'turn',line:cmd.aim?.action==='end'?'End turn.':'Attack.',audience:party}];
  const acting=f.t.owner(f.board),expected=f.t.step(f.board,acting,cmd);
  f.board=F.step(rows,f,f.t,acting,cmd);
  assert.deepEqual(f.board,expected);
  const results=F.read(rows);
  assert.doesNotMatch(JSON.stringify(results),/\bAC\b|\bHP\b|seed|defense|actorId|\bvs\b|\bslots\b/);
  return results;
}
for(const [seed,outcome] of [[1810,'Hit'],[1818,'Critical hit'],[1819,'Miss']]){
  const f=scene('fighter',seed),before=f.board.units.guardian.hp;
  const [r]=step(f,act('strike'));
  assert.equal(r.outcome,outcome);
  assert.match(r.title,/Longsword/);
  assert.match(r.roll,/\+ 3 STR \+ 2 proficiency/);
  const delta=before-f.board.units.guardian.hp;
  if(delta){
    assert.equal(r.damage,delta+' slashing damage');
    assert.match(r.breakdown,/d8/);
  }else assert.ok(!r.damage&&!r.breakdown);
}
const [shot]=step(scene('wizard'),act('fire-bolt'));
assert.match(shot.roll,/Disadvantage · d20 \(10, 8\) → 8/);
assert.ok(shot.title.includes(shot.spell)&&shot.summary.includes('fire'));
const [save]=step(scene('cleric'),act('sacred-flame'));
assert.deepEqual([save.kind,save.outcome,save.damage],['Save','Failed','3 radiant damage']);
assert.match(save.roll,/DEX d20 \(10\).*DC 13/);
assert.match(save.breakdown,/1d8 \(3\)/);
assert.match(F.blurb('cone-of-cold').summary,/Constitution/);
const [darts]=step(scene('wizard'),{kind:'act',aim:{action:'magic-missile',slot:1,targets:Array(3).fill('guardian')}});
assert.equal(darts.damage,'9 force damage');
assert.match(darts.breakdown,/× 3 darts/);
const incoming=scene();
step(incoming,act('strike'));
for(const _ of party)step(incoming,act('end',null));
assert.deepEqual(step(incoming,{kind:'auto'}),[]);
assert.equal(incoming.board.pending.kind,'shield');
const [hit,miss]=step(incoming,{kind:'react',accept:false});
assert.equal(hit.damage,'5 bludgeoning damage');
assert.equal(miss.outcome,'Miss');
assert.equal(hit.title,'Armor → Nova · Slam');
console.log('3.1 / 3.2 PASS · unchanged board, hit/miss/critical, disadvantage, save, shield pause and two enemy rolls');
const foe={label:'Test opponent',attack:4,dex:0,wisSave:0,multi:2,type:'bludgeoning',damage:[1,6,3],resist:['physical'],immune:[],ac:12};
function group(cls){
  const s=E.start({inventory:{entry:'lab'}},{play:'a'.repeat(32),seed:7,
    partyBuild:K.party(K.defaults(cls),{...K.defaults('fighter'),name:'Pip'})});
  s.actor='hero';s.members.hero.light={kind:'test',until:600};
  const f=s.fight={place:'lab',slot:'test',party:['hero'],origins:[],hp:[100]};
  B.create(s,f,foe);
  f.index=f.order.indexOf('hero');
  return s;
}
const rows=[],s=group('fighter');
E.effect(rows,'take','hero',party,'Took a candlestick.');
E.effect(rows,'hidden','local',[],null,{secret:true});
E.effect(rows,'turn','hero',['hero'],'Attack.');
s.fight.hp=[1];
assert.equal(B.advance(s,s.fight,foe,{action:'strike',key:0},rows),'victory');
E.effect(rows,'resolved','local',party,'The encounter is over.');
Object.freeze(rows);
const visible=F.timeline(rows);
assert.equal(visible[0].row.line,'Took a candlestick.');
assert.equal(visible[1].result.damage,'2 slashing damage'); // overkill, not inferred HP delta
assert.match(visible[1].result.breakdown,/Resistance → 2/);
assert.equal(visible[2].row.line,'The encounter is over.');
assert.equal(visible.length,3);
assert.deepEqual(F.read(rows,'ally'),[]);
assert.deepEqual(F.timeline(rows),visible);
const target=group('cleric'),turn=[];
B.advance(target,target.fight,foe,{action:'sacred-flame',key:0},turn);
const [saved]=F.read(turn);
assert.equal(saved.outcome,'Saved');
assert.ok(!saved.damage&&saved.summary&&saved.roll.includes('DC 13'));
const enemy=[];
B.advance(target,target.fight,foe,{action:'end',key:'hero'},enemy);
assert.deepEqual(F.read(enemy).map(e=>e.outcome),['Hit','Miss']);
console.log('3.3 / 3.4 PASS · grouped save, mitigation, terminal overkill, visible ordering, multiattack and local spell text');
