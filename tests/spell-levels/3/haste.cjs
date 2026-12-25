'use strict';
const A=require('../../spell-world/authority.cjs');
const {handler}=require('../../../campaign/spell-rulings/form-choices.cjs');
const {assert,eq,hash,cold,none,reject,event,change,replay,advance,dismiss,Conditions,p}=require('./catnap.cjs');
const h=require('../../../campaign/spell-levels/3/haste.cjs');
const {pay,scene}=A;
function fixture(actor,id,rank,counter=false){
  const f=A.fixture(actor,id,rank,{build:lookup=>handler(id,lookup),counter});
  for(const u of Object.values(f.s.units))Object.assign(u,{speedFeet:30,hp:60,maxHp:60,resist:[],immune:[],temp:0});
  f.s.units[f.other].saves.dex=0;
  return f;
}
const {counter}=require('../6/mental-prison.cjs');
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
  const pair={counter:counter(f.room(true),'counter'),pass:counter(f.room(true),'pass')};
  return {actor:q.actor,rank:q.rank,id:q.id,action:f.s.turn.actions-n.turn.actions,
    debit:f.s.casters[q.actor].pools[pool].remaining-n.casters[q.actor].pools[pool].remaining,
    rolls:n.last.rolls.map(r=>r.value),links:n.effects.filter(e=>e.spell===q.id).length,dispelled:off.lastDispel.results[0].ended,
    restored:hash(r.rec),...extras,...pair};
}
function test(actor,rank){
  const f=fixture(actor,h.id,rank),{s,other}=f;
  f.room=()=>fixture(actor,h.id,rank,true);
  s.units[other].willing=false;reject(f);s.units[other].willing=true;
  s.units[other].hidden=true;reject(f);s.units[other].hidden=false;
  s.units[other].position=p(7,0);reject(f);s.units[other].position=p(6,0);
  const r=pay(f),n=r.next;
  assert(!h.constraints(n,other).extra);
  eq(require('../../../campaign/spell-engine/saves.cjs').save(n,other,'dex',15,0,()=>9).die,[9,9]);
  const t=change(n,other),use=event(t,other,'extra',actor,{option:'run',use:'dash',turn:t.turnNo,effectiveSpeed:60});
  eq(h.constraints(t,other),{speedFactor:2,ac:2,dexAdvantage:true,recovery:false,extra:true});
  const sprint=replay(t,x=>h.spend(x,use));eq(sprint.units[other].remaining,75);
  eq(sprint.turn.actions,1);assert(!h.constraints(sprint,other).extra);
  assert.throws(()=>h.spend(sprint,{...use,revision:sprint.revision}));
  assert.throws(()=>h.spend(t,{...use,use:'cast'}));
  assert.throws(()=>h.spend(t,{...use,use:'attack',weapon:true,count:2}));
  for(const action of ['attack','hide','disengage','object']){
    const next=h.spend(t,{...use,use:action,option:'legal',weapon:true,count:1});
    assert(next.lastHaste.use===action&&!h.constraints(next,other).extra);
  }
  const gone=dismiss(sprint,actor);
  assert(h.constraints(gone,other).recovery&&h.constraints(gone,other).speedFactor===0);
  assert.throws(()=>h.endTurn(gone,event(gone,other,'end-turn',actor,{turn:gone.turnNo})));
  const next=change(gone,other),rest=h.endTurn(next,event(next,other,'end-turn',actor,{turn:next.turnNo}));
  eq(h.constraints(rest,other),null);
  assert(h.constraints(advance(n,60),other).recovery);
  return report(f,r,{extra:hash(sprint.lastHaste),recovery:hash(rest)});
}
module.exports={fixture,pay,scene,none,hash,cold,assert,eq,reject,event,change,replay,advance,dismiss,
  Conditions,p,report,test};
if(require.main===module){
  const all=process.argv.includes('--all');
  const cases=all?[test,...['slow','bestow-curse','blink','gaseous-form'].map(id=>require('./'+id+'.cjs').test)]:[test];
  console.log(JSON.stringify(cases.flatMap(run=>(all?['hero','ally']:['hero']).flatMap(actor=>
    (all?[3,4,5,6,7]:[3]).map(rank=>run(actor,rank)))),null,2));
}
