// Public 2014 race fixtures, shared Square transitions and sorted save replay.
'use strict';
const BoardSample=require('./class-board54.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Area,Characters:C,Square:S,createTactics,DMTactics:DM}=require('../campaign/game-runtime.cjs');
const K=C.creator2,G=C.growth,base=require('../campaign/square.json');
const doc={...base,startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const north={...base,startLevel:1,start:{...base.start,ally:[3,3]},encounter:{...base.encounter,at:[2,4]}};
const cold=x=>JSON.parse(Area.canonical(x));
const replay=(s,map=doc)=>assert.deepEqual(BoardSample.verify(cold(map),cold(s)),s);
const race=(origin,cls='fighter',picks={})=>{
  const d=K.defaults(cls);d.origin=origin;
  for(const [k,v] of Object.entries(picks))d.picks[k]=[v];
  return K.adjust(d);
};
const start=(hero,seed,ally=K.defaults('fighter'),map=doc)=>
  BoardSample.engage(map,BoardSample.actors(map,seed,hero.cls,K.party(hero,{...ally,name:'Bree'})));
const end={kind:'act',aim:{action:'end'}},attack={kind:'act',aim:{action:'strike',target:'guardian'}};
const auto={kind:'auto'},react=accept=>({kind:'react',accept});
const step=(s,intent,map=doc)=>BoardSample.roll(map,s,{kind:'tactic',actorId:s.battle.pending?.actorId??s.battle.active,
  revision:s.revision,intent});
const turns=s=>{
  for(let n=0;n<2&&s.battle.active!=='guardian';n++)s=step(s,end);
  return step(s,auto);
};
const rolls=(s,kind)=>s.battle.rolls.filter(r=>r.kind===kind).map(r=>r.value);
const orc='relentless-endurance';
test('Lucky replaces one natural 1 on initiative, attacks and saves before advantage or disadvantage resolves',()=>{
  const h=race('Halfling','barbarian');
  const opening=start(h,1991),u=opening.battle.units.hero;
  assert.deepEqual(rolls(opening,'initiative'),[1,2,8]);assert.deepEqual(rolls(opening,'lucky'),[18]);
  assert.equal(u.initiative,18+u.profile.initiative);replay(opening);
  for(const [seed,d20,replaced,hit] of [[1387,[1,16],14,true],[1731,[15,1],19,true],[119929,[1,1],17,false]]){
    const s=step(start(h,seed),attack);
    assert.deepEqual(rolls(s,'attack'),d20);
    assert.deepEqual(rolls(s,'lucky'),[replaced]);
    assert.equal(rolls(s,'damage').length,Number(hit));replay(s);
  }
  const normal=step(start(race('Human'),1334),attack);
  assert.deepEqual(rolls(normal,'attack'),[1]);assert.deepEqual(rolls(normal,'lucky'),[]);
  const save=turns(start(race('Halfling'),1433));
  assert.deepEqual(rolls(save,'knockdown'),[1]);assert.deepEqual(rolls(save,'lucky'),[10]);
  replay(save);
  const death=step(turns(start(race('Halfling'),1600)),auto);
  assert.deepEqual(rolls(death,'death'),[1]);assert.deepEqual(rolls(death,'lucky'),[10]);
  assert.equal(death.battle.units.hero.successes,1);assert.equal(death.battle.units.hero.failures,0);
  replay(death);
});
test('ancestry save advantage depends on the exact trait, source and ability',()=>{
  function advantage(origin,subrace){
    const s=start(race(origin,'fighter',subrace?{'origin-subrace':subrace}:{}),1356);
    return createTactics(S.map(doc).adapter(s)).ancestryAdvantage.bind(null,s.battle.units.hero);
  }
  const gnome=advantage('Gnome');
  for(const stat of ['int','wis','cha']){
    assert(gnome(stat,'psychic'));assert(!gnome(stat,'psychic',false));
  }
  for(const stat of ['str','con','dex'])assert(!gnome(stat,'psychic'));
  assert(advantage('Dwarf')('con','poison',false));
  assert(advantage('Halfling','Stout')('con','poison'));
  assert(!advantage('Halfling','Lightfoot')('con','poison'));
  assert(advantage('Halfling')('wis','fear'));
  for(const race of ['Elf','Half-Elf'])assert(advantage(race)('wis','charm'));
  assert(!advantage('Tiefling')('dex','fire'));
});
test('an optional endurance decision preserves every prior roll, costs no reaction and survives save and load',()=>{
  const protector=race('Human','fighter',{'class-style':'protection'});
  const reaction=turns(start(race('Half-Orc'),1521,protector));
  assert.equal(reaction.battle.pending.kind,'protection');
  const pending=step(reaction,react(false)),b=pending.battle;
  assert.equal(b.pending.kind,orc);assert.equal(b.pending.actorId,'hero');
  assert.equal(b.pending.amount,17);assert.equal(b.units.hero.resources[orc],1);
  assert.equal(b.pending.previous.kind,'protection');replay(pending);
  const T=createTactics(S.map(doc).adapter(pending));
  assert.throws(()=>T.step(b,'ally',react(true)));
  assert.throws(()=>T.step(b,'hero',react(1)));
  assert.throws(()=>T.step(b,'hero',{kind:'cancel'}));
  const altered=cold(b);altered.pending.amount++;
  assert.throws(()=>T.validate(altered,pending));assert.throws(()=>T.step(altered,'hero',react(true)));
  const declined=step(pending,react(false)),accepted=step(pending,react(true));
  assert.equal(declined.actors.hero.hp,0);assert.equal(declined.actors.hero.resources[orc],1);
  assert.equal(accepted.actors.hero.hp,1);assert.equal(accepted.actors.hero.resources[orc],0);
  assert(accepted.battle.units.hero.reaction);
  for(const [accept,next] of [[false,declined],[true,accepted]]){
    replay(next);
    assert.deepEqual(next.battle.rolls.slice(0,b.rolls.length),b.rolls);
    const tape=next.battle.rolls.slice(b.rolls.length);
    assert.deepEqual(T.step(cold(b),'hero',react(accept),tape),next.battle);
  }
  const a=accepted.actors.hero;
  assert.equal(C.shortRest(a).resources[orc],0);
  assert.equal(C.longRest(a).resources[orc],1);
  assert.equal(G.apply(a,{level:2,picks:G.options(a,2,{}).picks}).resources[orc],0);
  assert.throws(()=>C.profile({...a,resources:{...a.resources,[orc]:2}}));
  const ctx={actor:BoardSample.owner(pending),revision:pending.revision,play:'endurance-public'};
  const reactionChoice=BoardSample.choices(doc,pending).find(r=>r.intent.accept);
  assert(reactionChoice);assert.deepEqual(step(pending,reactionChoice.intent),accepted);
});
test('endurance cannot prevent instant death or be spent a second time before a long rest',()=>{
  const s=turns(start(race('Half-Orc','wizard'),1521));
  assert.equal(s.battle.pending.kind,'shield');
  const fallen=step(s,react(false));assert.equal(fallen.outcome,'defeat');
  assert(fallen.actors.hero.dead);assert.equal(fallen.actors.hero.resources[orc],1);replay(fallen);
  const waiting=turns(start(race('Half-Orc'),1521));
  const spent=step(waiting,react(true));
  assert.equal(spent.actors.hero.resources[orc],0);
  const T=createTactics(S.map(doc).adapter(spent));
  const fresh=T.create({...spent,seed:1356},spent.floor);
  let b=fresh;
  for(let i=0;i<2&&b.active!=='guardian';i++)b=T.step(b,b.active,end);
  const result=T.step(b,'guardian',auto);
  assert(!result.pending);assert.equal(result.units.hero.hp,0);
});
test('friendly area damage applies fire resistance once and preserves the affected ally’s endurance decision',()=>{
  const d=K.defaults('sorcerer');d.picks['class-known'][0]='burning-hands';
  const cast={kind:'act',aim:{action:'burning-hands',slot:1,cell:{q:2,r:4}}};
  const area=(origin,seed=1832)=>step(start(K.adjust(d),seed,race(origin),north),cast,north);
  const normal=area('Human'),protectedAlly=area('Tiefling');
  assert.deepEqual(rolls(normal,'burning-hands'),[3,3,1]);
  assert.equal(normal.actors.ally.hp,9);assert.equal(protectedAlly.actors.ally.hp,11);replay(protectedAlly,north);
  const s=area('Half-Orc',1366);
  assert.equal(s.battle.pending.kind,orc);assert.equal(s.battle.pending.actorId,'ally');replay(s,north);
  const next=step(s,react(true),north);
  assert.equal(next.actors.ally.hp,1);assert.equal(next.actors.ally.resources[orc],0);
  assert.equal(next.actors.hero.slots[0],1);assert.equal(rolls(next,'burning-hands').length,3);
  replay(next,north);
});
test('Halfling Nimbleness crosses a visible larger foe at difficult-terrain cost and cannot stop on the foe',()=>{
  const hall=structuredClone(doc);
  hall.floors[0].rows=['######','......','...#..','...~f.','.#....','......'];
  const begin=origin=>start(race(origin),1356,K.defaults('fighter'),hall);
  const move=q=>({kind:'act',aim:{action:'move',cell:{q,r:1}}});
  const s=begin('Halfling'),b=s.battle,m=S.map(hall).adapter(s),T=createTactics(m);
  const preview=T.preview(b,move(4).aim);
  assert.equal(preview.cost,15);assert(!preview.risk);
  assert.deepEqual(preview.path,[{q:3,r:1},{q:4,r:1}]);
  assert.equal(m.stepCost(b,'hero',b.units.guardian),10);
  assert.equal(m.stepCost(b,'guardian',b.units.hero),Infinity);
  assert(T.preview(b,move(3).aim).reason);assert.throws(()=>step(s,move(3),hall));
  const direct=step(s,move(4),hall),u=direct.battle.units.hero;
  assert.equal(u.q,4);assert.equal(u.move,10);assert.equal(rolls(direct,'attack').length,0);
  const ctx={actor:BoardSample.owner(s),revision:s.revision,play:'halfling-public'};
  const offer=BoardSample.confirm(hall,s,move(4).aim);
  const aim=step(s,{kind:'aim',aim:move(4).aim},hall);
  const confirmed=step(aim,{kind:'confirm'},hall);
  assert.deepEqual(offer.battle.units,confirmed.battle.units);
  assert.deepEqual(confirmed.battle.units.hero,u);replay(direct,hall);
  assert(T.preview(b,move(5).aim).risk);
  const leaving=step(s,move(5),hall);assert.equal(rolls(leaving,'attack').length,1);replay(leaving,hall);
  for(const change of [u=>u.invisible=true,u=>u.profile.size='Small',u=>u.stationary=true]){
    const blocked=cold(b);change(blocked.units.guardian);
    assert.equal(m.stepCost(blocked,'hero',blocked.units.guardian),Infinity);
  }
  const old=C.creator.party(C.creator.defaults('rogue'),C.creator.defaults('fighter'));
  const legacy=BoardSample.engage(hall,BoardSample.actors(hall,1356,'rogue',old));
  for(const other of [legacy,begin('Human'),begin('Gnome')]){
    assert.equal(m.stepCost(other.battle,'hero',other.battle.units.guardian),Infinity);
    assert.throws(()=>step(other,move(4),hall));
  }
  const steel={...hall,encounter:{...hall.encounter,template:'animated-armor'}};
  const h=start(race('Halfling'),1356,K.defaults('fighter'),steel);
  assert.equal(step(h,move(4),steel).battle.units.hero.move,10);
});
