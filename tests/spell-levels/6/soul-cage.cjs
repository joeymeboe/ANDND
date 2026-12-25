'use strict';
const {fixture,pay,priced,report,assert,eq,none,cold,hash,p,reject,event,change,replay,advance,dismiss}=require('./tashas-otherworldly-guise.cjs');
const h=require('../../../campaign/spell-levels/6/soul-cage.cjs');
const Timing=require('../../../game/spell-timing.js');
function test(actor,rank){
  const f=fixture(actor,h,rank),{s,a,q,other}=f,target='watcher';
  s.turn=Timing.trigger(Timing.next(s.turn,other),actor,1,rank);
  s.offeredReactions=[h.id];
  q.trigger=a.trigger=1;q.targets=[target];
  const t=s.units[target];
  Object.assign(t,{dead:true,hp:0,diedAt:s.clock,position:p(12,0)});
  s.witnessedDeaths={[actor]:{target,visible:true,at:s.clock,revision:s.revision,event:1,available:true}};
  const answer={actor,knownInLife:true,truthful:true,permitted:true,sentences:1,answer:'The bell rang.'};
  s.soulFacts={[target]:{questions:{bell:answer,unknown:{...answer,knownInLife:false}},
    sites:{landing:{place:'hall',position:p(1,0),seenInLife:true,authorized:true}}}};
  priced(f);t.position=p(13,0);reject(f);t.position=p(12,0);
  t.hidden=true;reject(f);t.hidden=false;t.type='fiend';reject(f);t.type='humanoid';
  t.diedAt--;reject(f);t.diedAt++;a.trigger=2;reject(f);a.trigger=1;
  const r=pay(f),n=r.next;
  assert(!n.turn.reactions[actor]&&h.captured(n,target)&&!h.captured(advance(n,28800),target));
  const use=(v,kind,extra={})=>event(v,actor,kind,actor,{target,item:a.item,...extra});
  const destroy=h.exploit(n,use(n,'destroy',{destroyed:true}),none);
  eq(destroy.casters[actor].components.items[0].quantity,0);assert(!h.captured(destroy,target));
  assert.throws(()=>h.exploit(n,use(n,'life'),()=>5));
  assert.throws(()=>h.exploit(n,use(n,'query',{question:'unknown'}),none));
  const query=v=>h.exploit(v,use(v,'query',{question:'bell'}),none);
  const heard=replay(n,query);eq(heard.witnesses[actor],[answer.answer]);assert(!heard.witnesses[other]);
  const next=change(heard,actor);
  const healed=h.exploit(next,use(next,'life'),()=>5);
  eq(healed.units[actor].hp,60);assert(!healed.turn.bonus);
  const opt=use(next,'borrow',{nextTurn:next.turnNo+2});
  const borrowed=h.exploit(next,opt,none);
  for(const kind of ['attack','save','check']){
    const once=h.loan(borrowed,use(borrowed,kind,{next:true}));
    assert(once.advantage);assert.throws(()=>h.loan(once.state,use(once.state,kind,{next:true})));
  }
  const due=change(change(borrowed,other),actor);
  assert(!h.loan(due,use(due,'expire')).advantage);
  const eyes=use(next,'eyes',{site:'landing',replace:null}),odd=cold(next);
  odd.places.hall.plane='elsewhere';assert.throws(()=>h.exploit(odd,eyes,none));
  const view=h.exploit(next,eyes,none);
  eq(view.turn.actions,0);eq(h.sensor(view,actor).place,'hall');assert(!h.sensor(view,other));
  assert(!h.sensor(advance(view,600),actor)&&h.captured(dismiss(view,actor),target));
  let end=healed;
  for(let use=3;use<=6;use++){
    end=query(end);eq(end.lastCage.uses,use);eq(h.captured(end,target),use<6);
  }
  assert.throws(()=>query(end));
  return report(f,r,{release:hash(end.lastCage),sensor:hash(h.sensor(view,actor)),healing:hash(healed.lastCage)});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',6)));
