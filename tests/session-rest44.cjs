// Synthetic party and test-only interval. No location grants rest in production.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C,TarocchiDeck44:D,ExpandedClasses44:X}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const rest=require('../campaign/session-rest43.cjs');
const available=rest.forTests(E,s=>s.members.hero.place==='fixture');
const closed=rest.create(E),K=C.creator2,G=C.growth,copy=structuredClone;
function scene(game='mau',level=3,other=null,otherLevel=level){
  const partyBuild=K.party(K.defaults('tarocchi'),{...K.defaults(other?'tarocchi':'fighter'),name:'Vale'});
  const s=E.start({inventory:{entry:'fixture'}},{play:'synthetic-rest',seed:44,partyBuild});
  for(const [seat,sub,end] of [['hero',game,level],['ally',other,otherLevel]]){
    if(!sub)continue;
    for(let n=2;n<=end;n++){
      const a=s.sheets[seat],picks=G.options(a,n,{'growth-subclass':[sub]}).picks;
      s.sheets[seat]=G.apply(a,{level:n,picks});
    }
  }
  return s;
}
function command(a,c){
  a.cards=D.step(a.cards,X.profile(C.profile(a)),c).state;
}
function discard(a,...cards){
  for(const card of cards){
    command(a,{kind:'force',card});
    command(a,{kind:'discard',card});
  }
}
function offers(s,r=available){
  const original=copy(s),out=[];
  r.options(s,(op,key,label,verb)=>out.push({op,key,label,verb,mode:null}));
  assert.deepEqual(s,original);
  assert(!/"(?:rng|deck|seed|latest|hand|discard|poker)":/.test(JSON.stringify(out)));
  return out;
}
function find(s,id,filter={},r=available){
  const c=offers(s,r).find(c=>c.key.id===id&&Object.keys(filter).every(k=>equal(filter[k],c.key[k])));
  assert(c,'Missing '+id+' '+JSON.stringify(filter));
  return c;
}
function refused(s,c,r=available){
  const before=copy(s),rows=[];
  assert.throws(()=>r.perform(s,c,rows));
  assert.deepEqual(s,before);assert.deepEqual(rows,[]);
}
function apply(s,c,r=available){
  const saved=JSON.parse(JSON.stringify(s)),rows=[],again=[];
  r.perform(s,c,rows);
  r.perform(saved,JSON.parse(JSON.stringify(c)),again);
  assert.deepEqual(saved,s);assert.deepEqual(again,rows);
  assert(rows.length);
  for(const a of Object.values(s.sheets))C.profile(a);
  return rows;
}
const choose=(s,id,filter,r)=>apply(s,find(s,id,filter,r),r);
const begin=s=>choose(s,'begin',{kind:'short'});
const hasStack=s=>offers(s).some(c=>c.key.id.startsWith('stack'));
const rank=(s,n)=>choose(s,'euchre-rank',{rank:n});

test('Stack offers exactly the legal rank subsets, including Back, once per seat alongside Hit Dice',()=>{
  const s=scene('mau',3,'blackjack',2),a=s.sheets.hero,b=s.sheets.ally;
  discard(a,32,33,34,35);discard(b,32,48);
  a.hp=1;s.members.hero.cardMenu={rank:8};
  const expected=C.shortRest(a,{cards:[32,35]}),other=copy(b.cards);
  begin(s);assert.equal(s.clock,3600);assert(!s.members.hero.cardMenu);
  const start=find(s,'stack-rank',{rank:'10'}),before=copy(s.sheets);
  refused(s,start,closed);
  apply(s,start);assert.equal(offers(s).length,16);
  const stale=find(s,'stack',{cards:[32,35]});
  assert.match(stale.label,/10♦ 10♠ · 1 use/);
  choose(s,'stack-back');assert.deepEqual(s.sheets,before);refused(s,stale);
  choose(s,'die');assert.equal(s.sheets.hero.hitDice,2);
  choose(s,'stack-rank',{rank:'10'});
  const c=find(s,'stack',{cards:[32,35]});
  for(const cards of [[32,32],[33,31],[35,32],[48],[]])refused(s,{...c,key:{...c.key,cards}});
  refused(s,{...c,key:{...c.key,owner:'ally'}});refused(s,{...c,label:'Free'});
  const [row]=apply(s,c);
  assert.deepEqual(row.audience,['hero']);assert.deepEqual(s.sheets.hero.cards,expected.cards);
  assert(!hasStack(s));refused(s,c);
  assert.deepEqual(s.sheets.ally.cards,other);
  choose(s,'finish');assert.equal(find(s,'stack').key.owner,'ally');
  assert.deepEqual(offers(s).filter(c=>c.key.id==='stack').map(c=>c.key.cards),[[32]]);
  choose(s,'finish');assert(!s.restChoices);assert.deepEqual(s.sheets.ally.cards,other);
  begin(s);assert(!hasStack(s));choose(s,'finish');
  choose(s,'stack',{cards:[32]});assert.equal(s.sheets.ally.cards.stacked,true);
  choose(s,'finish');assert.equal(s.clock,7200);
  E.tick(s,86400-s.clock-3600,[]);
  assert(s.sheets.hero.cards.stacked);
  begin(s);assert.equal(s.clock,86400);assert(hasStack(s));
  assert(!s.sheets.ally.cards.stacked);
});

test('King colors never mix, and level one or pending packs cannot spend Stack',()=>{
  const s=scene('blackjack',2);discard(s.sheets.hero,44,45,46,47);begin(s);
  assert.deepEqual(offers(s).filter(c=>c.key.id==='stack-rank').map(c=>c.key.rank),['Red Kings','Black Kings']);
  choose(s,'stack-rank',{rank:'Red Kings'});
  const c=find(s,'stack',{cards:[44,45]});
  refused(s,{...c,key:{...c.key,cards:[44,46]}});
  choose(s,'stack-back');choose(s,'stack-rank',{rank:'Black Kings'});
  choose(s,'stack',{cards:[46,47]});assert.deepEqual(s.sheets.hero.cards.discard,[44,45]);
  const low=scene('mau',1);discard(low.sheets.hero,32);begin(low);assert(!hasStack(low));
  const t=scene(),a=t.sheets.hero;
  command(a,{kind:'draw',count:1});command(a,{kind:'equivocate',card:a.cards.hand[0]});
  assert(!offers(t).some(c=>c.key.kind==='short'));
  command(a,{kind:'close'});begin(t);assert(!t.sheets.hero.cards.equivocated);
});

test('Poker leftovers and optional Stack resolve as one shuffle, including a declined Stack',()=>{
  const s=scene('poker'),a=s.sheets.hero;
  for(const card of [0,1,4,5])command(a,{kind:'force',card});
  command(a,{kind:'draw',count:1});
  command(a,{kind:'cast',poker:'two-pair',card:0,slot:0,second:4,secondSlot:0});
  assert.equal(a.cards.poker.length,3);
  for(const cards of [[],[4]]){
    const t=copy(s),expected=C.shortRest(a,{cards});
    begin(t);
    if(cards.length)choose(t,'stack',{cards});
    choose(t,'finish');
    assert.deepEqual(t.sheets.hero,expected);
    assert.deepEqual(t.sheets.hero.cards.poker,[]);
  }
});

test('Euchre is optional and cancellable before time starts, including a single eligible second seat',()=>{
  const s=scene('mau',3,'euchre'),original=copy(s);
  const open=find(s,'euchre');refused(s,open,closed);
  assert.deepEqual(offers(s,closed),[]);apply(s,open);
  const two=find(s,'euchre-rank',{rank:2});assert.equal(two.key.owner,'ally');
  refused(s,two,closed);
  for(const rank of [1,9,2.5])refused(s,{...two,key:{...two.key,rank}});
  refused(s,{...two,key:{...two.key,owner:'hero'}});
  apply(s,two);refused(s,two);rank(s,2);rank(s,6);
  assert.deepEqual(s.restChoices.ranks.ally,[6]);
  assert.deepEqual(s.sheets,original.sheets);assert.equal(s.clock,0);
  choose(s,'euchre-cancel');assert.deepEqual(s,original);
  choose(s,'begin',{kind:'long'});assert.equal(s.clock,28800);
  assert.deepEqual(s.sheets.ally,C.longRest(original.sheets.ally));
  assert(!s.sheets.ally.cardTemp);assert(!s.restChoices);
  assert(!offers(s).some(c=>c.key.kind==='long'));refused(s,open);
});

test('Euchre stores independent complete ranks, back edits, level scaling and one receipt per owner',()=>{
  const s=scene('euchre',3,'euchre',5);s.actor='ally';
  const original=copy(s.sheets);
  choose(s,'euchre');
  for(let n=8;n>=2;n--)rank(s,n);
  const next=find(s,'euchre-next');assert.match(next.label,/14 temp HP/);apply(s,next);
  rank(s,8);choose(s,'euchre-back');rank(s,3);refused(s,next);
  const high=[2,4,5,6,7,8];
  choose(s,'euchre-next',{ranks:high});rank(s,4);
  assert.deepEqual(s.sheets,original);assert.equal(s.clock,0);
  const done=find(s,'euchre-rest',{ranks:[4,8]});assert.match(done.label,/2 temp HP · Long rest · 8 hours/);
  refused(s,{...done,key:{...done.key,ranks:[2,3,4]}});refused(s,done,closed);
  const receipt=apply(s,done);
  assert.deepEqual(receipt.map(r=>r.audience),[['hero'],['ally']]);
  assert.deepEqual(s.sheets.hero,C.longRest(original.hero,undefined,{ranks:[4,8]}));
  assert.deepEqual(s.sheets.ally,C.longRest(original.ally,undefined,{ranks:high}));
  assert.equal(s.sheets.hero.cardTemp,2);assert.equal(s.sheets.ally.cardTemp,12);
  assert.equal(s.sheets.ally.cards.removed.length,24);assert.equal(s.clock,28800);
  assert.equal(s.lastLong,s.clock);assert(!s.restChoices);refused(s,done);
  E.tick(s,57600,[]);choose(s,'begin',{kind:'long'});
  for(const a of Object.values(s.sheets)){assert(!a.cardTemp);assert.deepEqual(a.cards.removed,[])}
});

test('closing an approved interval never pays out Stack, rank removals or temporary HP',()=>{
  const window=rest.forTests(E,s=>!!s.members.hero.light);
  for(const kind of ['short','long']){
    const s=scene('euchre');discard(s.sheets.hero,32);
    s.members.hero.light={kind:'torch',until:137};
    const original=copy(s.sheets);
    if(kind==='long'){
      choose(s,'euchre',{},window);choose(s,'euchre-rank',{rank:7},window);
    }
    const c=find(s,kind==='long'?'euchre-rest':'begin',{kind},window);
    const interrupted=apply(s,c,window).at(-1);
    assert.equal(interrupted.cause,'rest.interrupted');assert.equal(s.clock,137);
    assert.deepEqual(s.sheets,original);assert(!s.restChoices);assert(!s.lastLong);
    assert.deepEqual(offers(s,window),[]);refused(s,c,window);
  }
});

test('only a completed long rest mirrors class fatigue recovery and honors unrelated drain and exhaustion',()=>{
  const s=scene('mau',3);
  s.sheets.ally=K.actor({...K.defaults('pugilist'),name:'Vale'},'ally');
  const full=C.profile(s.sheets.hero).maxHp;
  K.setFatigue(s.sheets.hero,4);s.members.hero.exhaustion=4;
  s.members.hero.drain=1;s.sheets.hero.hp--;
  K.setFatigue(s.sheets.ally,1);s.members.ally.exhaustion=2;
  begin(s);choose(s,'finish');choose(s,'finish');
  assert.equal(s.members.hero.exhaustion,4);assert.equal(s.members.ally.exhaustion,2);
  choose(s,'begin',{kind:'long'});
  assert.equal(s.members.hero.exhaustion,3);assert.equal(s.sheets.hero.cardFatigue,3);
  assert.equal(s.sheets.hero.hp,full-1);assert.equal(s.sheets.ally.pugilist.exhaustion,0);
  assert.equal(s.members.ally.exhaustion,1);
});

test('Dig Deep lowering maximum HP does not imitate an incoming attack during a rest',()=>{
  const s=scene('mau',1);
  let a=K.actor(K.defaults('pugilist'),'hero');
  for(let level=2;level<=4;level++)a=G.apply(a,{level,picks:G.options(a,level).picks});
  a.pugilist.exhaustion=3;a.pugilist.deep=6;
  s.sheets.hero=a;s.members.hero.exhaustion=3;
  const max=C.profile(a).maxHp;
  const rows=begin(s);
  assert(!rows.some(x=>x.cause==='rest.interrupted'));
  assert.equal(s.sheets.hero.hp,Math.floor(max/2));
  assert.equal(s.members.hero.exhaustion,4);
  assert(s.restChoices);
});
