// Deterministic public encounter. No production map, saves or external services.
'use strict';
const assert=require('node:assert/strict'),eq=assert.deepEqual,copy=structuredClone;
const {Characters:C,TarocchiDeck44:D,ExpandedClasses44:X,Square:S,createTactics}=require('../campaign/game-runtime.cjs');
const {project}=require('../campaign/dm-house-board43.cjs');
const K=C.creator2,G=C.growth,source=require('../campaign/square.json');
let replayed=0,denied=0;
const sorted=x=>JSON.parse(JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v));
function make(seed,pack=15,{known=['magic-missile','cure-wounds'],encounter={},other=false,dragon=false,level=3,hp,reach,quiet}={}){
  const doc={...source,startLevel:1,rest:true,encounter:{...source.encounter,at:[2,4],...encounter}};
  if(reach){
    const yard={...source.floors[0],rows:Array(6).fill('.'.repeat(16)),links:[]};
    if(quiet)yard.silence=[[0,5]];
    doc.floors=[yard];doc.start={hero:[0,5],ally:[reach,5]};doc.encounter.at=[reach,4];
    delete doc.item;
  }
  const d=K.defaults('tarocchi');
  d.picks['class-known']=known;
  const ally={...K.defaults(other?'tarocchi':'fighter'),name:'Nova'};
  if(dragon){
    ally.origin='Dragonborn';
    ally.picks['origin-ancestry']=['Red'];
    delete ally.picks['origin-language'];
  }
  const s=require('./class-board54.cjs').actors(doc,seed,d.cls,K.party(d,ally));
  for(const id of s.members){
    let a=s.actors[id];
    if(a.cls!=='tarocchi')continue;
    for(let i=2;i<=level;i++){
      const opts=i===3?{'growth-subclass':['poker']}:{};
      a=G.apply(a,{level:i,picks:G.options(a,i,opts).picks});
    }
    s.actors[id]=a;a.hp--;
    a.cards=D.step(D.create(id==='ally'?123:pack,id),X.profile(C.profile(a)),{kind:'draw'}).state;
  }
  const grid=S.map(doc).adapter(s),T=createTactics(grid),b=T.create(s,s.floor,{guardian:hp});
  T.validate(b,s);
  return {s,b,T,grid};
}
function validate({s,b,T}){
  const t=copy(s);
  for(const id of s.members){
    const a=t.actors[id],u=b.units[id];
    K.syncAmmo(a,u);K.syncLoadout(a,u);K.syncClass(a,u);
    for(const k of ['hp','dead','slots','potions','wind','surge'])a[k]=u[k];
    if(u.resources)a.resources={...u.resources};
    t.positions[id]={q:u.q,r:u.r};
  }
  T.validate(b,t);
}
function move(f,intent){
  const {b,T}=f,owner=T.owner(b),before=copy(b);
  f.b=T.step(b,owner,intent);eq(b,before);
  const tape=f.b.rolls.slice(b.rolls.length);
  eq(T.step(sorted(b),owner,sorted(intent),copy(tape)),f.b);
  if(!f.b.result)validate(f);
  replayed++;
  return f.b;
}
function act(f,action,args={}){return move(f,{kind:'act',aim:{action,...args}})}
function reject(f,intent,owner=f.T.owner(f.b)){
  const old=copy(f.b);
  assert.throws(()=>f.T.step(f.b,owner,intent));
  eq(f.b,old);denied++;
}
function tamper(f,fn){
  const b=copy(f.b);fn(b);
  assert.throws(()=>validate({...f,b}));denied++;
}
function projected({s,b,T,grid}){
  const rows=[];
  project({party:s.members,board:b},s.actors,grid,T,(op,intent,label,verb)=>{
    eq([op,verb],['board','tactic']);rows.push({intent,label});
  });
  return rows;
}
function reaction(f,id){
  const rows=projected(f);
  eq(rows,f.T.pokerOptions(f.b));
  const cast=rows.find(r=>r.intent.aim?.action===id);
  assert(cast&&cast.label.includes('Reaction'),'Missing '+id);
  return cast.intent;
}
const auto={kind:'auto'},decline={kind:'react',accept:false};
function endRound(f){
  act(f,'end');
  while(!f.b.result&&f.b.active!=='hero'){
    if(f.b.active==='guardian'||!f.b.units[f.b.active].hp)move(f,auto);
    else act(f,'end');
  }
}
function select(f,mode='haste'){
  act(f,'card-ready-34');act(f,'card-flush-'+mode);
}
function flush(seed,mode,template='dire-wolf'){
  const f=make(seed,42,{encounter:{template}});
  select(f,mode);
  if(mode==='haste')act(f,'cure-wounds',{slot:1,target:'hero'});
  else act(f,'magic-missile',{slot:1,targets:['guardian']});
  return f;
}
// Three of a Kind retains the exact strike, prompts only one party member
// at a time and pays through the pack, never the normal turn or a slot.
{
  const f=make(1),before=copy(f.b.units.hero),hp=f.b.units.ally.hp;
  move(f,auto);
  eq([f.b.pending.kind,f.b.pending.protectedId,f.T.owner(f.b)],['poker-three','ally','hero']);
  eq(f.b.units.ally.hp,hp);
  const cast=reaction(f,'magic-missile');
  eq(cast.aim.slot,2);
  reject(f,{...cast,card:0});
  reject(f,{...cast,aim:{...cast.aim,targets:['ally']}});
  reject(f,{...cast,aim:{...cast.aim,slot:3}});
  reject(f,{...cast,aim:{action:'shield',slot:2}});
  reject(f,{...decline,card:cast.card});
  reject(f,cast,'ally');
  tamper(f,b=>b.pending.hit.total++);
  tamper(f,b=>b.pending.actorId='ally');
  tamper(f,b=>b.sequence+=3);
  tamper(f,b=>b.units.hero.reaction=false);
  tamper(f,b=>b.continuation.target='hero');
  const pass={...f,b:copy(f.b)};
  move(pass,decline);
  eq(pass.b.units.hero.cards,before.cards);
  assert(pass.b.units.hero.reaction&&pass.b.units.ally.hp<hp);
  move(f,cast);
  const a=f.b.units.hero;
  eq([a.cards.hand.length,a.cards.discard.length,a.cards.poker.length],[0,2,3]);
  eq([a.action,a.bonus,a.reaction,a.slots],[before.action,before.bonus,false,before.slots]);
  eq(f.b.rolls.filter(d=>d.kind==='attack').length,1);
  assert(f.b.units.ally.hp<hp&&f.b.units.guardian.hp<37);
  reject(f,cast);
}
{
  const f=make(1,15,{other:true});
  move(f,auto);
  const first=f.T.owner(f.b),second=first==='hero'?'ally':'hero';
  move(f,decline);eq(f.T.owner(f.b),second);
  move(f,reaction(f,'light'));
  assert(f.b.units[first].cards.hand.length===5&&f.b.units[second].cards.hand.length===0);
}
{
  const edge=make(1,15,{reach:12});
  move(edge,auto);
  eq(edge.b.pending.protectedId,'ally');
  assert(edge.T.pokerOptions(edge.b).some(v=>v.intent.aim?.action==='magic-missile'));
  assert(!edge.T.pokerOptions(edge.b).some(v=>v.intent.aim?.action==='shocking-grasp'));
  const teleport=reaction(edge,'misty-step');
  reject(edge,{...teleport,aim:{...teleport.aim,cell:{q:7,r:5}}});
  move(edge,{...teleport,aim:{...teleport.aim,cell:{q:6,r:5}}});
  eq(edge.b.units.hero.q,6);
  for(const config of [{reach:13},{reach:12,quiet:true}]){
    const f=make(1,15,config);
    move(f,auto);
    assert(!f.b.pending&&f.b.units.ally.hp<f.s.actors.ally.hp);
  }
}
{
  const f=make(1,15,{known:['magic-missile','shield'],encounter:{at:[1,5]}});
  move(f,auto);eq(f.b.pending.kind,'shield');
  const other={...f,b:copy(f.b)};
  move(other,{kind:'react',accept:true});
  assert(!other.b.pending&&other.b.units.hero.cards.hand.length===4);
  move(f,decline);
  eq(f.b.pending.protectedId,'hero');
  move(f,reaction(f,'shocking-grasp'));
  assert(f.b.units.hero.cards.poker.length===3);
}
{
  const f=make(705);
  act(f,'move',{cell:{q:0,r:5}});
  eq(f.b.continuation.stage,'walk');
  const cast=reaction(f,'misty-step');
  reject(f,{...cast,aim:{...cast.aim,cell:{q:1,r:4}}});
  move(f,cast);
  const a=f.b.units.hero;
  eq([a.q,a.r,a.reaction,a.action,a.bonus,a.levelCast],
    [cast.aim.cell.q,cast.aim.cell.r,false,true,true,true]);
  assert(!f.b.continuation);
}
{
  const miss=make(9);
  move(miss,auto);assert(!miss.b.pending);
  const short=make(1,42);
  move(short,auto);assert(!short.b.pending);
  const f=make(1,15,{hp:1});
  move(f,auto);move(f,reaction(f,'magic-missile'));
  eq(f.b.result,'victory');eq(f.b.units.guardian.hp,0);
  assert(f.b.rolls.some(d=>d.kind==='bite'));
}
{
  const f=make(1,15,{known:['magic-missile','thunderwave'],encounter:{at:[1,5]}});
  move(f,auto);move(f,reaction(f,'thunderwave'));
  eq(f.b.units.guardian.q,0);
  const g=make(1,1037,{level:5});
  move(g,auto);
  const cast=reaction(g,'fireball');
  reject(g,{...cast,aim:{...cast.aim,cell:{q:2,r:5}}});
  move(g,cast);
  assert(g.b.rolls.some(d=>d.kind==='fireball'));
}
// Flush confers one restricted action, an increased movement budget and
// defense, then one whole turn of recovery after the caster's next turn.
{
  const f=flush(230,'haste'),a=f.b.units.hero;
  eq([a.action,a.move,f.T.ac(a),a.cards.poker.length],[false,60,a.profile.ac+2,3]);
  assert(projected(f).some(r=>r.intent.aim?.action==='poker-strike'&&r.label.includes('Haste action')));
  tamper(f,b=>b.units.hero.pokerTime.until+=2);
  tamper(f,b=>b.units.hero.pokerTime.caster='ally');
  tamper(f,b=>b.units.hero.pokerTime.mode='slow');
  tamper(f,b=>b.units.hero.pokerTime.spent++);
  tamper(f,b=>b.units.hero.pokerTime.pile--);
  const dash={...f,b:copy(f.b)};
  act(dash,'poker-dash');eq(dash.b.units.hero.move,120);
  reject(dash,{kind:'act',aim:{action:'poker-disengage'}});
  act(f,'poker-strike',{target:'guardian'});
  eq(f.b.units.hero.ammo.bolts,19);
  reject(f,{kind:'act',aim:{action:'poker-strike',target:'guardian'}});
  endRound(f);
  eq([f.b.round,f.b.units.hero.pokerTime.extra],[2,true]);
  act(f,'poker-disengage');
  assert(f.b.units.hero.action&&f.b.units.hero.disengaged);
  endRound(f);
  assert(f.b.units.hero.pokerRest);
  eq([f.b.units.hero.move,f.T.ac(f.b.units.hero)],[0,a.profile.ac]);
  eq(f.T.actions(f.b).map(x=>x.id),['end']);
  reject(f,{kind:'act',aim:{action:'dash'}});
  act(f,'end');assert(!f.b.units.hero.pokerRest);
}
// A failed initial save affects move, reactions, AC and attack count.
// Verify both an end-of-turn save and expiration at the caster's boundary.
{
  const f=flush(705,'slow','animated-armor');
  const a=f.b.units.guardian;
  eq([a.reaction,f.T.ac(a)],[false,16]);
  tamper(f,b=>b.units.guardian.reaction=true);
  act(f,'end');eq(f.b.units.guardian.move,12);
  move(f,auto);
  eq(f.b.rolls.filter(d=>d.kind==='attack').length,1);
  eq(f.b.rolls.filter(d=>d.kind==='wis').length,2);
  assert(f.b.units.guardian.pokerTime);
  act(f,'end');act(f,'end');
  const w=f.b.units.guardian;
  eq([w.pokerTime,w.reaction,f.T.ac(w),w.move],[undefined,true,18,25]);
  const g=flush(1655,'slow');endRound(g);
  assert(!g.b.units.guardian.pokerTime);
  eq(g.b.rolls.filter(d=>d.kind==='wis').length,2);
  const h=flush(230,'slow');
  assert(!h.b.units.guardian.pokerTime&&h.b.units.guardian.reaction);
}
{
  const f=make(230,42,{encounter:{template:'rune-armor'}});
  select(f,'slow');
  reject(f,{kind:'act',aim:{action:'magic-missile',slot:1,targets:['guardian']}});
  eq(f.b.units.hero.cards.hand.length,5);
}
{
  const f=make(1655,7399,{known:['magic-missile','heroism']});
  act(f,'card-ready-39');act(f,'card-flush-haste');
  act(f,'heroism',{slot:2,targets:['hero','ally']});
  eq(f.b.units.hero.pokerTime.extra,true);
  eq(f.b.units.ally.pokerTime.extra,false);
  act(f,'end');
  assert(f.b.units.ally.pokerTime.extra&&f.b.units.ally.action);
  act(f,'poker-disengage');act(f,'end');move(f,auto);
  eq(f.b.active,'hero');
  act(f,'end');
  assert(f.b.units.hero.pokerRest&&f.b.units.ally.pokerRest);
  eq(f.T.actions(f.b).map(x=>x.id),['end']);
  act(f,'end');
  assert(f.b.units.hero.pokerRest&&!f.b.units.ally.pokerRest);
}
// Use a real DEX breath save independently of the cast's initial WIS save.
{
  const f=make(1655,42,{dragon:true});
  select(f);act(f,'cure-wounds',{slot:1,target:'hero'});act(f,'end');
  act(f,'breath-weapon',{cell:{q:2,r:5}});
  const draws=f.b.rolls.filter(d=>d.kind==='breath-save');
  eq(draws.length,2);
  const dex=Math.max(...draws.map(d=>d.value))+f.b.units.hero.profile.dexSave;
  assert(f.b.log.some(line=>line.includes('DEX '+dex+' vs ')));
  const g=make(1655,42,{dragon:true,encounter:{at:[3,4]}});
  select(g,'slow');act(g,'magic-missile',{slot:1,targets:['guardian']});act(g,'end');
  act(g,'breath-weapon',{cell:{q:3,r:4}});
  const roll=g.b.rolls.filter(d=>d.kind==='breath-save');
  eq(roll.length,1);
  const slow=roll[0].value+g.b.units.guardian.profile.dexSave-2;
  assert(g.b.log.some(line=>line.includes('DEX '+slow+' vs ')));
}
console.log('Poker tactical checks passed · '+replayed+' deterministic steps · '+denied+' refused choices or states');
