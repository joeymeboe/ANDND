// One disposable paid probe, optional matched counter and pass, then
// deterministic replay across all admitted actors and slot ranks.
'use strict';
const A=require('../../spell-world/authority.cjs');
const {handler}=require('../../../campaign/spell-rulings/identity.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {assert,eq,cold,hash,none,reject,event,change,replay,advance,dismiss,Conditions,p}=require('../3/catnap.cjs');
const h=require('../../../campaign/spell-levels/6/tashas-otherworldly-guise.cjs');
function fixture(actor,rule,rank,counter=false){
  const f=A.fixture(actor,rule.id,rank,{build:lookup=>handler(rule.id,lookup),counter});
  const {s,q,a}=f;
  for(const u of Object.values(s.units))Object.assign(u,{hp:50,maxHp:80,resist:[],immune:[],temp:0,
    conSave:1,saves:{con:1,cha:0,wis:0},exhaustion:0});
  q.targets=[];delete a.touch;delete a.subject;
  if(rule.casting[1]==='minute')s.context='field';
  if(rule.material?.minCopper){
    const item=s.casters[actor].components.items[0];
    item.type=rule.material.id;a.item=item.id;
  }
  return f;
}
function pay(f,draw=none,reply=null){
  const {s,q,a,engine}=f,{actor}=q,pool='slot-'+q.rank;
  const raw=cold(s),quote=engine.quote(s,q),long=quote.seconds>0;
  eq(s,raw);
  const stale=cold(s);stale.units[actor].position=p(2,0);
  assert.throws(()=>engine.commit(stale,q,quote,null,none));
  assert.throws(()=>engine.quote(s,{...q,decision:'missing'}));
  a.reviewed=false;assert.throws(()=>engine.commit(s,q,quote,null,none));delete a.reviewed;
  const reader=long?segment(library,A.scene,s,f.handlers):f.journal();
  const command={kind:'confirm',choice:q,quote,replace:null};
  let rec=reader.append(reader.begin(),command,draw);
  const started=reader.restore(cold(rec));eq(started,rec.state);
  assert.throws(()=>reader.append(rec,command,none));eq(s,raw);
  if(long){
    assert(started.pending);eq(started.casters,s.casters);
    const elapsed={kind:'elapsed',seconds:quote.seconds,interrupt:false,revision:started.revision};
    const cancel=reader.append(rec,{...elapsed,seconds:6,interrupt:true},none);
    const off=reader.restore(cold(cancel));eq(off.casters,s.casters);eq(off.effects,[]);assert(!off.pending);
    a.changed=true;assert.throws(()=>reader.append(rec,elapsed,none));delete a.changed;
    rec=reader.append(rec,{...elapsed,seconds:6},none);
    rec=reader.append(rec,{...elapsed,seconds:quote.seconds-6,revision:rec.state.revision},draw);
  }else if(reply){
    assert(started.interrupt);eq(started.effects,[]);
    const cmd=engine.offers(started).find(c=>c.kind===reply&&(reply==='pass'||c.approval.rank===q.rank));
    assert(cmd);
    rec=reader.append(rec,{kind:'respond',command:cmd},draw);
    eq(rec.state.casters[f.other].pools[pool].remaining,s.casters[f.other].pools[pool].remaining-Number(reply==='counter'));
  }
  const next=reader.restore(cold(rec));eq(next,rec.state);
  eq(next.clock-s.clock,quote.seconds);
  eq(next.casters[actor].pools[pool].remaining,s.casters[actor].pools[pool].remaining-1);
  eq(next.casters[actor].components,s.casters[actor].components);
  if(reply==='counter'){assert(next.last.countered);eq(next.effects,[])}
  else eq(next.last.local.id,q.id);
  return {next,rec,started};
}
function dispel(s,actor){
  const link=require('../../../campaign/spell-engine/links.cjs').event;
  const {spell,caster,instance,rank,target}=s.effects[0];
  const mask={kind:'suppress',source:{spell,caster,instance,rank,target},revision:s.revision,
    reviewed:true,by:'field',until:null};
  const hidden=link(s,mask,none);assert(hidden.effects[0].suppressed);
  const back=link(hidden,{...mask,kind:'restore',revision:hidden.revision},none);
  eq(back.effects,s.effects);
  const off=link(s,{kind:'dispel',actor,target,reviewed:true,revision:s.revision,rank,mod:4},none);
  eq(off.effects.length,s.effects.length-1);
  return off;
}
function report(f,r,extra={}){
  const {q,s}=f,n=r.next,pool='slot-'+q.rank;
  const pairs=f.room?{counter:hash(pay(f.room(),none,'counter').rec),pass:hash(pay(f.room(),()=>1,'pass').rec)}:{};
  const dispelled=n.effects.length?dispel(n,f.other).lastDispel.results[0].ended:null;
  return {id:q.id,actor:q.actor,rank:q.rank,elapsed:n.clock-s.clock,dispelled,
    action:s.turn.actions-r.started.turn.actions,bonus:s.turn.bonus&&!r.started.turn.bonus,
    reaction:s.turn.reactions[q.actor]&&!r.started.turn.reactions[q.actor],
    debit:s.casters[q.actor].pools[pool].remaining-n.casters[q.actor].pools[pool].remaining,
    rolls:n.last.rolls.map(x=>x.value),links:n.effects.filter(x=>x.spell===q.id).length,
    restored:hash(r.rec),...pairs,...extra};
}
function priced(f){
  const {s,q,a}=f,item=s.casters[q.actor].components.items[0],was=a.item;
  a.item='other';reject(f);a.item=was;
  item.copper--;reject(f);item.copper++;
}
function room(actor,rank,counter=false){
  const f=fixture(actor,h,rank,counter);f.a.plane='lower';return f;
}
function test(actor,rank){
  const f=room(actor,rank),{a}=f;
  priced(f);a.plane='other';reject(f);a.plane='lower';
  const r=pay(f),n=r.next;
  assert(!n.turn.bonus&&n.turn.actions===1);
  const t=h.traits(n,actor);
  eq(t.damageImmunities,['fire','poison']);eq(t.conditionImmunity,'poisoned');
  eq(t.ac,2);eq(t.flight,40);
  const {damage,apply}=require('../../../campaign/spell-engine/attacks.cjs');
  const target=cold(n);
  target.units[actor].conditions.push({kind:'poisoned',id:'poison'});
  assert(!Conditions.traits(target,actor).poisoned);
  target.units[actor].ac=12;
  const [check]=apply(target,{actor:f.other,id:'fire-bolt'},{attack:4,hit:{sides:10,count:1,type:'fire'}},
    {ids:[actor],cover:[0]},()=>9);
  eq(check.attack.dc,14);assert(!check.attack.passes);
  damage(target,{id:actor},{sum:8,type:'fire'},{},none);eq(target.units[actor].hp,50);
  const attack={kind:'attack',actor,weapon:true,count:1,extraAttack:false,replace:true,ability:'dex'};
  const first=h.attacks(n,attack);eq(first.count,2);eq(first.damageModifier,first.attackModifier);
  assert.throws(()=>h.attacks(n,{...attack,ability:'wis'}));
  eq(h.attacks(n,{...attack,count:3,extraAttack:true,replace:false}),{magical:true,count:3});
  assert(!h.traits(dismiss(n,actor),actor)&&!h.traits(advance(n,60),actor));
  a.plane='upper';const bright=pay(f).next,upper=h.traits(bright,actor);
  eq(upper.damageImmunities,['radiant','necrotic']);eq(upper.conditionImmunity,'charmed');
  assert(Conditions.immunities(bright,actor).has('charmed'));
  damage(bright,{id:actor},{type:'radiant',sum:8},{},none);eq(bright.units[actor].hp,50);
  f.room=()=>room(actor,rank,true);
  return report(f,r,{physical:hash(first),upper:hash(upper)});
}
module.exports={fixture,pay,priced,report,dispel,assert,eq,none,cold,hash,p,reject,event,change,replay,advance,
  dismiss,Conditions,test};
if(require.main===module){
  const all=process.argv.includes('--all');
  const cases=all?[test,...['tensers-transformation','magic-jar','planar-ally','soul-cage'].map(id=>require('./'+id+'.cjs').test)]:[test];
  console.log(JSON.stringify(cases.flatMap(run=>(all?['hero','ally']:['hero']).flatMap(actor=>
    (all?[6,7]:[6]).map(rank=>run(actor,rank)))),null,2));
}
