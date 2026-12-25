'use strict';
const A=require('../../spell-world/authority.cjs');
const {pay,assert,eq,none,cold,hash,p,reject,event,change,replay,advance}=require('./tashas-otherworldly-guise.cjs');
const h=require('../../../campaign/spell-levels/6/programmed-illusion.cjs');
function room(actor,rank,counter=false){
  const f=A.fixture(actor,h.id,rank,{build:h.handler,counter}),{s,a,q,other}=f;
  q.targets=[];delete a.touch;delete a.subject;
  a.at=p(24,0);a.program='cue';
  s.units[other].investigation=2;
  s.places.room.programs={cue:{approved:true,actors:[actor],harmless:true,trigger:'bell',medium:'audible',
    seconds:300,feet:[30,5,5],cells:[p(23,0),p(24,0)],cues:[{at:0,look:'A flag.',sound:null},
    {at:5,look:'A folded flag.',sound:'A rustle.'}]}};
  s.casters[actor].components.items=[{id:'wool',owner:actor,type:'fleece',quantity:1,copper:1},
    {id:'dust',owner:actor,type:'jade-dust',quantity:1,copper:2500}];
  return f;
}
function test(actor,rank){
  const f=room(actor,rank),{s,a,other,q}=f,source=s.places.room.programs.cue;
  a.at=p(25,0);reject(f);a.at=p(24,0);
  source.seconds++;reject(f);source.seconds--;
  source.feet[0]++;reject(f);source.feet[0]--;
  source.medium='thought';reject(f);source.medium='audible';
  const [wool,dust]=s.casters[actor].components.items;
  wool.quantity=0;reject(f);wool.quantity=1;dust.copper--;reject(f);dust.copper++;
  assert(!JSON.stringify(f.engine.quote(s,q)).includes('bell'));
  const r=pay(f),n=r.next;
  eq(n.turn.actions,0);eq(n.units,s.units);
  const command=(v,k,kind,extra={})=>event(v,k,kind,actor,{place:'room',...extra});
  const signal=v=>command(v,actor,'trigger',{position:p(17,0),medium:'audible',occurred:v.clock,match:'bell',observed:true});
  const view=(v,k=other,permitted={look:true,sound:true})=>h.view(v,command(v,k,'view',{permitted}));
  eq(view(n),null);
  for(const bad of [{position:p(16,0)},{medium:'visual'},{match:'wrong'},{observed:false},{occurred:99}])
    assert.throws(()=>h.trigger(n,{...signal(n),...bad}));
  const fired=replay(n,t=>h.trigger(t,signal(t)));
  eq(view(fired),{look:'A flag.'});
  const mid=change(advance(fired,5),other),examine=command(mid,other,'examine',{perceived:true});
  eq(view(mid,other,{sound:true}),{sound:'A rustle.'});eq(view(mid,other,{}),null);
  const fail=h.discern(mid,examine,()=>14),known=replay(mid,t=>h.discern(t,examine,()=>15));
  eq(fail.turn.actions,0);eq(known.turn.actions,0);
  assert(!view(fail).transparent&&view(known).transparent&&view(known).hollow&&!view(known,actor).transparent);
  const touch=command(mid,other,'contact',{perceived:true,witnessed:true,physical:true});
  assert.throws(()=>h.discern(mid,{...touch,physical:false},none));
  const found=h.discern(mid,touch,none);assert(view(found).transparent&&found.turn.actions===1);
  const off=advance(known,295);eq(view(off),null);
  const early=advance(off,599);assert.throws(()=>h.trigger(early,signal(early)));
  const ready=advance(early,1),again=h.trigger(ready,signal(ready));
  assert(view(again).transparent&&!view(again,actor).transparent);
  const dispel=command(again,other,'dispel',{targetApproved:true,succeeded:true,effect:again.effects[0].target});
  assert.throws(()=>h.dispel(again,{...dispel,succeeded:false}));
  const gone=h.dispel(again,dispel);eq(gone.effects,[]);assert.throws(()=>h.trigger(gone,signal(gone)));
  if(rank===6){
    source.medium='visual';
    const watched=pay(f).next;
    const visual={...signal(watched),medium:'visual'};
    assert.throws(()=>h.trigger(watched,signal(watched)));
    eq(view(h.trigger(watched,visual)),{look:'A flag.'});
  }
  const pool='slot-'+rank;
  return {id:h.id,actor,rank,action:s.turn.actions-n.turn.actions,
    debit:s.casters[actor].pools[pool].remaining-n.casters[actor].pools[pool].remaining,restored:hash(r.rec),inspection:hash(known.lastInvestigation),
    replay:hash(again),counter:hash(pay(room(actor,rank,true),none,'counter').rec),
    pass:hash(pay(room(actor,rank,true),none,'pass').rec)};
}
module.exports={assert,eq,none,cold,hash,p,reject,event,change,replay,advance,test};
if(require.main===module){
  const all=process.argv.includes('--all');
  const results=(all?['hero','ally']:['hero']).flatMap(actor=>(all?[6,7]:[6]).map(rank=>test(actor,rank)));
  if(all)for(const actor of ['hero','ally'])for(const [rank,mode] of [[6,'slot'],[7,'slot'],[6,'ritual']])
    results.push(require('./drawmijs-instant-summons.cjs').test(actor,rank,mode));
  console.log(JSON.stringify(results,null,2));
}
