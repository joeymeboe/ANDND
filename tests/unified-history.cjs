'use strict';
// Disposable legal histories only. Keep every snapshot, choice ID and
// campaign coordinate in memory. The frozen reader verifies the producer.
const A=require('node:assert/strict'),path=require('node:path');
const {isDeepStrictEqual:eq}=require('node:util');
const prior=path.resolve(process.env.PRIOR_RULES??path.join(__dirname,'../private/zerotier44/release140a'));
const old=name=>require(path.join(prior,'campaign',name+'.cjs'));
const legacy=old('dm-house43').open(),current=require('../campaign/dm-house43.cjs');
const T=require('../campaign/dm-house-crossings43.cjs');
A.equal(legacy.surveyVersion,4);
const clone=s=>JSON.parse(JSON.stringify(s));
const choose=(d,s,a)=>d.choose(s,{head:d.head(s),id:a.id});
const action=(d,s,f)=>d.scene(s).actions.find(f);
const confirm=a=>a.verb==='confirm';
function verify(name,s,decision){
  const head=legacy.head(s),record=clone(s);
  const d=current.open();
  A.equal(d.surveyVersion,5);
  const restored=d.restore(clone(record),head);
  A(d.head(restored)===head&&eq(restored,s),'prior replay '+name);
  A(eq(d.steps(restored),legacy.steps(s)),'prior effects '+name);
  const next=decision(d,restored);
  A(next.play.history[record.play.revision].survey===5&&eq(next.play.history.slice(0,record.play.revision),record.play.history),'survey marker '+name);
  A(eq(record,clone(s)),'untouched original '+name);
  const fresh=current.open(),replayed=fresh.restore(clone(next),d.head(next));
  A(eq(replayed,next)&&fresh.head(replayed)===d.head(next),'cold resume '+name);
  A.throws(()=>fresh.restore(clone(s),d.head(next)));
  console.log('PASS '+name+' exact 0.140 state, head, effects, first survey 5 decision, cold resume and stale head rejection');
  return next;
}
const K=old('game-runtime').Characters.house43.creator;
const elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});
const rooms=old('dm-house-sources43').sources().rules.rooms;
let s=legacy.start({play:'c'.repeat(32),seed:1,partyBuild:K.party(elf('ranger'),elf('paladin'))});
function take(predicate){
  const a=action(legacy,s,predicate);
  A(a,'legal prior choice');
  s=choose(legacy,s,a);
}
take(a=>a.verb==='follow');
for(const target of ['Portico','Foyer','Main hall','Upper hall','Third-floor landing']){
  take(a=>a.verb==='go'&&rooms[a.destination].name===target);
  if(target!=='Third-floor landing'&&s.play.pending)take(confirm);
}
A(s.play.pending&&!s.play.fight);
const entered=verify('pending armor approach',s,(d,r)=>choose(d,r,action(d,r,confirm)));
A(entered.play.fight?.spatial?.unified);
take(confirm);
A(s.play.fight?.spatial&&!s.play.fight.spatial.unified);
function advance(d,r){
  const moves=d.scene(r).actions;
  const a=moves.find(a=>a.target?.aim?.action==='dodge'||a.target?.action==='dodge')??
    moves.find(a=>['board','battle'].includes(a.op));
  A(a,'retained combat action');
  const chosen=choose(d,r,a);
  return chosen.play.pending?choose(d,chosen,action(d,chosen,confirm)):chosen;
}
function expanded(name,before){
  const next=verify(name,before,advance),f=next.play.fight,area=f.spatial??f.field;
  const old=before.play.fight.spatial??before.play.fight.field;
  A(area.unified&&area.places.length>old.places.length,'expand '+name);
  for(const k of f.party)A.deepEqual(next.play.members[k].position,before.play.members[k].position);
  A.deepEqual(f.hp,before.play.fight.hp);
  A(f.party.every(k=>next.play.sheets[k].hp===before.play.sheets[k].hp));
}
expanded('active armor',s);
const group=T.withSurvey(4,()=>{
  const {a,trigger}=require('../private/engine-batch/encounter-fixtures/routes.cjs').approach();
  a.send(a.offers().find(c=>c.id===trigger));
  a.choose('confirm');
  return legacy.restore(clone(a.s()),a.d.head(a.s()));
});
A(group.play.fight?.field&&!group.play.fight.field.unified);
expanded('active group',group);

// Reuse the synthetic tunnel start from tunnel-recovery in both readers.
// Only the initial seat is injected. The fall, pending action and its
// recovery must all be legal decisions and survive a fresh reader.
function tunnelStart(load){
  const e=load('dm-house-events43'),start=e.start,p=load('room-geometry43').proximity().records.pit.trigger;
  e.start=(x,input)=>{
    const r=start(x,input);
    for(const m of Object.values(r.members)){
      m.place=x.rules.locations.trap;m.position=[p[0],p[1],p[2]+1];
      m.seen.push(m.place);m.light={kind:'torch',until:100};m.cells.push(p,m.position);
    }
    r.grouped=r.following=true;return r;
  };
  return ()=>{e.start=start};
}
const restoreOld=tunnelStart(old),restoreNew=tunnelStart(name=>require('../campaign/'+name+'.cjs'));
try{
  s=legacy.start({play:'d'.repeat(32),seed:1,partyBuild:K.party(K.adjust({...K.defaults('mystic'),origin:'Half-Orc'}),{...K.defaults('pugilist'),name:'Vale'})});
  take(a=>a.verb==='step');
  if(s.play.pending)take(confirm);
  A.equal(s.play.members.hero.fallen,'prone');
  take(a=>a.verb==='stand');
  A(s.play.pending);
  const recovered=verify('pending trap recovery',s,(d,r)=>{
    let state=choose(d,r,action(d,r,confirm));
    state=choose(d,state,action(d,state,a=>a.verb==='climb'));
    return state.play.pending?choose(d,state,action(d,state,confirm)):state;
  });
  A(!recovered.play.members.hero.fallen);
}finally{restoreOld();restoreNew()}
