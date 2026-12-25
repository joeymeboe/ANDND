'use strict';
// One rank, one paid cast and one journal restore per manipulation example.
const {site,assert,point:p,cold,sha}=require('../../dm-spell-ceremony.cjs');
const {scene,follow,next,Conditions,Links}=require('../../dm-spell-agents.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
function example(h,actor,rank,prepare,tape){
  const f=site(h,actor,rank,'board'),{s,q,a}=f;
  s.turnNo=1;s.turn.reactions.guardian=true;
  a.contactFree=true;
  prepare(f);
  const quote=create(library,scene,[h]).quote(s,q),reader=segment(library,scene,s,[h]);
  const record=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},(n,i)=>{
    assert.equal(n,tape[i][0]);return tape[i][1];
  });
  const cast=reader.restore(cold(record));
  assert.deepEqual(cast,record.state);
  assert.equal(cast.last.rolls.length,tape.length);
  const slot='slot-'+rank;
  assert.equal(cast.casters[actor].pools[slot].remaining,s.casters[actor].pools[slot].remaining-1);
  function report(end){
    assert.deepEqual(end.casters,cast.casters);
    console.log(JSON.stringify({id:q.id,actor,rank,journal:sha(record),end:sha(end)}));
  }
  return {...f,cast,report};
}
module.exports={example,assert,p,scene,follow,next,Conditions,Links};
if(require.main===module){
  const h=require('../../../campaign/spell-levels/2/spiritual-weapon.cjs');
  const {cast,actor,other,report}=example(h,'hero',4,({a,q,other})=>{
    q.targets=[other];Object.assign(a,{target:other,origin:p(6)});
  },[[20,15],[8,3],[8,4]]);
  assert.equal(cast.units[other].hp,109);
  assert(!cast.turn.bonus&&cast.turn.actions===1&&!cast.effects[0].concentration);
  assert.equal(cast.effects[0].until,60);
  const shifted=follow(h.move,next(cast,actor),'move',{origin:p(6),path:[7,8,9].map(p),target:'guardian'},
    n=>n===20?14:2);
  assert.equal(shifted.units.guardian.hp,112);
  assert(!shifted.turn.bonus&&shifted.turn.actions===1);
  assert.deepEqual(shifted.effects[0].origin,p(9));
  report(shifted);
}
