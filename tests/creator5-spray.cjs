'use strict';
// C.3.1 · Reuse the actual approved field and susceptibility data without
// retaining room keys or positions. The public test chooses its own seats.
const assert=require('node:assert/strict'),{isDeepStrictEqual:same}=require('node:util');
const get=n=>require('../campaign/'+n+'.cjs');
const K=get('game-runtime').Characters.house43.creator,E=get('dm-house-events43');
const P=get('encounter-placement'),B=get('dm-house-battle43'),T=get('encounter-turns'),F=get('field-casting');
const {x}=get('combat-space').read(),facts=get('dm-house-sources43').perception(x.profiles);
const row=P.inventory().find(r=>r.id==='pack'&&!r.reason),{slot,id,place}=row;
const p={...x.profiles.profiles[id],...facts[id]};
const cold=s=>JSON.parse(JSON.stringify(s)),spray='color-spray';
function build(cls,k){
 const d=K.adjust({...K.defaults(cls),origin:'Elf',picks:cls==='wizard'?
   {'class-book':[spray],'class-prepared':[spray]}:{'class-known':[spray]}});
 const b={...K.defaults('fighter'),name:'Pip'},partyBuild=k==='hero'?K.party(d,b):K.party(b,d);
 return {play:'e'.repeat(32),seed:17,partyBuild};
}
function setup(cls,k){return encounter(E.start(x,build(cls,k)),k)}
function encounter(s,k){
 s.actor=k;
 Object.assign(s.members[k],{place,position:row.doors[0]||row.cells[0],seen:[place],visited:[place]});
 const f=s.fight={id,slot,place,party:[k],hp:Array(p.count).fill(p.hp),returnable:true};
 assert(P.begin(s,f,p));B.create(s,f,p);f.index=f.order.indexOf(k);
 return s;
}
function plans(s,profile=p){
 const result=[];
 B.options(s,profile,(_,cmd,label)=>{
   if(cmd.spell===spray){
     assert(label.includes('6d10')&&label.includes('Slot 1'));
     result.push(cmd);
   }
 });
 return result;
}
function apply(s,cmd){
 const state=cold(s),rows=[];
 B.advance(state,state.fight,p,cold(cmd),rows);
 return {state,rows};
}
const only=process.argv[2];
let cases=0,negatives=0;
if(!only||only==='--field')for(const cls of ['wizard','sorcerer'])for(const k of ['hero','ally']){
 const s=setup(cls,k),before=cold(s),t=k==='hero'?'ally':'hero';
 const [cmd]=plans(s);
 assert(cmd&&cmd.key===k&&cmd.aim.slot===1);
 assert(same(before,s));
 const {state,rows}=apply(s,cmd);
 assert(same({state,rows},apply(cold(s),cmd)));
 const f=state.fight,a=state.sheets[k],effect=rows.find(r=>r.cause==='battle.field.'+spray);
 assert(same(state.sheets[t],s.sheets[t]));
 assert.equal(a.slots[0],1);assert(f.used&&f.actionSpell);assert.equal(state.dice,s.dice+6);
 assert(same(f.hp,s.fight.hp));assert.equal(effect.data.actor,k);
 assert.equal(effect.data.sum,effect.data.dice.reduce((n,x)=>n+x,0));
 assert(effect.data.dice.length===6&&effect.data.dice.every(n=>n>=1&&n<=10));
 const mark=f.sprays?.[0];assert(mark?.caster===k&&mark.hits.length===1);
 const target=mark.hits[0];assert(T.observes(s,p,target,k));assert(!T.observes(state,p,target,k));
 assert.equal(mark.through,f.round+1);
 assert.throws(()=>apply(state,cmd));assert(!plans(state).length);negatives++;
 const changed={...cmd,aim:{...cmd.aim,slot:2}};
 assert.throws(()=>apply(s,changed));negatives++;
 assert.throws(()=>apply(s,{...cmd,key:t}));negatives++;
 // The spell lasts through this caster's following turn, even after
 // initiative wraps or the other member ends their turn first.
 const cursor=cold(f);
 F.expire(cursor,k);assert(T.blinded(cursor,target));
 cursor.round++;cursor.index=1;F.expire(cursor,t);assert(T.blinded(cursor,target));
 F.expire(cursor,k);assert(!T.blinded(cursor,target)&&!cursor.sprays);
 const endLast=cold(f);endLast.index=0;endLast.round++;F.expire(endLast,k);
 assert(T.blinded(endLast,target));endLast.round++;F.expire(endLast,k);assert(!endLast.sprays);
 for(const change of [
   v=>v.sheets[k].slots[0]=0,v=>v.fight.bonusSpell=true,v=>v.members[k].silenced=true,
   v=>v.members[k].spentGrant=v.sheets[k].inventory.find(i=>i.type==='components').id,
   v=>v.fight.effects[T.foeId(target)]={hiddenFrom:[k]},
   v=>{v.members[t].place=place;v.members[t].position=v.fight.origins[target]}
 ]){
   const v=cold(s);change(v);
   assert(!plans(v).length);assert.throws(()=>apply(v,cmd));negatives++;
 }
 for(const blindImmune of [true,undefined]){
   const q={...p,blindImmune};
   assert(!plans(s,q).length);
   assert.throws(()=>B.advance(s,s.fight,q,cmd,[]));negatives++;
 }
 assert(same(before,s));cases++;
}
if(cases)console.log('PASS '+cases+' earned casts and serialized comparisons, '+negatives+' negative cases, no friendly fire, own payment, sight and expiry.');
if(!only||only==='--threat'){
 const s=setup('wizard','hero'),[cmd]=plans(s),k=s.actor;
 const target=s.fight.hp.findIndex((_,i)=>same(P.pos(s.fight.origins[i]),cmd.aim.cell));
 assert(target>=0&&T.feet(s,k,target)===5);
 // Only one adjacent opponent. No other witness can suppress a shot.
 s.fight.hp=s.fight.hp.map((hp,i)=>target===i?hp:0);
 const sleeping=cold(s);
 sleeping.fight.sleep={[target]:s.clock+60};
 assert.equal(plans(sleeping).length,0);
 const lit=cold(s);
 lit.members.hero.light={kind:'torch',until:s.clock+60};
 assert(!plans(lit).length);assert.throws(()=>apply(lit,cmd));
 lit.members.hero.light.kind='magic';assert(plans(lit).length);
 const {state}=apply(s,cmd);
 assert(T.disadvantaged(s,k,target));
 assert(!T.disadvantaged(state,k,target));
 assert(T.visible(state,k,target)&&!T.observes(state,p,target,k));
 assert(!plans(state).length);
 const f=state.fight;
 f.round++;f.index=1;
 F.expire(f,k);
 assert(T.disadvantaged(state,k,target)&&T.observes(state,p,target,k));
 console.log('PASS sleeping refusal, close-range threat suspended only for the blinded opponent and restored on expiry.');
}
if(!only||only==='--pool'){
 // A disposable seat on unoccupied measured ground, keeping the real
 // footprints. The journal's six d10 give a pool of 19 on seed 11.
 const s=setup('wizard','hero'),f=s.fight,g=P.grid(f,s,'hero'),cast=get('game-runtime').CreatorCasting43;
 s.seed=11;
 let pair,cmd;
 find:for(const at of row.cells){
  const a=P.pos(at);
  if(!g.fits(a,1,f.origins.map(o=>P.pos(o))))continue;
  for(const [x,y] of [[0,1],[0,-1],[1,0],[-1,0]]){
   const cell={q:a.q+x,r:a.r+y};
   if(!g.walkable(cell))continue;
   const targets=f.origins.flatMap((o,i)=>cast.areaCell(g,{units:{}},a,{action:'burning-hands',cell},P.pos(o))?[i]:[]);
   if(targets.length!==2)continue;
   s.members.hero.position=at;
   if(!targets.every(i=>T.visible(s,'hero',i)&&T.observes(s,p,i,'hero')))continue;
   cmd=plans(s).find(c=>same(c.aim.cell,cell));
   if(cmd){pair=targets;break find}
  }
 }
 assert(cmd,'measured cone with two observers');
 const [i,j]=pair;
 for(const [x,y,want] of [[22,22,[]],[19,8,[j]],[10,10,[i]],[11,8,[j,i]]]){
  f.hp[i]=x;f.hp[j]=y;
  const {state,rows}=apply(s,cmd),event=rows.find(r=>r.cause==='battle.field.'+spray);
  assert.equal(event.data.sum,19);
  assert.equal(event.data.count,want.length);
  assert.deepEqual(state.fight.sprays?.[0].hits||[],want);
  assert(state.fight.used&&state.sheets.hero.slots[0]===1&&same(state.fight.hp,f.hp));
 }
 console.log('PASS insufficient pool, ascending HP, stable ties, exact depletion and payment on a miss.');
}
if(!only||only==='--reader'){
 // Inject only the initial field and turn in this isolated process. The
 // remaining commands, owner, payment, confirmation and replay are real.
 const original=E.start;
 try{
  const a=get('dm-house43').open(),b=get('dm-house43').open();
  for(const k of ['hero','ally']){
   E.start=(source,input)=>encounter(original(source,input),k);
   const input=build(k==='hero'?'wizard':'sorcerer',k);
   const start=a.start(input);
   const request=(reader,state,test)=>{
    const action=reader.scene(state).actions.find(test);
    assert(action,'reader action missing');
    assert(reader.view(state).actions.some(q=>q.id===action.id),'projected control missing');
    return {id:action.id,head:reader.head(state)};
   };
   const pick=(reader,state,test)=>reader.choose(state,request(reader,state,test));
   const select=o=>o.target?.spell===spray,confirm=o=>o.op==='confirm';
   const quote=pick(a,start,select);
   assert(quote.play.pending&&same(quote.play.sheets,start.play.sheets)&&quote.play.dice===start.play.dice);
   const cancel=pick(a,quote,o=>o.op==='cancel');
   assert(!cancel.play.pending&&same(cancel.play.sheets,start.play.sheets));
   const pending=pick(a,cancel,select);
   const command=request(a,pending,confirm),baseline=a.choose(pending,command);
   const resumed=b.restore(cold(pending),a.head(pending)),paid=b.choose(resumed,command);
   assert(same(baseline.play,paid.play)&&a.head(baseline)===b.head(paid));
   assert(paid.play.sheets[k].slots[0]===1&&paid.play.fight.sprays[0].caster===k);
   assert.throws(()=>b.choose(paid,command));
   const fresh=b.restore(cold(baseline),a.head(baseline));
   assert(same(a.view(baseline),b.view(fresh)));
  }
  console.log('PASS two reader projections, uncharged cancellation, committed cast, pending and paid restore, stale refusal.');
 }finally{E.start=original}
}
