// Earned class-slot paths on the existing disposable room and cast journal.
'use strict';
const A=require('../../spell-world/authority.cjs');
const {assert,eq,cold,hash,none,reject,event,change,replay,advance,dismiss,Conditions,p}=require('../3/catnap.cjs');
const {handler}=require('../../../campaign/spell-rulings/upper-influence.cjs');
const h=require('../../../campaign/spell-levels/6/mental-prison.cjs');
const {pay,scene}=A;
function fixture(actor,id,rank,counter=false){
  const f=A.fixture(actor,id,rank,{build:lookup=>handler(id,lookup),counter});
  for(const t of Object.values(f.s.units))Object.assign(t,{hp:100,maxHp:100,temp:0,conSave:2,
    saves:{int:0,wis:0,con:0},immune:[],resist:[],vulnerable:[],speedFeet:30});
  return f;
}
function reach(f,limit){
  const {s,other,engine,q}=f,t=s.units[other];
  const was=t.position;
  t.hidden=true;reject(f);t.hidden=false;
  t.position=p(limit/5+1,0);reject(f);
  t.position=p(limit/5,0);engine.quote(s,q);
  s.blocked=limit/5;reject(f);delete s.blocked;
  t.position=was;
}
function counter(f,kind){
  const {engine,q,other}=f,{next,reader,rec}=pay(f);
  assert(next.interrupt);eq(next.effects,[]);
  const command=engine.offers(next).find(c=>c.kind===kind&&(kind==='pass'||c.approval.rank===q.rank));
  assert(command);
  const resumed=reader.append(cold(rec),{kind:'respond',command},()=>1);
  const end=reader.restore(cold(resumed)),pool='slot-'+q.rank;
  eq(end,resumed.state);
  eq(end.casters[other].pools[pool].remaining,f.s.casters[other].pools[pool].remaining-Number(kind==='counter'));
  eq(end.casters[q.actor].pools[pool].remaining,f.s.casters[q.actor].pools[pool].remaining-1);
  if(kind==='counter'){assert(end.last.countered);eq(end.effects,[])}
  else assert(end.last.local&&end.effects.some(e=>e.spell===q.id));
  return hash(resumed);
}
function report(f,r,extras){
  const {q}=f,n=r.next,pool='slot-'+q.rank;
  const link=require('../../../campaign/spell-engine/links.cjs').event;
  const {spell,caster,instance,rank,target}=n.effects.find(x=>!x.anchor&&x.spell===q.id);
  const mask={kind:'suppress',source:{spell,caster,instance,rank,target},revision:n.revision,
    reviewed:true,by:'field',until:null};
  const hidden=link(n,mask,none);assert(hidden.effects.find(x=>x.target===target).suppressed);
  const back=link(hidden,{...mask,kind:'restore',revision:hidden.revision},none);
  eq(back.effects,n.effects);
  const off=link(n,{kind:'dispel',actor:q.actor,target,reviewed:true,revision:n.revision,rank,mod:4},none);
  eq(off.effects.length,n.effects.length-1);
  assert(off.effects.every(x=>x.anchor));
  return {actor:q.actor,rank:q.rank,id:q.id,action:f.s.turn.actions-n.turn.actions,
    debit:f.s.casters[q.actor].pools[pool].remaining-n.casters[q.actor].pools[pool].remaining,
    rolls:n.last.rolls.map(r=>r.value),links:n.effects.filter(e=>e.spell===q.id).length,dispelled:off.lastDispel.results[0].ended,
    restored:hash(r.rec),...extras};
}
function test(actor,rank){
  const f=fixture(actor,h.id,rank),{other,s}=f;
  reach(f,60);s.units[other].saves.wis=20;
  const r=pay(f,d=>d===20?1:3),n=r.next;
  eq(n.last.rolls.length,6);eq(n.units[other].hp,85);
  assert(!Conditions.traits(n,other).canMove&&h.barrier(n,other)&&!h.barrier(n,actor));
  assert(h.barrier(advance(n,59),other)&&!h.barrier(advance(n,60),other));
  const e=event(n,other,'moved',actor,{through:true});
  assert.throws(()=>h.breach(n,e,none));
  assert.throws(()=>h.breach(n,{...e,kind:'reach',through:false},none));
  const moved=cold(n);moved.units[other].position=p(2,0);
  const out=replay(moved,x=>h.breach(x,e,()=>2));
  eq(out.lastInfluence.rolls.length,10);eq(out.units[other].hp,65);
  assert(!h.barrier(out,other)&&Conditions.traits(out,other).canMove);
  assert.throws(()=>h.breach(out,{...e,revision:out.revision},none));
  for(const kind of ['melee','reach'])eq(h.breach(n,{...e,kind},()=>2).units[other].hp,65);
  assert(!h.barrier(dismiss(n,actor),other));
  const saved=pay(fixture(actor,h.id,rank),d=>d===20?20:3).next;
  eq(saved.units[other].hp,85);eq(saved.effects,[]);
  const immune=fixture(actor,h.id,rank);
  immune.s.units[other].conditionImmunities=['charmed'];immune.s.units[other].resist=['psychic'];
  const safe=pay(immune,d=>{eq(d,10);return 3}).next;
  eq(safe.units[other].hp,93);eq(safe.effects,[]);eq(safe.last.rolls.length,5);
  return report(f,r,{breach:hash(out),counter:counter(fixture(actor,h.id,rank,true),'counter'),
    pass:counter(fixture(actor,h.id,rank,true),'pass')});
}
module.exports={fixture,pay,assert,eq,none,hash,cold,scene,event,change,replay,dismiss,advance,Conditions,
  reject,reach,counter,report,p,test};
if(require.main===module){
  const all=process.argv.includes('--all');
  const tests=all?[test,...['flesh-to-stone','ottos-irresistible-dance','eyebite'].map(id=>require('./'+id+'.cjs').test)]:[test];
  const results=tests.flatMap(run=>(all?['hero','ally']:['hero']).flatMap(actor=>(all?[6,7]:[6]).map(rank=>run(actor,rank))));
  console.log(JSON.stringify(results,null,2));
}
