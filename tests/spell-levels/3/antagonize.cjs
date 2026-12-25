'use strict';
const A=require('../../spell-world/authority.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {assert,eq,cold,hash,none,reject,event,change,replay,p}=require('./catnap.cjs');
const h=require('../../../campaign/spell-levels/3/antagonize.cjs');
function scene(s,k){
  const frame=A.scene(s,k),ray=frame.ray;
  frame.ray=(from,to,target)=>{
    const line=ray(from,to,target);
    if(to.q===6||s.blind&&target==='watcher'&&from.q===0)line.visible=false;
    return line;
  };
  return frame;
}
function room(actor,rank,counter=false){
  const f=A.fixture(actor,h.id,rank,{build:h.handler,counter}),{s,a,other}=f;
  for(const u of Object.values(s.units))Object.assign(u,{maxHp:60,hp:60,ac:14,temp:0,resist:[],immune:[],conSave:0});
  s.units[other].position=p(6,0);
  s.units[other].melee={id:'strike',ordinary:true,only:true,reviewed:true,reach:5,attack:4,flat:2,
    count:1,sides:6,type:'bludgeoning',magical:false,permitted:{watcher:true}};
  delete a.touch;delete a.subject;
  Object.assign(a,{complete:true,victim:'watcher',reaction:true,strike:'strike',nextTurn:3});
  const engine=f.engine=create(library,scene,f.handlers);
  f.journal=()=>segment(library,scene,s,f.handlers,{execute(before,c,draw){
    if(c.kind==='respond')return engine.respond(before,c.command,draw);
    assert.equal(c.kind,'confirm');
    return engine.commit(before,c.choice,c.quote,c.replace,draw);
  }});
  return f;
}
function interrupt(actor,rank,kind,counterRank=rank){
  const f=room(actor,rank,true),{engine,other}=f;
  const {next,reader,rec}=A.pay(f);
  assert(next.interrupt);eq(next.units[other].hp,60);
  const command=engine.offers(next).find(c=>c.kind===kind&&(kind==='pass'||c.approval.rank===counterRank));
  assert(command);
  const resumed=reader.append(rec,{kind:'respond',command},()=>1);
  const resolved=reader.restore(cold(resumed));
  eq(resolved,resumed.state);
  if(kind==='pass'){
    assert(resolved.last.local.report.melee&&!resolved.turn.reactions[other]);
  }else if(counterRank===rank){
    assert(resolved.last.countered&&!resolved.last.local&&!h.penalty(resolved,other));
    eq(resolved.units[other].hp,60);
  }else{
    assert(!resolved.turn.reactions[other]&&!resolved.last.local.report.melee&&h.penalty(resolved,other));
    eq(resolved.units[other].hp,60-rank-1);
  }
  return hash(resumed);
}
function test(actor,rank){
  const f=room(actor,rank),{q,s,a,other,engine}=f;
  const t=s.units[other],m=t.melee,card=s.casters[actor].components.items[0];
  card.type='other';reject(f);card.type='rogue-card';
  t.position=p(7,0);reject(f);t.position=p(6,0);
  s.blocked=6;reject(f);delete s.blocked;
  s.blind=true;reject(f);delete s.blind;
  a.victim=other;reject(f);a.victim='watcher';
  m.ordinary=false;reject(f);m.ordinary=true;
  m.permitted.watcher=false;reject(f);m.permitted.watcher=true;
  const quote=engine.quote(s,q);
  assert(!JSON.stringify(quote).includes('watcher'));
  const stale=cold(s);stale.turn.reactions[other]=false;
  assert.throws(()=>engine.commit(stale,q,quote,null,()=>1));
  const hit=(sides,i)=>sides===20?i===0?1:10:sides===6?4:3;
  const {next:n,rec}=A.pay(f,hit),result=n.last.local.report;
  eq(n.turn.actions,0);eq(n.casters[actor].components.items[0],card);
  eq(result.delta.damage,3*(rank+1));eq(result.melee.delta.damage,6);
  assert(!n.turn.reactions[other]&&n.turn.reactions[actor]&&!h.penalty(n,other));
  eq(n.units.watcher.hp,54);eq(n.last.rolls.length,rank+4);
  const critical=A.pay(f,(sides,i)=>sides===20?i===0?1:20:2).next;
  eq(critical.last.local.report.melee.delta.damage,6);assert(critical.last.local.report.melee.attack.crit);
  const resisted=A.pay(f,d=>d===20?20:3).next;
  eq(resisted.last.local.report.delta.damage,Math.floor(3*(rank+1)/2));
  assert(resisted.turn.reactions[other]&&!h.penalty(resisted,other));
  const miss=A.pay(f,()=>1).next;
  assert(!miss.turn.reactions[other]&&!miss.last.local.report.melee.attack.passes&&!h.penalty(miss,other));
  eq(miss.units.watcher.hp,60);
  s.turn.reactions[other]=a.reaction=false;a.victim=null;
  const blocked=A.pay(f,()=>1).next;
  eq(h.penalty(blocked,other),1);
  const turn=change(blocked,other),penalty=v=>event(v,other,'attack-roll',actor,{turn:v.turnNo,next:true});
  assert.throws(()=>h.nextAttack(turn,{...penalty(turn),next:false}));
  const one=replay(turn,v=>h.nextAttack(v,penalty(v)));
  assert(one.disadvantage===1&&!h.penalty(one.state,other));
  assert.throws(()=>h.nextAttack(one.state,penalty(one.state)));
  const sooner=change(blocked,actor);
  assert(!h.penalty(sooner,other));
  const due=change(turn,actor);
  eq(h.penalty(due,other),0);assert.throws(()=>h.nextAttack(due,penalty(due)));
  const expired=h.expire(due,event(due,actor,'start-turn',actor,{turn:due.turnNo}));eq(expired.antagonized,{});
  s.turn.reactions[other]=a.reaction=true;s.units.watcher.position=p(4,0);
  const distant=A.pay(f,()=>1).next;
  assert(h.penalty(distant,other)&&distant.turn.reactions[other]);
  s.units.watcher.position=p(5,0);a.victim='watcher';
  s.antagonized={[other]:[{caster:actor,instance:1,startedTurn:1,untilTurn:3}]};
  const penalized=A.pay(f,(d,i)=>d===20?i===0?1:i===rank+2?19:3:2).next;
  eq(penalized.last.local.report.melee.attack.die,[19,3]);
  assert(!h.penalty(penalized,other)&&penalized.units.watcher.hp===60);
  delete s.antagonized;
  t.hp=1;
  const down=A.pay(f,()=>1).next;
  assert(h.penalty(down,other)&&down.turn.reactions[other]);
  const pool='slot-'+rank;
  return {id:h.id,actor,rank,action:s.turn.actions-n.turn.actions,
    debit:s.casters[actor].pools[pool].remaining-n.casters[actor].pools[pool].remaining,
    counter:interrupt(actor,rank,'counter'),pass:interrupt(actor,rank,'pass'),
    ...(rank>3?{spentReaction:interrupt(actor,rank,'counter',3)}:{}),rolls:n.last.rolls.map(x=>x.value),restored:hash(rec),
    success:hash(resisted.last),unable:hash(blocked.antagonized),consumed:hash(one),reach:hash(distant.last)};
}
module.exports={test};
if(require.main===module){
  const all=process.argv.includes('--all');
  console.log(JSON.stringify((all?['hero','ally']:['hero']).flatMap(actor=>
    (all?[3,4,5,6,7]:[3]).map(rank=>test(actor,rank))),null,2));
}
