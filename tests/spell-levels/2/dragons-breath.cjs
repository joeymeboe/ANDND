'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {pilot,library}=require('../../spell-engine/pilot.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {scene,none}=require('../../spell-world/authority.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const Timing=require('../../../game/spell-timing.js');
const cold=x=>JSON.parse(JSON.stringify(x)),p=q=>({q,r:0,z:0});
function fixture(h,actor,rank){
  const {state:s,choice,other}=pilot(actor),self=h.level===7,recipient=self?actor:other;
  const {caster,record}=earned(actor,h.id);
  assert.equal(record.cls,'wizard');assert(record.ranks.includes(rank));
  const item={id:'material',owner:actor,quantity:1,...self?
    {type:'dragon-statuette',copper:50000}:{type:'components',copper:0}};
  s.casters[actor]={...caster,components:{canSpeak:true,freeHands:1,armorProficient:true,
    focusTypes:[],items:[item]}};
  const cells=Array.from({length:14},(_,i)=>p(i));
  Object.assign(s,{turnNo:1,sceneStamp:'room.1',places:{room:{cells}}});
  for(const [k,x] of [[actor,0],[other,1],['guardian',self?12:4]])
    Object.assign(s.units[k],{position:p(x),place:'room',hp:100,maxHp:100,hasMouth:true,saves:{dex:0}});
  s.units.guardian.hidden=true;
  const q={...choice,id:h.id,decision:'breath',rank,targets:self?[]:[recipient]};
  s.localChoice={actor,spell:h.id,token:q.decision,rank,stamp:s.sceneStamp,reviewed:true,
    revision:s.revision,...self?{point:p(1)}:{recipient,element:'cold'}};
  const engine=create(library,scene,[h]);
  function run(draw){
    const quote=engine.quote(s,q);
    assert.throws(()=>engine.quote(s,{...q,point:p(1)}));
    const stale=cold(s);
    if(self)stale.localChoice.point=null;
    else stale.localChoice.element='acid';
    assert.throws(()=>engine.commit(stale,q,quote,null,none));
    const journal=segment(library,scene,s,[h],{execute(state,c,die){
      if(c.kind==='confirm')return engine.commit(state,c.choice,c.quote,null,die);
      assert.equal(c.kind,'fixture-next-turn');
      const n=cold(state);
      n.turn=Timing.next(n.turn,recipient);n.turnNo++;n.revision++;
      return h.use(n,scene(n,recipient),c.event,die);
    }});
    const cast=journal.append(journal.begin(),{kind:'confirm',choice:q,quote},draw);
    const paid=cast.state,pool='slot-'+rank,link=h.active(paid,recipient);
    assert.equal(paid.casters[actor].pools[pool].remaining,s.casters[actor].pools[pool].remaining-1);
    assert.equal(link.caster,actor);assert.equal(link.target,recipient);assert.equal(link.until,60);
    assert.deepEqual(paid.casters[actor].components,s.casters[actor].components);
    assert.equal(paid.turn.actions,1);assert(!paid.turn.bonus&&paid.turn.bonusCast);
    const event={actor:recipient,point:p(self?1:2),instance:link.instance,turn:2,
      revision:paid.revision+1,reviewed:true,stamp:s.sceneStamp};
    assert.throws(()=>h.use(paid,scene(paid,recipient),{...event,turn:1,revision:paid.revision},none));
    const log=journal.append(cast,{kind:'fixture-next-turn',event},draw);
    const result=journal.restore(cold(log));
    assert.deepEqual(result,log.state);
    assert.deepEqual(result.casters,paid.casters);assert(!result.turn.bonusCast&&!result.turn.otherCast);
    assert.throws(()=>h.use(result,scene(result,recipient),{...event,revision:result.revision},none));
    const expired=advance(result,60);
    assert(!h.active(expired,recipient));
    return {paid,result,expired};
  }
  return {s,q,engine,run,other,item};
}
module.exports={fixture};
if(require.main===module)test('Dragon’s Breath · willing recipient spends action, original caster pays and concentrates',()=>{
  const h=require('../../../campaign/spell-levels/2/dragons-breath.cjs');
  const {s,q,engine,other,run}=fixture(h,'hero',5);
  s.units[other].hasMouth=false;assert.throws(()=>engine.quote(s,q));s.units[other].hasMouth=true;
  s.units[other].willing=false;assert.throws(()=>engine.quote(s,q));s.units[other].willing=true;
  s.units.guardian.resist=['cold'];
  const {paid,result}=run(d=>d===6?3:1);
  assert.deepEqual(paid.last.rolls,[]);
  const {events,rolls}=result.lastBreath;
  assert.equal(result.turn.actions,0);assert(result.turn.bonus);
  assert.deepEqual(rolls.map(r=>r.sides),[6,6,6,6,6,6,20]);
  assert.deepEqual(events.map(e=>e.id),['guardian']);
  assert.equal(events[0].save.dc,s.casters.hero.dc);
  assert.equal(events[0].part.type,'cold');assert.equal(result.units.guardian.hp,91);
});
