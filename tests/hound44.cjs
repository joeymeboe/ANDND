// Public square encounter and disposable class drafts only.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Characters:C,Square:S,Area,createTactics,Hound44}=require('../campaign/game-runtime.cjs');
const L=require('../campaign/dm-house-lifecycle43.cjs');
const K=C.creator2,G=C.growth,copy=structuredClone,eq=assert.deepStrictEqual;
const base={...require('../campaign/square.json'),startLevel:1,rest:true};
const restored=x=>Area.parse(Area.canonical(x));
const point=(q,r)=>({q,r});
const at=(q,r)=>({cell:point(q,r)});
const target={target:'guardian'};
const act=(action,args={})=>({kind:'act',aim:{action,...args}});
function board({seed=1832,foe=[2,3],pair=false,level=3,quiet=[],first='pugilist',modify,plan}={}){
  const doc=copy(base);doc.encounter.at=foe;
  if(quiet.length)doc.floors[0].silence=quiet;
  modify?.(doc);
  const s=require('./class-board54.cjs').actors(doc,seed,first,K.party(K.defaults(first),{...K.defaults(pair?'pugilist':'rogue'),name:'Pip'}));
  for(const k of s.members)if(s.actors[k].cls==='pugilist'){
    for(let i=2;i<=level;i++){
      const a=s.actors[k];
      s.actors[k]=G.apply(a,{level:i,picks:G.options(a,i,{'growth-subclass':['dog-and-hound']}).picks});
    }
  }
  const M=S.map(doc).adapter(s);
  if(plan)M.ai=plan(M);
  const T=createTactics(M);
  let b=T.create(s,s.floor);
  eq(T.create(restored(s),s.floor,null,restored(b.rolls)),b);
  T.validate(restored(b),s);
  function step(intent){
    const owner=T.owner(b),before=copy(b),after=T.step(b,owner,intent);
    eq(before,b);
    // Restore before every decision using the same sorted JSON and exact
    // per-command dice as the desktop journal. No session is opened.
    const tape=restored(after.rolls.slice(b.rolls.length));
    eq(T.step(restored(b),owner,restored(intent),tape),after);
    b=after;
    for(const k of s.members)L.sync(s.actors[k],b.units[k]);
    if(!b.result)T.validate(restored(b),restored(s));
    return b;
  }
  const choose=(action,args)=>step(act(action,args));
  const deny=(action,args)=>assert.throws(()=>T.step(b,T.owner(b),act(action,args)));
  const peek=(action,args)=>T.preview(b,{action,...args});
  const cycle=()=>{choose('end');choose('end');return step({kind:'auto'})};
  return {M,T,s,get b(){return b},step,choose,deny,peek,cycle};
}

const dog=g=>g.b.units.hero.hound;
const actor=g=>g.b.units.hero;
const health=g=>actor(g).pugilist.hound;
const wolf=g=>g.b.units.guardian;
const pos=u=>point(u.q,u.r);
const count=(b,kind)=>b.rolls.filter(r=>r.kind===kind).length;
function offers(g){
  const rows=[];
  require('../campaign/dm-house-board43.cjs').project({party:g.s.members,board:g.b},g.s.actors,g.M,g.T,
    (_,i,label)=>rows.push({aim:i.aim,label}));
  return rows;
}
test('square tokens track both owners, never creating extra seats, orders or save members',()=>{
  const g=board({pair:true});
  eq(Object.keys(g.b.units),['hero','ally','guardian']);
  eq(g.b.order,['hero','ally','guardian']);
  eq(Hound44.tokens(g.b).map(t=>[t.id,t.owner,t.hp,t.q,t.r]),[
    ['hound-hero','hero',11,2,4],['hound-ally','ally',11,3,4]]);
  g.deny('move',at(2,4));g.deny('hound-move',at(3,4));
  assert.throws(()=>g.T.step(g.b,'ally',act('pug-hound-dash')));
  g.choose('pug-hound-help',target);
  g.choose('end');g.choose('pug-hound-attack',target);
  eq(dog(g).help,null);
  eq(g.b.rolls.filter(r=>r.kind==='hound-attack').map(r=>r.actorId),['ally','ally']);
  assert(!Object.hasOwn(g.s.actors.ally,'hound'));
  const solo=board({first:'rogue',pair:true});
  eq(Hound44.tokens(solo.b).map(p=>p.owner),['ally']);
  solo.deny('hound-move',at(3,3));solo.choose('end');solo.choose('pug-hound-attack',target);
  eq(solo.b.rolls[3].actorId,'ally');
  const level5=board({level:5});
  const [pet]=Hound44.tokens(level5.b);
  eq([pet.maxHp,pet.profile.ac],[22,16]);
  level5.choose('pug-hound-attack',target);
  eq(wolf(level5).hp,28);
});
test('no inferred spawn behind a blocked corner or on an occupied start, no silent orders',()=>{
  const closed=board({modify:d=>{
    d.floors[0].rows[4]='.##...';d.floors[0].rows[5]='.#....';
  }});
  eq(dog(closed),null);eq(Hound44.tokens(closed.b),[]);
  eq(health(closed).hp,11);
  closed.deny('hound-move',at(3,4));closed.deny('pug-hound-dodge');
  const occupied=board({foe:[2,4]});
  eq(pos(dog(occupied)),point(1,5));
  for(const quiet of [[[2,4]],[[2,5]]]){
    const g=board({quiet});
    g.deny('pug-hound-attack',target);g.deny('pug-hound-dodge');
    assert(!g.T.actions(g.b).some(a=>a.id.startsWith('pug-hound-')));
  }
  const plain=board({first:'rogue'});
  assert(!Object.hasOwn(actor(plain),'hound'));
  eq(Hound44.tokens(plain.b),[]);
  const startled=board({pair:true,modify:d=>d.encounter.surprised=['ally']});
  eq(startled.b.units.ally.hound.reaction,false);
});
test('movement uses real paths and terrain, with independent cost and reversible confirmation',()=>{
  const g=board();
  for(const cell of [[1,4],[2,5],[3,5],[2,3],[2,4],[-1,4]])g.deny('hound-move',at(...cell));
  const detour=g.peek('hound-move',at(1,3));
  assert(detour.path.length>1);
  let from=dog(g);
  for(const to of detour.path){assert(g.M.neighbors(from).some(p=>p.q===to.q&&p.r===to.r));from=to}
  const previews=offers(g);
  const move=previews.find(r=>r.aim.action==='hound-move'&&r.aim.cell.q===3&&r.aim.cell.r===3);
  assert.match(move.label,/Move hound.*10 ft/);
  assert.match(previews.find(r=>r.aim.action==='pug-hound-attack').label,/Bonus action/);
  assert(!previews.some(r=>r.aim.action==='move'&&r.aim.cell.q===2&&r.aim.cell.r===4));
  const before=copy(actor(g));
  g.step({kind:'aim',aim:move.aim});eq(g.b.aim.path,[point(3,3)]);
  g.step({kind:'cancel'});eq(actor(g),before);
  g.step({kind:'aim',aim:move.aim});g.step({kind:'confirm'});
  eq(pos(dog(g)),point(3,3));eq(dog(g).move,30);
  eq([actor(g).action,actor(g).bonus,actor(g).move],[true,true,before.move]);
  g.choose('pug-hound-dash');
  eq([dog(g).move,actor(g).move,actor(g).bonus],[70,before.move,false]);
  g.deny('pug-hound-dodge');g.deny('pug-hound-dash');
  g.choose('hound-move',at(2,4));eq(dog(g).move,65);
});
test('Bite checks reach, rolls with its owner and cannot be ordered twice for one bonus action',()=>{
  const far=board({foe:[3,1]});
  far.deny('pug-hound-attack',target);far.deny('pug-hound-help',target);
  far.choose('hound-move',at(3,2));far.choose('pug-hound-attack',target);
  const g=board();
  const moxie=actor(g).resources.moxie;
  g.deny('pug-hound-attack',{target:'hero'});
  g.choose('pug-hound-attack',target);
  eq(g.b.rolls.slice(3).map(r=>[r.actorId,r.kind,r.sides]),[
    ['hero','hound-attack',20],['hero','hound-bite',4],['hero','hound-bite',4],['guardian','hound-knockdown',20]]);
  eq([wolf(g).hp,wolf(g).prone],[29,true]);
  eq([actor(g).bonus,actor(g).action,actor(g).resources.moxie],[false,true,moxie]);
  g.deny('pug-hound-attack',target);
});
test('Help expires on use or at the next owner turn, and the nearby hound qualifies a rogue for Sneak Attack',()=>{
  for(const help of [true,false]){
    const g=board();
    if(help)g.choose('pug-hound-help',target);
    g.choose('end');g.choose('move',at(3,4));
    eq(g.peek('strike',target).sneak,1);
    g.choose('strike',target);
    eq(count(g.b,'attack'),help?2:1);eq(dog(g).help,null);
  }
  const g=board();
  g.choose('pug-hound-help',target);g.cycle();eq(dog(g).help,null);
});
test('Moxie shares temporary HP and Dash and supports the three orders of delegated strikes',()=>{
  const brace=board();
  brace.choose('pug-brace');
  eq(health(brace).tempHp,actor(brace).pugilist.tempHp);assert(health(brace).tempHp>0);
  eq(brace.s.actors.hero.pugilist.hound,health(brace));
  const dash=board();
  dash.choose('pug-dash');eq([actor(dash).move,dog(dash).move,actor(dash).resources.moxie],[60,80,1]);
  for(const order of ['first','second','both']){
    const g=board(),action='pug-one-two-'+order,targets={targets:['guardian','guardian']};
    g.deny(action,targets);
    g.choose('move',at(3,4));g.choose('strike',target);
    g.choose(action,targets);
    const dice=g.b.rolls.filter(r=>r.command===g.b.sequence).map(r=>r.kind);
    eq(dice.filter(k=>k==='hound-attack').length,order==='both'?4:2);
    eq(dice[0],order==='second'?'attack':'hound-attack');
    eq([actor(g).bonus,actor(g).resources.moxie],[false,1]);
    g.deny(action,targets);
  }
});
test('enemy AI reaches the hound, respects its Dodge, then releases its square on death',()=>{
  const dodge=board();
  dodge.choose('pug-hound-dodge');dodge.cycle();
  eq(count(dodge.b,'attack'),2);eq(health(dodge).hp,11);eq(dog(dodge).dodge,false);
  const stand=board();
  stand.cycle();eq([health(stand).hp,dog(stand).prone],[2,true]);
  eq(stand.peek('hound-move',at(3,4)).cost,25);
  stand.choose('hound-stand');eq([dog(stand).move,dog(stand).prone],[20,false]);
  stand.choose('hound-move',at(3,4));eq(dog(stand).move,15);
  const g=board();
  g.cycle();g.cycle();
  eq(dog(g),null);eq(health(g).hp,0);eq(Hound44.tokens(g.b),[]);
  eq(g.s.actors.hero.pugilist.hound.hp,0);
  g.deny('pug-hound-help',target);
  eq(g.peek('move',at(2,4)).reason,'');
  const again=g.T.create(g.s,g.s.floor);
  eq(Hound44.tokens(again),[]);
  const armor=board({modify:d=>d.encounter.template='animated-armor'});
  armor.cycle();eq(count(armor.b,'attack'),2);
});
test('enemy opportunity attacks interrupt movement before crossing, never ending on a second hound',()=>{
  const g=board();
  assert(g.peek('hound-move',at(4,4)).risk);
  g.choose('hound-move',at(4,4));
  eq(pos(dog(g)),point(3,4));eq([dog(g).prone,health(g).hp,wolf(g).reaction],[true,2,false]);
  const pair=board({pair:true});
  pair.choose('hound-move',at(4,4));
  eq(pos(dog(pair)),point(2,4));eq(pos(pair.b.units.ally.hound),point(3,4));
  const safe=board();
  safe.choose('pug-hound-disengage');
  eq(safe.peek('hound-move',at(4,4)).risk,false);
  safe.choose('hound-move',at(4,4));
  eq(pos(dog(safe)),point(4,4));eq([health(safe).hp,wolf(safe).reaction],[11,true]);
});
test('an enemy voluntarily leaving reach can draw a hound reaction even after a paid command',()=>{
  // The default wolf attacks a reachable foe. Override only its chosen
  // destination for one turn, checking the actual passable edge first.
  const g=board({plan:M=>(b,id)=>{
    const to=point(2,2);
    assert(M.neighbors(b.units[id]).some(p=>p.q===to.q&&p.r===to.r));
    eq(M.stepCost(b,id,to),5);
    return {path:[to],target:null,memory:null};
  }});
  g.choose('pug-hound-dodge');g.cycle();
  eq(count(g.b,'hound-attack'),1);
  eq([wolf(g).hp,wolf(g).prone],[29,true]);eq(pos(wolf(g)),point(2,3));
});
test('restores reject copied pets, impossible balances and cells, and forged dice',()=>{
  const g=board();
  for(const change of [
    b=>b.units.ally.hound=copy(dog(g)),
    b=>b.units.hero.hound.move=85,
    b=>b.units.hero.hound.help='hero',
    b=>b.units.hero.hound.owner='ally',
    b=>b.units.hero.hound.dodge=true,
    b=>b.units.hero.hound.q=1,
    b=>b.units.hero.hound.r=3,
    b=>b.units.hero.pugilist.hound.hp=0
  ]){
    const fake=copy(g.b);change(fake);
    assert.throws(()=>g.T.validate(fake,g.s));
  }
  const prior=copy(g.b);
  g.choose('pug-hound-attack',target);
  const wrong=copy(g.b.rolls.slice(prior.rolls.length));
  wrong[0].actorId='ally';
  assert.throws(()=>g.T.step(prior,'hero',act('pug-hound-attack',target),wrong));
});
