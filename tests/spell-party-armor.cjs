'use strict';
// Native field powers, earned playtest builds and the real tactical clock.
// Only the straight row of test floor cells and encounter setup are synthetic.
const A=require('node:assert/strict');
const {Characters:C,Tactics}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const E=require('../campaign/dm-house-events43.cjs'),powers=require('../campaign/session-powers43.cjs');
const X=require('../campaign/session-extended-buffs.cjs'),rest=require('../campaign/session-rest43.cjs');
const {measuredSupport}=require('../campaign/dm-house-subjects43.cjs');
const board=require('../campaign/dm-house-board43.cjs').bind();
const {library}=require('../campaign/spell-build/compile.cjs').catalog();
const faith='shield-of-faith',skin='barkskin',ids=['hero','ally'];
const spell=id=>library.entries.find(item=>item.id===id);
for(const [id,level,action,range,duration] of [
  [faith,1,'bonus',['point','feet',60],['timed','minute',10]],
  [skin,2,'action',['point','touch',null],['timed','hour',1]]
]){
  const r=spell(id);
  A.equal(r.level,level);A.deepEqual(r.casting,[[1,action]]);A.deepEqual(r.range,range);
  A.deepEqual(r.duration,[duration]);A.deepEqual(r.components,['V','S','M']);A(r.tags.includes('concentration'));
}
const point=i=>[1,i,0],g={floor:'story',status:'measured',hold:null,barriers:[],cells:[]};
for(let i=0;i<=13;i++)g.cells.push({at:point(i),solid:false,neighbors:[i-1,i+1].filter(n=>n>=0&&n<=13).map(point)});
const geo={places:{yard:g},floors:{story:{fit:{feet:5}}}};
const reader=powers.create(E,{adjacent:(s,k,t)=>g.cells[s.members[k].position[1]].neighbors.some(n=>String(n)===String(s.members[t].position)),
  support:(s,k,t,id)=>measuredSupport(geo,{},s,k,t,id),targets:()=>[]});
function start(k='hero',cls='cleric',other='wizard',name='Pip'){
  const d=K.defaults(cls),partner=K.defaults(other);
  if(cls==='cleric')d.picks['class-subclass']=['nature'];
  const order=k==='hero'?[K.adjust(d),partner]:[partner,K.adjust(d)];
  const partyBuild=K.party(order[0],{...order[1],name});
  const s=E.start({inventory:{entry:'yard'}},{play:'d'.repeat(32),seed:11,partyBuild});
  s.actor=k;
  for(const id of ids){
    const m=s.members[id];
    m.position=point(id===k?0:1);m.cells=[m.position];m.ambient=true;
  }
  for(let level=2;level<=(cls==='paladin'?2:3);level++){
    const a=s.sheets[k],{picks}=C.house43.level(a,level);
    if(cls==='paladin')picks['growth-spell-prepared'][0]=faith;
    if(cls==='druid'&&level===3)picks['growth-land']=['forest'];
    const step={level,picks};
    C.house43.checkAdvance(a,step);
    s.sheets[k]=C.growth.apply(a,step);
  }
  s.sheets[k]=C.longRest(s.sheets[k]);
  return s;
}
const offers=(s,api=reader)=>{
  const list=[];api.options(s,(op,key,label,verb)=>list.push({op,key,label,verb}));
  return list;
};
const find=(s,id,target=s.actor,slot)=>offers(s).find(c=>c.key.id===id&&c.key.target===target&&(!slot||c.key.slot===slot));
const ac=(s,k)=>powers.armor(s,k,C.profile(s.sheets[k]));
const tick=(s,n)=>E.tick(s,n,[]);
let paid=0,refused=0;
function cast(s,id,target=s.actor,slot,extended=false){
  const c=find(s,id,target,slot);A(c,id);
  const rows=[],clock=s.clock,k=s.actor,before=s.sheets[k].slots.slice();
  if(extended)s.extendedBuffs=1;
  reader.perform(s,c,rows);delete s.extendedBuffs;
  if(slot){
    before[slot-1]--;A.deepEqual(s.sheets[k].slots,before);A.equal(s.clock,clock+6);
    A.equal(rows.filter(r=>r.cause==='personal.'+id).length,1);
    A.deepEqual(s.concentrations.find(r=>r.caster===k).targets,[target]);
    paid++;
  }
  return c;
}
function denied(s,c){
  const before=structuredClone(s),rows=[];
  A.throws(()=>reader.perform(s,c,rows));A.deepEqual(s,before);A.deepEqual(rows,[]);refused++;
}
for(const k of ids){
  const t=k==='hero'?'ally':'hero',s=start(k),base=ac(s,t);
  A(base<14);
  const quote=find(s,faith,t,1),touch=find(s,skin,t,2);
  A(quote&&touch);A(!find(s,skin,t,1));
  const source=s.sheets[k].inventory.find(i=>i.type==='amulet');
  for(const change of [q=>q.sheets[k].slots.fill(0),q=>q.members[t].position=point(13),
    q=>q.members[t].place='away',q=>q.members[t].fallen=true,q=>q.members[k].spentGrant=source.id,
    q=>q.actor=t,q=>q.pending={},q=>q.fight={},q=>q.pursuit=true,q=>q.members[t].active=false]){
    const v=structuredClone(s);change(v);denied(v,quote);denied(v,touch);
  }
  denied(s,{...quote,label:quote.label+'!'});
  denied(s,{...touch,key:{...touch.key,slot:1}});
  const far=structuredClone(s);far.members[t].position=point(12);
  A(find(far,faith,t));A(!find(far,skin,t));denied(far,touch);
  g.barriers.push([[4,0],[5,0]]);denied(far,quote);g.barriers.pop();
  cast(far,faith,t,2);A.equal(ac(far,t),base+2);A(!find(far,faith,t));
  tick(far,593);A.equal(ac(far,t),base+2);tick(far,1);A.equal(ac(far,t),base);
  cast(s,'guidance');const replacing=find(s,faith,t,1);
  A(replacing.label.endsWith('Ends current concentration'));A(replacing.key.concentrationKey);
  const different=structuredClone(s);different.checkAids[0].target=t;denied(different,replacing);
  denied(s,quote);cast(s,faith,t,1);A(!s.checkAids);
  cast(s,skin,t,2);A.equal(s.concentrations.length,1);A.equal(ac(s,t),16);
  A(powers.describe(s,k).some(x=>x.includes('Barkskin · concentrating')));
  A(!powers.describe(s,t,true).some(x=>x.includes('concentrating')));
  tick(s,3593);A.equal(ac(s,t),16);tick(s,1);A.equal(ac(s,t),base);
  for(const [cls,id,slot] of [['druid',skin,2],['paladin',faith,1]]){
    const q=start(k,cls);
    A(!find(q,slot===1?skin:faith,t));A(find(q,id,t,slot));
    const own=ac(q,k);cast(q,id,k,slot);
    A.equal(ac(q,k),id===skin?Math.max(16,own):own+2);
    cast(q,'end-concentration');A.equal(ac(q,k),own);
  }
}
// Both casters can concentrate. A minimum is applied after all bonuses.
{
  const s=start('hero','cleric','cleric'),base=ac(s,'ally');
  cast(s,skin,'ally',2);s.actor='ally';cast(s,faith,'ally',1);
  A.equal(ac(s,'ally'),Math.max(16,base+2));
  A.equal(s.concentrations.length,2);
  s.actor='hero';A(!find(s,faith,'ally'));cast(s,'end-concentration');
  A.equal(s.concentrations.length,1);A.equal(ac(s,'ally'),base+2);
}
// Multibyte names still fit the phone choice and keep the complete cost.
{
  const name='雪'.repeat(30),s=start('hero','cleric','wizard',name);
  cast(s,'guidance');
  for(const [id,rank] of [[faith,1],[skin,2]]){
    const {label}=find(s,id,'ally',rank);
    A(label.includes(name)&&label.includes('Slot '+rank)&&label.endsWith('Ends current concentration'));
    A(Buffer.byteLength('Confirm · '+label)<=192);
  }
}
// A recipient's hit cannot break a separate caster's concentration.
// The caster's own save, and collapse without a save, still can.
const hurt=require('../campaign/dm-house-battle43.cjs').hurt;
const saves=[];
for(const id of [faith,skin]){
  const s=start(),base=ac(s,'ally');
  cast(s,id,'ally',id===faith?1:2,true);
  const prior=structuredClone(s.concentrations);
  hurt(s,'ally',1,'force',[]);
  A.deepEqual(s.concentrations,prior);
  const outcomes=new Set();
  for(let seed=1;seed<=16&&outcomes.size<2;seed++){
    const candidate=structuredClone(s),rows=[];candidate.seed=seed;
    hurt(candidate,'hero',1,'force',rows);
    const save=rows.find(r=>r.cause.startsWith('concentration.')).data.save;
    A.equal(save.dc,10);A.equal(save.total>=10,save.success);
    A.equal(!!candidate.concentrations,save.success);
    A.equal(ac(candidate,'ally'),save.success?ac(s,'ally'):base);
    outcomes.add(save.success);
  }
  A.equal(outcomes.size,2);
  hurt(s,'hero',s.sheets.hero.hp,'force',[]);
  A(!s.concentrations);A.equal(ac(s,'ally'),base);
  saves.push({id,held:true,failed:true,collapse:true});
}
const spans=[];
for(const [id,slot,seconds] of [[faith,1,600],[skin,2,3600]]){
  const s=start(),base=ac(s,'ally'),expected=id===skin?16:base+2;
  cast(s,id,'ally',slot,true);tick(s,3660);
  A.equal(ac(s,'ally'),expected);A.equal(s.concentrations[0].waiting,1);
  A(powers.describe(s,'ally',true).some(line=>line.includes('until combat or rest')));
  for(const kind of ['short','long']){
    const copy=structuredClone(s),api=rest.forTests(E,()=>true),rows=[];
    const c=offers(copy,api).find(c=>c.key.kind===kind&&c.key.id==='begin');
    api.perform(copy,c,rows);
    A(rows.some(row=>row.cause==='rest.'+kind));A(!copy.concentrations);
    A.equal(ac(copy,'ally'),base);
  }
  const slots=s.sheets.hero.slots.slice(),startAt=s.clock;
  const f=s.fight={party:ids,hp:[37],place:'yard'};
  X.enter(s);A(!s.concentrations[0].waiting);
  board.create(s,f,[]);
  A(!s.concentrations);A.equal(f.board.units.hero.focus,id);
  A.equal(f.board.units.hero.focusTarget,'ally');
  A.equal(Tactics.ac(f.board.units.ally),expected);
  A.equal(f.board.units.hero.expires-f.board.round,seconds/6);
  const step=cmd=>{
    const copy=JSON.parse(JSON.stringify(s)),rows=[],again=[];
    const value=board.advance(s,cmd,rows);
    A.equal(board.advance(copy,cmd,again),value);A.deepEqual([copy,again],[s,rows]);
  };
  step(null);step({kind:'act',aim:{action:'withdraw'}});
  A(f.board.result);s.fight=null;
  A.equal(ac(s,'ally'),expected);A.deepEqual(s.sheets.hero.slots,slots);
  const elapsed=s.clock-startAt,r=s.concentrations[0];
  A.equal(r.left*6-(r.seconds||0),seconds-elapsed);A(!r.waiting);
  tick(s,seconds-elapsed-1);A.equal(ac(s,'ally'),expected);
  tick(s,1);A.equal(ac(s,'ally'),base);
  spans.push({id,seconds,elapsed,ac:expected});
}
console.log(JSON.stringify({paid,refused,spans,saves,casters:2,classes:3,rest:true,multibyte:true,stacking:false}));
