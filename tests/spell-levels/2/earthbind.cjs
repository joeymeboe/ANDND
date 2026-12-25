'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture:base,scene:read,none}=require('../../spell-world/authority.cjs');
const {p,rail,grid}=require('../../spell-world/geometry.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
function scene(s,k){
  const view=read(s,k);
  for(const u of view.entities)if(s.units[u.id].kind==='object')u.kind='object';
  return view;
}
function fixture(h,actor,rank,height=5){
  const {s,q,other}=base(actor,h.id,rank,{build:()=>h});
  const rows=Array.from({length:height+1},(_,z)=>rail(6,0,z)),{cells,links,connect}=grid(rows);
  for(let i=1;i<rows.length;i++)for(let j=0;j<6;j++)connect(rows[i-1][j],rows[i][j]);
  Object.assign(s.places.room,{cells,links});
  s.roundNo=1;
  for(const u of Object.values(s.units))Object.assign(u,{weightLb:160,airborne:false,grounded:true,
    saves:{str:0,con:0},remaining:30});
  const proof={place:'room',floor:p(1,0),floorReviewed:true,contactFree:true};
  s.localChoice={token:q.decision,actor,revision:s.revision,spell:q.id,rank,stamp:s.sceneStamp,
    reviewed:true,target:other,...proof};
  const engine=create(library,scene,[h]);
  function paid(draw=none){
    const quote=engine.quote(s,q),before=cold(s),stale=cold(s);
    stale.localChoice.floorReviewed=false;
    assert.throws(()=>engine.commit(stale,q,quote,null,none));
    const journal=segment(library,scene,s,[h]);
    const record=journal.append(journal.begin(),{kind:'confirm',choice:q,quote,replace:null},draw);
    const n=journal.restore(cold(record)),pool='slot-'+rank;
    assert.deepEqual(n,record.state);assert.deepEqual(s,before);
    assert.equal(n.turn.actions,0);assert.equal(n.casters[actor].pools[pool].remaining,
      s.casters[actor].pools[pool].remaining-1);
    return n;
  }
  return {s,q,other,engine,proof,paid};
}
module.exports={fixture,p,cold,scene,none,Links};
if(require.main===module)test('Earthbind · paid cast, two measured descent intervals and speed recovery',()=>{
  const h=require('../../../campaign/spell-levels/2/earthbind.cjs');
  const {s,other,paid,proof}=fixture(h,'hero',2,14);
  Object.assign(s.units[other],{airborne:true,grounded:false,position:p(1,0,14),otherFlight:true});
  const n=paid(d=>{assert.equal(d,20);return 1});
  assert.equal(n.units[other].position.z,2);assert(h.descending(n,other));
  assert.equal(h.flight(n,other,80),0);assert(n.units[other].otherFlight);
  const step=t=>h.round(t,{...proof,kind:'round',actor:other,reviewed:true,stamp:t.sceneStamp,
    revision:t.revision,instance:2,round:t.roundNo});
  assert.throws(()=>step(n));
  const grounded=step({...n,roundNo:2});
  assert(!h.descending(grounded,other));assert(grounded.units[other].grounded);
  assert.deepEqual(grounded.units[other].position,p(1,0));assert(!grounded.pendingFall);
  assert.equal(grounded.units[other].hp,s.units[other].hp);
  assert.equal(h.flight(grounded,other,80),0);
  assert.equal(h.flight(Links.advance(grounded,60),other,80),80);
});
