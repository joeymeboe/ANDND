'use strict';
// Exercise the native board and cast readers on the public square. The
// second adventurer waits off-board. No player history or map is used.
const A=require('node:assert/strict'),{mock}=require('node:test');
const {Characters:C,Square,createTactics,Tactics}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const powers=require('../campaign/session-powers43.cjs'),E=require('../campaign/dm-house-events43.cjs');
const X=require('../campaign/session-extended-buffs.cjs'),{measuredSupport}=require('../campaign/dm-house-subjects43.cjs');
const doc=require('../campaign/square.json');
const board=(()=>{
  const fake=mock.method(require('../campaign/house-board-data.cjs'),'map',()=>doc);
  try{return require('../campaign/dm-house-board43.cjs').bind()}finally{fake.mock.restore()}
})();
const faith='shield-of-faith',skin='barkskin',ids=['hero','ally'],point=i=>[1,0,i];
const g={floor:'story',status:'measured',hold:null,barriers:[],cells:[0,1].map(i=>({at:point(i),solid:false,neighbors:[point(1-i)]}))};
const geo={places:{yard:g},floors:{story:{fit:{feet:5}}}};
const reader=powers.create(E,{adjacent:()=>true,support:(s,k,t,id)=>measuredSupport(geo,{},s,k,t,id),targets:()=>[]});
const tick=(s,n)=>E.tick(s,n,[]);
const other=k=>k==='hero'?'ally':'hero';
const span=s=>s.concentrations?.map(r=>r.left*6-(r.seconds||0))??[];
const ac=(s,k)=>powers.armor(s,k,C.profile(s.sheets[k]));
function start(caster,seed=11,peer='wizard',nature=false,aid=false){
  const d=K.defaults('cleric');
  if(nature)d.picks['class-subclass']=['nature'];
  const pair=[K.adjust(d),K.defaults(peer)];
  if(caster==='ally')pair.reverse();
  const partyBuild=K.party(pair[0],{...pair[1],name:'Aster'});
  const s=E.start({inventory:{entry:'yard'}},{seed,play:'d'.repeat(32),partyBuild});
  for(const [i,k] of ids.entries()){
    const m=s.members[k];
    m.position=point(i);m.cells=[m.position];m.ambient=true;
  }
  if(nature)for(const level of [2,3]){
    const a=s.sheets[caster],step={level,picks:C.house43.level(a,level).picks};
    if(aid&&level===3)step.picks['growth-spell-prepared'][0]='aid';
    C.house43.checkAdvance(a,step);
    s.sheets[caster]=C.longRest(C.growth.apply(a,step));
  }
  return s;
}
function options(s,api){
  const menu=[];api.options(s,(op,key,label,verb)=>menu.push({op,key,label,verb}));
  return menu;
}
function cast(s,caster,id,extend=false,target=other(caster)){
  s.actor=caster;
  const slot=id===faith?1:2,balance=s.sheets[caster].slots[slot-1];
  const c=options(s,reader).find(c=>c.key.id===id&&c.key.slot===slot&&c.key.target===target);
  A(c,id);if(extend)s.extendedBuffs=1;
  reader.perform(s,c,[]);delete s.extendedBuffs;
  A.equal(s.sheets[caster].slots[slot-1],balance-1);
}
function enter(s,solo=true){
  s.actor='hero';s.members.ally.place=solo?'away':'yard';
  const actors=Object.fromEntries(ids.map(k=>[k,{...structuredClone(s.sheets[k]),potions:0}]));
  const f=s.fight={party:solo?['hero']:ids,hp:[37],place:'yard'};
  X.enter(s);board.create(s,f,[]);
  A.equal(!!f.board.units.ally,!solo);
  return {actors,f,b:f.board};
}
function advance(s,cmd){
  const copy=JSON.parse(JSON.stringify(s)),rows=[],again=[];
  const result=board.advance(s,cmd,rows);
  A.equal(board.advance(copy,cmd,again),result);A.deepEqual([copy,again],[s,rows]);
  if(result)s.fight=null;
  return rows;
}
function act(s,action,target){
  const row=options(s,board).find(c=>c.key.aim?.action===action&&(!target||c.key.aim.target===target));
  A(row,action);return advance(s,row.key);
}
function control(){
  const s=start('hero',11,'cleric');
  enter(s,false);advance(s,null);
  const k=s.actor;
  act(s,faith,other(k));act(s,'withdraw');
  A(!s.fight&&s.concentrations.length===1&&!Object.hasOwn(s.concentrations[0],'wardSlot'));
  const afterCast=E.tag(s);
  enter(s);A(!s.concentrations);A(!s.fight.board.waitingAid);
  A(!s.fight.board.units.hero.fieldFocus);
  const afterSplit=E.tag(s);
  advance(s,null);act(s,'withdraw');
  return {afterCast,afterSplit,afterExit:E.tag(s)};
}
const legacy=control();
if(process.argv.includes('--prior')){
  const old=start('hero');cast(old,'hero',faith);A(old.concentrations);
  enter(old);A(!old.concentrations&&!old.fight.board.units.hero.fieldFocus);
  console.log(JSON.stringify({legacy,lostAtEntry:true}));return;
}
// Unmarked, legitimately earned tactical history before this extension.
// Its prior split discarded the link. Replaying it must keep all three hashes.
A.deepEqual(legacy,{
  afterCast:'f576254336544f4f61ab202fd69d626d2c277d5e322f51c2b7aa5f52dbae6ab0',
  afterSplit:'4e523021ad1bedbe0801efde9b5c4bbc10dfb2c93eda3a63eb5d490d7d980deb',
  afterExit:'64a2095bf44ba8743a1623429319a114903155ab4686be83c0b06edfb67ed8ba'
});
let denied=0;
function verify({actors,f,b},caster,id,seconds){
  const target=other(caster),input={seed:b.initialSeed,actors,members:f.party,
    fieldFocus:[{id,caster,target,wardSlot:id===skin?2:1,seconds}]};
  const engine=createTactics(Square.map(doc).adapter({floor:'yard',positions:f.start,foe:{q:3,r:1}}));
  const rebuild=q=>engine.create(q,'yard',{guardian:37},b.rolls);
  engine.validate(b,input);
  A.deepEqual(rebuild(input),b);
  for(const change of [
    x=>x.fieldFocus[0].target=caster,x=>x.fieldFocus[0].seconds=0,
    x=>x.fieldFocus[0].seconds=3601,x=>x.fieldFocus[0].caster='stranger',
    x=>x.fieldFocus[0].id='guidance',x=>x.fieldFocus[0].wardSlot=id===skin?1:2,
    x=>delete x.fieldFocus[0].wardSlot,x=>x.fieldFocus.push({...x.fieldFocus[0]}),
    x=>x.actors[caster].slots=[...C.profile(x.actors[caster]).maxSlots],
    x=>x.actors[caster].id=target,x=>x.actors[target].id=caster,x=>x.actors[caster].hp=0
  ]){
    const q=structuredClone(input);change(q);A.throws(()=>rebuild(q));denied++;
  }
  for(const change of [
    q=>q.units.hero.fieldWard=id===faith?skin:faith,
    q=>(q.units.hero.fieldFocus??q.waitingAid).expires++,
    q=>(q.units.hero.fieldFocus??q.waitingAid).target=caster,
    q=>(q.units.hero.fieldFocus??q.waitingAid).wardSlot=0
  ]){
    const bad=structuredClone(b);change(bad);A.throws(()=>engine.validate(bad,input));denied++;
  }
}
{
  const s=start('hero');
  cast(s,'hero',faith,false,'hero');A(!Object.hasOwn(s.concentrations[0],'wardSlot'));
  const {b}=enter(s);
  A(!b.waitingAid&&!b.units.hero.fieldFocus);A.equal(b.units.hero.focus,faith);
}
const spans=[];
for(const caster of ids)for(const id of [faith,skin]){
  const s=start(caster,11,'wizard',id===skin),target=other(caster);
  const before=ac(s,target),expected=id===faith?before+2:Math.max(before,16);
  cast(s,caster,id,true);
  const slots=ids.map(k=>s.sheets[k].slots.slice()),full=id===skin?3600:600;
  tick(s,4001);A.equal(ac(s,target),expected);A.deepEqual(span(s),[full]);
  const arrived=enter(s),u=arrived.b.units.hero;
  A.equal(!!u.fieldFocus,caster==='hero');
  A.equal(!!arrived.b.waitingAid,caster==='ally');
  A.equal(Tactics.ac(u),target==='hero'?expected:ac(s,'hero'));
  if(target==='hero')A.equal(u.fieldWard,id);
  else A.equal(Tactics.replacedFocus(u,'bless'),id===faith?'Shield of Faith':'Barkskin');
  verify(arrived,caster,id,full);
  advance(s,null);A.equal(s.actor,'hero');
  A(!options(s,board).some(r=>r.label.includes('Aster')));
  A(!s.fight.board.log.some(line=>line.includes('Aster')));
  if(caster==='hero'){
    const branch=structuredClone(s);
    act(branch,'end-focus');A(!branch.concentrations);
    act(branch,'withdraw');A(!branch.concentrations);
    A.equal(ac(branch,'ally'),before);
    const replacement=structuredClone(s);
    act(replacement,faith,'hero');
    A(!replacement.concentrations);
    A.equal(ac(replacement,'ally'),before);
    act(replacement,'withdraw');
    A.deepEqual(replacement.concentrations[0].targets,['hero']);
    A(!replacement.concentrations[0].wardSlot);
  }else A(!options(s,board).some(c=>c.key.aim?.action==='end-focus'));
  act(s,'withdraw');
  A.equal(ac(s,target),expected);A.deepEqual(span(s),[full-6]);
  A.deepEqual(ids.map(k=>s.sheets[k].slots),slots);
  tick(s,5);
  const joint=enter(s,false);
  A.equal(joint.b.units[caster].focus,id);A.equal(Tactics.ac(joint.b.units[target]),expected);
  A.equal(joint.b.units[caster].focusSeconds,5);
  A.equal(joint.b.units[caster].wardSlot,id===skin?2:1);
  advance(s,null);act(s,'withdraw');
  A.deepEqual(span(s),[full-17]);
  tick(s,full-24);A.deepEqual(span(s),[7]);
  const again=enter(s);
  A.equal((again.b.waitingAid??again.b.units.hero.fieldFocus).expires,3);
  advance(s,null);act(s,'withdraw');
  A.equal(ac(s,target),expected);A.deepEqual(span(s),[1]);
  tick(s,1);A.equal(ac(s,target),before);A(!s.concentrations);
  A.deepEqual(ids.map(k=>s.sheets[k].slots),slots);
  spans.push({id,caster,full,ac:expected,prior:before});
}
// A real attack can break the caster's concentration on a waiting ally.
// The other direction keeps the target armored while the caster is away.
const hits=[];
for(const [seed,success] of [[3,false],[18,true]]){
  const s=start('hero',seed),base=ac(s,'ally');
  cast(s,'hero',faith);enter(s);advance(s,null);
  const b=s.fight.board,rolled=b.rolls.filter(r=>r.kind==='concentration');
  A.equal(rolled.length,1);A.equal(rolled[0].actorId,'hero');
  A.equal(!!b.units.hero.fieldFocus,success);A.equal(!!s.concentrations,success);
  A.equal(ac(s,'ally'),base+(success?2:0));
  hits.push({raw:rolled[0].value,success});
}
// No lost or additional round at an expiry within the next turn.
for(const k of ids){
  const s=start(k),base=ac(s,'hero');
  cast(s,k,faith);tick(s,592);enter(s);advance(s,null);
  A.deepEqual(span(s),[2]);act(s,'end');
  const b=s.fight.board;
  A(!s.concentrations&&!b.waitingAid&&!b.units.hero.fieldFocus&&!b.units.hero.fieldWard);
  A.equal(Tactics.ac(b.units.hero),base);
}
// Both directions can coexist. Dropping the present caster's spell must
// preserve the waiting caster's effect even when both IDs are identical.
{
  const s=start('hero',11,'cleric'),base=ids.map(k=>ac(s,k));
  for(const k of ids)cast(s,k,faith);
  enter(s);advance(s,null);const b=s.fight.board;
  A(b.waitingAid&&b.units.hero.fieldFocus);A.equal(Tactics.ac(b.units.hero),base[0]+2);
  act(s,'end-focus');A.equal(s.concentrations.length,1);
  A.equal(s.concentrations[0].caster,'ally');A.equal(ac(s,'ally'),base[1]);
  act(s,faith,'hero');
  A.equal(Tactics.ac(s.fight.board.units.hero),base[0]+2);
  act(s,'end-focus');A.equal(Tactics.ac(s.fight.board.units.hero),base[0]+2);
  act(s,'withdraw');A.equal(ac(s,'hero'),base[0]+2);
}
// An off-board caster can collapse on an Aid deadline. The remaining
// board cannot keep an AC bonus after the actual owner loses focus.
{
  const s=start('ally',11,'cleric',true,true),base=ac(s,'hero');
  s.actor='ally';
  const aid=options(s,reader).find(c=>c.key.id==='aid'&&c.key.target==='ally');
  A(aid);reader.perform(s,aid,[]);
  tick(s,28800-s.clock-8);
  const health=require('../campaign/session-aid43.cjs').read(s,'ally');
  require('../campaign/dm-house-battle43.cjs').hurt(s,'ally',health.hp-4,'force',[]);
  cast(s,'ally',faith);enter(s);A.equal(s.fight.board.waitingAid.expires,2);advance(s,null);
  A.equal(Tactics.ac(s.fight.board.units.hero),base+2);
  act(s,'end');
  A(!s.sheets.ally.hp&&!s.concentrations&&!s.fight.board.waitingAid);
  A.equal(Tactics.ac(s.fight.board.units.hero),base);
}
console.log(JSON.stringify({spans,legacy,denied,hits,timedLoss:true,independent:true}));
