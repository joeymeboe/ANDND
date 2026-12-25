// Only public card IDs and in-memory decisions. No save, PDF, network or device.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require.resolve('../game/tarocchi-deck44.js'),'utf8');
const D=vm.runInThisContext('(()=>{'+source+';return TarocchiDeck44})()');
const eq=assert.deepStrictEqual,copy=s=>JSON.parse(JSON.stringify(s));
const profile=(level,subclass)=>({level,subclass,owner:'hero',mod:3});
const novice=profile(1),seasoned=profile(2),master=profile(5,'mau');
const start=D.create(144,'hero');
const number=(rank,suit=0)=>(rank-2)*4+suit;
const [two,three,four,five,six,seven,eight,nine,ten,jack,queen,king,ace]=
  Array.from({length:13},(_,n)=>number(n+2));
let applied=0,denied=0;
function play(s,p,kind,args={}){
  const c={kind,...args},initial=copy(s);
  const out=D.step(s,p,c);
  eq(s,initial);eq(out,D.step(copy(initial),{...p},copy(c)));
  eq(D.validate(copy(out.state),p),out.state);
  applied++;
  return out;
}
function refuse(s,p,kind,args={}){
  const initial=copy(s);
  assert.throws(()=>D.step(s,p,{kind,...args}));
  eq(s,initial);denied++;
}
// Known order for individual feature boundaries. The actual shuffled stream
// is exercised separately. Every starting fixture still conserves all 52.
function ordered(ids){
  const s=copy(start);
  s.deck=[...s.deck.filter(n=>!ids.includes(n)),...ids];
  return s;
}
const hand=(p,ids)=>play(ordered(ids),p,'draw',{count:ids.length}).state;
const cast=(s,p,card,slot=0,extra={})=>play(s,p,'cast',{card,slot,...extra});
const toss=(s,p,card)=>play(s,p,'discard',{card}).state;
eq(start,D.create(144));
assert.notDeepEqual(start.deck,D.create(144,'ally').deck);
assert.notDeepEqual(start.deck,D.create(145).deck);
eq(D.available(start),Array.from({length:52},(_,i)=>i));
eq([two,ten+1,jack+2,ace+3,52,53].map(D.label),['2♦','10♥','J♣','A♠','Joker 1','Joker 2']);
eq([1,6,7,12,13,20].map(D.handSize),[5,5,6,6,7,7]);
for(let level=1;level<=20;level++){
  for(const id of D.available(start)){
    const n=id<ten?0:id<king?1+Math.floor((id-ten)/4):
      id<ace?4+Math.floor((id-king)/2):6+id-ace;
    eq(D.slot(id,level),level>=2*n-1?n:0);
  }
}
for(const forged of [{owner:'ally'},{rng:0},{deck:[...start.deck,1]},{hand:[3]},
  {deck:start.deck.slice(1)},{unknown:true},{v:2},{aced:1},{forced:5},{last:two},
  {choice:[three]},{hits:['guest']},{high:[ace]},{stacked:true}]){
  assert.throws(()=>D.validate({...start,...forged},novice));
}
{
  const out=play(start,novice,'draw'),s=out.state;
  eq([out.cost,s.hand.length,s.deck.length],['bonus',5,47]);
  const v=D.view(s,novice);
  assert(!('rng' in v||'deck' in v));v.hand.pop();eq(s.hand.length,5);
  refuse(s,novice,'draw');refuse(s,novice,'force',{card:s.deck[0]});
  refuse(s,novice,'cast',{card:s.deck[0],slot:0});
  refuse(s,novice,'discard',{card:String(s.hand[0])});
  refuse(s,novice,'draw',{count:2,secret:true});
  const focus=hand(novice,[ten,jack,queen,ace,two]);
  for(const card of [jack,queen,ace,two])refuse(focus,novice,'cast',{card,slot:1});
  eq(cast(focus,novice,ten,1).effect.slot,1);
  eq(cast(focus,novice,queen).effect.slot,0);
  const tiny={...novice,mod:5,charisma:0};
  const forced=play(start,tiny,'force',{card:queen});
  eq([forced.cost,forced.state.hand,D.view(forced.state,tiny).force],['action',[queen],0]);
  assert.notDeepEqual(forced.state.deck,start.deck.filter(x=>x!==queen));
  refuse(forced.state,tiny,'force',{card:ten});
  const rested=play(forced.state,tiny,'short').state;
  eq([rested.hand,rested.forced],[[queen],1]);
  const fresh=play(rested,tiny,'long').state;
  eq([D.view(fresh,tiny).force,fresh.deck.length,fresh.hand],[1,52,[]]);
}
{
  let s=start;
  while(s.deck.length){
    s=play(s,novice,'draw').state;
    for(const card of s.hand)s=cast(s,novice,card).state;
  }
  eq(s.discard.length,52);
  s=play(s,novice,'draw').state;
  eq(s.hand,[52,53]);refuse(s,novice,'draw');
  refuse(s,novice,'cast',{card:52,slot:1});
  s=cast(s,novice,52).state;s=toss(s,novice,53);
  eq(s.discard.length,52);
  s=play(s,novice,'draw').state;
  eq(play(s,novice,'long').state.hand,[]);
}
{
  const ids=[king,king+1,king+2,ace,queen];
  let s=hand(seasoned,ids);
  for(const id of ids)s=toss(s,seasoned,id);
  for(const cards of [[king,king+2],[king,queen],[ace],[king,king],[ten]])
    refuse(s,seasoned,'short',{cards});
  const recovered=play(s,seasoned,'short',{cards:[king,king+1]}).state;
  eq([recovered.deck.length,recovered.discard],[49,[king+2,ace,queen]]);
  refuse(recovered,seasoned,'short',{cards:[queen]});
  const another=play(recovered,seasoned,'day').state;
  eq(play(another,seasoned,'short',{cards:[queen]}).state.deck.length,50);
  for(const skill of ['Deception','Sleight of Hand']){
    eq(play(s,seasoned,'misdirect',{skill}).cost,'bonus');
    refuse(start,novice,'misdirect',{skill});
  }
  refuse(start,seasoned,'misdirect',{skill:'History'});
}
{
  const p=profile(3,'spades'),s=hand(p,[two,ten]);
  const after=play(s,p,'tick',{seconds:6}).state;
  eq(after.latest,s.latest);
  const choice=play(after,p,'equivocate',{card:two}).state;
  eq(play(choice,p,'tick',{seconds:6}).state.choice,choice.choice);
  const [first,other]=choice.choice;
  eq(first,two);refuse(choice,p,'discard',{card:ten});
  refuse(choice,p,'choose',{card:ten});
  for(const card of [first,other]){
    const keep=play(choice,p,'choose',{card}).state;
    eq([keep.hand,keep.deck.length],[[card,ten],50]);
    assert(keep.deck.includes(card===first?other:first));
    refuse(keep,p,'equivocate',{card});
    refuse(keep,p,'luck');
    eq(play(play(keep,p,'short').state,p,'luck').effect.additionalResult,true);
  }
  eq(play(choice,p,'close').state.hand,[two,ten]);
  refuse(toss(s,p,ten),p,'equivocate',{card:two});
  refuse(s,p,'cast',{card:jack,slot:1,ace:true});
  const high=profile(5,'spades');
  const acePlay=cast(s,high,queen,1,{ace:true,time:'bonus'});
  eq([acePlay.cost,acePlay.effect.slot,acePlay.state.hand],['action',3,s.hand]);
  refuse(s,high,'cast',{card:ten,slot:1,ace:true});
  refuse(s,high,'cast',{card:queen,slot:1,ace:true,time:'reaction'});
  refuse(acePlay.state,high,'cast',{card:jack,slot:1,ace:true});
  eq(D.view(play(acePlay.state,high,'short').state,high).ace,0);
  eq(D.view(play(acePlay.state,high,'long').state,high).ace,1);
}
{
  const p=profile(3,'blackjack'),s=ordered([ace,ten]);
  const event={turn:1,source:'foe'};
  const first=play(s,p,'hit',event).state;
  eq([first.pile,D.view(first,p).total],[[ten],10]);
  eq(play(first,p,'hit',event).state,first);
  eq(cast(first,p,ten,1).state.discard,[ten]);
  const natural=play(first,p,'hit',{turn:1,source:'other',high:true}).state;
  eq([natural.blackjack,natural.hand,natural.pile],[60,[ten,ace],[]]);
  const low=play(first,p,'hit',{turn:2,source:'foe',high:false}).state;
  eq(D.view(low,p).total,11);
  const used=play(play(natural,p,'tick',{seconds:59}).state,p,'blackjack');
  eq(used.effect,{nat:20,bonus:1});refuse(used.state,p,'blackjack');
  refuse(play(natural,p,'tick',{seconds:60}).state,p,'blackjack');
  let bust=ordered([queen,jack,seven]);
  for(let turn=1;turn<=3;turn++)bust=play(bust,p,'hit',{turn,source:'foe'}).state;
  eq([bust.pile,bust.discard],[[],[seven,jack,queen]]);
  let over=play(ordered([ace,ten,two,three,four,five,six]),p,'draw').state;
  for(let turn=1;turn<=2;turn++)over=play(over,p,'hit',{turn,source:'foe'}).state;
  eq(over.hand.length,7);refuse(over,p,'draw');
}
{
  const p=profile(3,'euchre'),ranks=[2,3,4,5,6,7,8];
  for(const [level,mult] of [[3,1],[5,2],[11,3],[17,4]]){
    const rest=play(start,{...p,level},'long',{ranks});
    eq([rest.state.deck.length,rest.effect.tempHp],[24,mult*7]);
    assert(rest.state.deck.every(id=>id>=nine));
    eq(play(rest.state,{...p,level},'long').state.deck.length,52);
  }
  for(const ranks of [[2,2],[1],[9],[2.5]])refuse(start,p,'long',{ranks});
  refuse(start,master,'long',{ranks});
}
{
  const p=profile(3,'mau'),s=hand(p,[two,three,three+2,ten+2,queen+1]);
  const first=cast(s,p,two);
  eq(first.effect.cantripLevel,5);
  const next=cast(toss(first.state,p,three),p,ten+2,1);
  eq([next.effect.slot,next.effect.exhaustion],[1,1]);
  const match=cast(next.state,p,three+2);
  eq([match.effect.cantripLevel,match.effect.exhaustion],[5,0]);
  eq(cast(hand(master,[ten]),master,ten,1).effect.slot,2);
  eq(cast(hand(master,[queen]),master,queen,1).effect.slot,3);
  eq(cast(hand(master,[two]),master,two).effect.cantripLevel,11);
  const kings=cast(hand(master,[king,king+3]),master,king);
  eq(cast(kings.state,master,king+3).effect.exhaustion,0);
}
{
  const p=profile(3,'poker');
  const checks=[
    ['two-pair',[ten,ten+1,jack,jack+1,five],{second:jack,secondSlot:1},[2,3,0],e=>eq(e.second.slot,2)],
    ['three-of-a-kind',[two,two+1,two+2,five,six],{reaction:true},[2,3,0],(_,cost)=>eq(cost,'reaction')],
    ['straight',[two,three+1,four,five,ace],{},[3,2,0],e=>eq(e.firstSaveDisadvantage,true)],
    ['flush',[two,three,five,six,king],{mode:'slow'},[2,3,0],e=>eq(e.untilNextTurn,'slow')],
    ['full-house',[six,six+1,six+2,ten,ten+1],{concentration:true},[3,0,2],e=>eq(e.ignoreDamageConcentration,true)],
    ['four-of-a-kind',[five,five+1,five+2,five+3,ten],{singleTarget:true},[4,1,0],e=>eq(e.extraTargets,3)],
    ['straight-flush',[ten,jack,queen,king,ace],{},[5,0,0],e=>eq(e.maximizeNonAttack,true)]
  ];
  for(const [poker,ids,extra,counts,check] of checks){
    const s=hand(p,ids),card=ids[0];
    assert(D.winning(s.hand).includes(poker));
    const result=cast(s,p,card,0,{poker,...extra}),n=result.state;
    eq([n.discard.length,n.poker.length,n.hand.length],counts);
    check(result.effect,result.cost);
    const rested=play(n,p,'short').state;
    eq([rested.deck.length,rested.hand,rested.poker],[47+counts[1],n.hand,[]]);
    refuse(toss(s,p,card),p,'cast',{card:ids[1],slot:0,poker,...extra});
    if(Object.keys(extra).length)refuse(s,p,'cast',{card,slot:0,poker});
  }
  eq(D.winning([two,three,four+1,seven,ace]),[]);
}
{
  const p=profile(3,'spades'),s=hand(p,[ten,jack]);
  const stored=cast(s,p,ten,1,{kitty:true,spell:'magic-missile',holder:'ally'});
  eq(stored.effect.stored,true);eq(stored.state.discard,[]);
  const next=cast(stored.state,p,jack,1,{kitty:true,spell:'cure-wounds',holder:'hero'});
  eq(next.state.discard,[ten]);
  refuse(next.state,p,'activate',{holder:'ally'});
  const passed=play(next.state,p,'transfer',{holder:'ally'}).state;
  const used=play(passed,p,'activate',{holder:'ally'});
  eq([used.effect.slot,used.effect.spell,used.effect.attack,used.effect.dc,used.cost],[2,'cure-wounds',5,13,'action']);
  refuse(used.state,p,'activate',{holder:'ally'});
  eq(play(passed,p,'long').state.kitty,null);
}
{
  const destroyed=play(start,master,'destroy').state;
  refuse(destroyed,master,'draw');
  const repair=play(destroyed,master,'replace');
  eq(repair.effect,{gold:150,seconds:21600});
  refuse(repair.state,master,'draw');
  eq(play(repair.state,master,'long').state.box,'intact');
}
console.log('PASS Tarocchi pack, 5 games, 7 poker outcomes, 20 rank boundaries, '+applied+' replayed commands, '+denied+' refusals');
