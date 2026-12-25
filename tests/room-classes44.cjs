// Public room-only decisions. No board, production map, provider or save.
'use strict';
let replays=0,denials=0;
const assert=require('node:assert/strict'),eq=assert.deepEqual,copy=structuredClone;
const {Characters:C,TarocchiDeck44:D,ExpandedClasses44:X}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs'),B=require('../campaign/dm-house-battle43.cjs');
const ledger=require('../campaign/session-effects43.cjs');
const K=C.creator2,G=C.growth;
const profile={dex:0,label:'Opponent',ac:7,attack:4,multi:1,damage:[1,4,1],type:'bludgeoning',immune:[],resist:[]};
function fight(cls,level=1,subclass,seed=1493,foe=profile){
  const d=K.defaults(cls);
  if(cls==='tarocchi')d.picks['class-known']=['magic-missile','shield'];
  const partyBuild=K.party(d,{...K.defaults('fighter'),name:'Nova'});
  const s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),partyBuild,seed});
  for(let i=2;i<=level;i++){
    const a=s.sheets.hero;
    const opts=i===3&&subclass?{'growth-subclass':[subclass]}:{};
    s.sheets.hero=G.apply(a,{level:i,picks:G.options(a,i,opts).picks});
  }
  const f=s.fight={id:'test',slot:'test',lead:'hero',place:'road',party:['hero','ally'],hp:[200],origins:[],returnable:true};
  B.create(s,f,foe);
  return s;
}
function options(s,p=profile){
  const out=[];
  B.options(s,p,(op,key,label,verb)=>{eq([op,verb],['battle','tactic']);out.push({key,label})});
  return out;
}
const has=(s,action,p=profile)=>options(s,p).some(v=>v.key.action===action);
function get(s,action,args={},p=profile){
  const key=options(s,p).find(({key})=>key.action===action&&Object.keys(args).every(k=>key[k]===args[k]))?.key;
  assert(key,'Missing '+action);
  return key;
}
function move(s,action,args={},p=profile){
  const key=get(s,action,args,p),base=copy(s),rows=[];
  const result=B.advance(s,s.fight,p,key,rows);replays++;
  const again=[];
  eq(B.advance(base,base.fight,p,copy(key),again),result);
  eq(base,s);eq(again,rows);
  const events=ledger.bind({play:s.play,edition:'a'.repeat(64),rules:'b'.repeat(64)},()=>rows);
  const step={revision:1,head:'c'.repeat(64)};
  const saved=events.append(events.create(),step);
  eq(events.restore(copy(saved),[step]),saved);
  C.profile(s.sheets.hero);C.profile(s.sheets.ally);
  return rows;
}
function refuse(s,cmd,p=profile){
  const prior=copy(s);
  assert.throws(()=>B.advance(s,s.fight,p,cmd,[]));
  eq(prior,s);denials++;
}
function find(s,card,ace=false){
  move(s,ace?'card-ace':'card-search');
  move(s,'card-rank',{rank:Math.floor(card/4)});
  move(s,ace?'card-pick':'card-force',{card});
}
const hard={...profile,attack:10};
{
  const s=fight('tarocchi'),a=s.sheets.hero,b=s.sheets.ally,ally=copy(b);
  const deck=copy(a.cards);
  assert(!has(s,'missile')&&!has(s,'ray-of-frost'));
  refuse(s,{action:'missile',key:0});
  refuse(s,{action:'ray-of-frost',key:0});
  move(s,'card-search');move(s,'card-rank',{rank:0});
  eq(options(s).filter(v=>v.key.action==='card-force').length,4);
  move(s,'card-back');move(s,'card-back');
  eq(deck,a.cards);eq([s.fight.used,s.fight.bonus],[false,false]);
  find(s,32);
  eq([a.cards.hand,a.cards.forced,s.fight.used,s.fight.bonus],[[32],1,true,false]);
  refuse(s,{action:'missile',key:0,card:32});
  move(s,'card-draw');eq(a.cards.hand.length,5);
  const card=a.cards.hand[1];
  move(s,'card-discard',{card});eq(a.cards.discard,[card]);eq(s.fight.bonus,true);
  refuse(s,{action:'card-draw',key:'hero'});
  move(s,'end',{},hard);
  assert(s.fight.reaction&&has(s,'shield',hard));
  const hp=a.hp,dice=s.dice,decline=copy(s);
  refuse(s,{action:'shield',key:'hero'},hard);
  refuse(s,{action:'shield',key:'hero',card},hard);
  move(s,'shield',{card:32},hard);
  eq([a.hp,s.dice,a.cards.discard],[hp,dice,[card,32]]);
  move(decline,'decline',{},hard);
  assert(decline.sheets.hero.hp<hp&&decline.sheets.hero.cards.hand.includes(32));
  eq(b,ally);eq(a.slots.every(n=>n===0),true);
}
{
  const s=fight('tarocchi'),a=s.sheets.hero;
  move(s,'card-draw');
  const card=a.cards.hand[0],other=copy(s.sheets.ally);
  refuse(s,{action:'ray-of-frost',key:0});
  refuse(s,{action:'ray-of-frost',key:0,card:a.cards.deck[0]});
  refuse(s,{action:'missile',key:0,card});
  move(s,'ray-of-frost',{card});
  eq([s.fight.used,a.cards.discard,s.sheets.ally],[true,[card],other]);
  refuse(s,{action:'ray-of-frost',key:0,card});
}
{
  const s=fight('tarocchi',3,'blackjack'),a=s.sheets.hero;
  move(s,'card-draw');
  const card=a.cards.hand[0],old=copy(a.cards);
  move(s,'card-equivocate',{card});
  eq(options(s).map(v=>v.key.action),['card-choose','card-choose']);
  refuse(s,{action:'end',key:'hero'});
  move(s,'card-choose',{card});
  eq(a.cards.hand,old.hand);
  assert(!has(s,'card-equivocate'));
  move(s,'end',{},hard);
  move(s,'decline',{},hard);
  eq(a.cards.pile.length,1);
  eq(a.cards.hand,old.hand);
}
{
  const s=fight('tarocchi',3,'mau',2),a=s.sheets.hero;
  move(s,'card-draw');
  move(s,'ray-of-frost',{card:30});
  move(s,'end');move(s,'end');
  assert(options(s).find(v=>v.key.action==='shield').label.includes('exhaustion'));
  move(s,'decline');
  eq(s.actor,'hero');
  const blocked=copy(s);blocked.members.hero.exhaustion=5;
  assert(!options(blocked).some(v=>v.key.action==='missile'&&v.key.card===35));
  assert(options(s).find(v=>v.key.action==='missile'&&v.key.card===35).label.includes('exhaustion'));
  move(s,'missile',{card:35});
  eq([a.cardFatigue,s.members.hero.exhaustion],[1,1]);
}
{
  const s=fight('tarocchi',5,'euchre'),a=s.sheets.hero;
  const base=copy(a.cards);
  find(s,40,true);move(s,'card-back');move(s,'card-back');move(s,'card-back');
  eq(a.cards,base);eq(s.fight.used,false);
  find(s,40,true);
  const rows=move(s,'missile',{card:40});
  const damage=rows.find(r=>r.cause==='attack').data.amount;
  assert(damage>=10&&damage<=25&&damage%5===0);
  eq([a.cards.aced,a.cards.discard,a.slots],[1,[40],[0,0,0]]);
  K.refresh(a,true,{ranks:[2,5]});
  eq(a.cardTemp,4);
  const hp=a.hp;
  eq(B.hurt(s,'hero',2,'slashing'),0);eq(a.cardTemp,2);
  eq(B.hurt(s,'hero',4,'slashing'),2);eq(a.hp,hp-2);assert(!a.cardTemp);
  K.refresh(a,true,{ranks:[2,5]});
  s.buffs=[{target:'hero',spell:'false-life',hp:3,left:12}];
  eq(B.hurt(s,'hero',4,'slashing'),1);
  assert(!a.cardTemp&&!s.buffs);
}
{
  const s=fight('tarocchi',3,'spades',2),a=s.sheets.hero;
  move(s,'card-draw');move(s,'card-store',{card:37,spell:'magic-missile'});
  eq([a.cards.kitty.slot,a.cards.kitty.holder,s.fight.hp[0]],[2,'hero',200]);
  // The physical handoff belongs to the approved exploration edge. Begin
  // the next room decision from an already transferred card.
  a.cards=D.step(a.cards,X.profile(C.profile(a)),{kind:'transfer',holder:'ally'}).state;
  assert(!has(s,'activate-kitty'));
  move(s,'end');
  eq(s.actor,'ally');
  const ready=get(s,'activate-kitty');
  refuse(s,{...ready,owner:'ally'});
  const rows=move(s,'activate-kitty');
  const damage=rows.find(r=>r.cause==='attack').data.amount;
  assert(damage>=8&&damage<=20&&damage%4===0);
  eq([a.cards.kitty,a.cards.discard,s.fight.used],[null,[37],true]);
  refuse(s,ready);
}
{
  // Unmodified seeded draws give each winning hand. Verify exact payment
  // and that no choice before the final confirmation changes the pack.
  const s=fight('tarocchi',3,'poker',57),a=s.sheets.hero;
  move(s,'card-draw');
  const before=copy(a.cards);
  move(s,'poker-open',{hand:'two-pair'});
  move(s,'poker-select',{card:35,spell:'missile'});
  refuse(s,{action:'poker-confirm',card:32,spell:'ray-of-frost',key:0});
  move(s,'poker-back');move(s,'poker-back');
  eq(a.cards,before);eq(s.fight.used,false);
  move(s,'poker-open',{hand:'two-pair'});
  move(s,'poker-select',{card:35,spell:'missile'});
  const rows=move(s,'poker-confirm',{card:44,spell:'ray-of-frost'});
  eq(rows.map(r=>r.data.type),['force','cold']);
  eq([a.cards.discard,a.cards.poker.length,a.cards.hand,s.fight.used],[[35,44],3,[],true]);
  K.refresh(a,false);eq([a.cards.deck.length,a.cards.poker],[50,[]]);
}
{
  const s=fight('tarocchi',3,'poker',2795),a=s.sheets.hero;
  move(s,'card-draw');
  assert(!has(s,'poker-open'));
  s.fight.hp=[100,100,100,100,100];
  move(s,'poker-open',{hand:'four-of-a-kind'});
  assert(options(s).every(v=>v.key.spell!=='missile'));
  move(s,'poker-select',{key:2,card:36,spell:'ray-of-frost'});
  assert(!has(s,'poker-confirm'));
  refuse(s,{action:'poker-add',key:2});
  move(s,'poker-add',{key:1});move(s,'poker-back');
  assert(!has(s,'poker-confirm'));
  for(const key of [3,1,4])move(s,'poker-add',{key});
  assert(!has(s,'poker-add'));
  const rows=move(s,'poker-confirm');
  eq(rows.map(r=>r.data.target),[2,3,1,4]);
  eq([a.cards.discard.length,a.cards.poker,s.fight.hp[0]],[4,[36],100]);
}
{
  const s=fight('tarocchi',3,'poker',216082),a=s.sheets.hero;
  move(s,'card-draw');move(s,'poker-open',{hand:'straight-flush'});
  const dice=s.dice,rows=move(s,'poker-confirm',{spell:'missile',card:35});
  eq([rows[0].data.amount,s.dice,a.cards.discard.length,a.cards.poker.length],[15,dice,5,0]);
}
{
  const s=fight('pugilist');
  assert(!has(s,'pug-jab')&&!has(s,'pug-brace'));
  move(s,'strike');move(s,'pug-jab');
  eq([s.fight.used,s.fight.bonus],[true,true]);
  refuse(s,{action:'pug-jab',key:0});
  const brace=fight('pugilist',2),a=brace.sheets.hero;
  refuse(brace,{action:'pug-one-two',key:0,second:0,fund:'moxie'});
  move(brace,'pug-brace');
  eq(a.resources.moxie,1);eq(brace.fight.used,false);eq(brace.fight.bonus,true);
  const temp=a.pugilist.tempHp;
  assert(temp>0);eq(B.hurt(brace,'hero',temp+1,'piercing'),1);
  eq(a.pugilist.tempHp,0);
  const strikes=fight('pugilist',2);
  move(strikes,'strike');
  const rows=move(strikes,'pug-one-two');
  eq(rows.map(r=>r.cause),['attack','attack.2']);
  eq(strikes.sheets.hero.resources.moxie,1);assert(!has(strikes,'pug-jab'));
}
{
  const s=fight('pugilist',3,'arena-royale'),a=s.sheets.hero;
  move(s,'pug-persona');assert(a.pugilist.persona);
  move(s,'end');move(s,'end');
  const balance=a.resources.persona;
  move(s,'pug-brace',{fund:'persona'});
  eq([a.resources.persona,a.resources.moxie],[balance-1,2]);
  const r=fight('pugilist',3,'arena-royale'),hero=r.sheets.hero;
  hero.hp=13;hero.resources.moxie=0;
  move(r,'end',{},hard);
  assert(r.fight.reaction.after);
  const dice=r.dice,hp=hero.hp;
  move(r,'pug-bloodied',{},hard);
  eq([r.dice,hero.hp,hero.resources.moxie,hero.resources['bloodied-but-unbowed']],[dice,hp,2,0]);
  assert(hero.pugilist.tempHp>0);
}
{
  const s=fight('pugilist',5,'hand-of-dread'),a=s.sheets.hero;
  move(s,'pug-dig');eq(a.pugilist.deep,60);
  eq(B.hurt(s,'hero',7,'slashing'),3);
  move(s,'pug-haymaker');
  assert(!has(s,'pug-haymaker')&&has(s,'pug-extra'));
  move(s,'pug-extra');assert(!has(s,'pug-extra'));
  const dread=fight('pugilist',3,'hand-of-dread');
  move(dread,'pug-dread');eq(dread.sheets.hero.pugilist.dread,60);
}
{
  const s=fight('rogue',5,'mastermind',1493,hard),hp=s.sheets.hero.hp;
  move(s,'end',{},hard);
  const decline=copy(s);move(decline,'decline',{},hard);
  move(s,'uncanny-dodge',{},hard);
  eq(hp-s.sheets.hero.hp,Math.floor((hp-decline.sheets.hero.hp)/2));
  eq(s.dice,decline.dice);eq(s.fight.effects.hero.reacted,true);
  const dark=fight('rogue',5,'mastermind',1493,hard);
  dark.world.smoke=['road'];move(dark,'end',{},hard);
  assert(!dark.fight.reaction);
}
{
  // No private geometry is read. Only two connected synthetic cells have
  // a reciprocal edge. Changing that evidence must suppress the choice.
  const geometry=require('../campaign/room-geometry43.cjs'),load=geometry.load;
  const a=[0,0,0],b=[0,0,1];
  const cells=[{at:a,neighbors:[b]},{at:b,neighbors:[a]}];
  geometry.load=()=>({places:{road:{status:'measured',cells}}});
  try{
    const s=fight('rogue',3,'mastermind',2);
    assert(!has(s,'master-help'));
    s.members.hero.position=a;
    s.members.hero.light={kind:'test',until:9999};
    s.fight.origins=[b];
    assert(has(s,'master-help-action')&&has(s,'master-help'));
    cells[1].neighbors=[];assert(!has(s,'master-help'));
    cells[1].neighbors=[a];
    const away=copy(s);away.members.ally.place='elsewhere';assert(!has(away,'master-help'));
    const action=copy(s);move(action,'master-help-action');
    eq([action.fight.used,action.fight.bonus],[true,false]);
    move(s,'master-help');
    eq([s.fight.used,s.fight.bonus],[false,true]);
    assert(!has(s,'master-help-action'));
    move(s,'end');eq(s.actor,'ally');
    const missed=copy(s);move(missed,'end');assert(!missed.fight.help[0]);
    const n=s.dice;move(s,'strike');
    assert(s.dice>=n+2&&!s.fight.help[0]);
  }finally{geometry.load=load}
}
console.log('PASS room-only cards, shield, stored spells, Pugilist and Mastermind, '+replays+' replayed decisions, '+denials+' refusals');
