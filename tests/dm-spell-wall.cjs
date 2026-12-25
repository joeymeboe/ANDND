'use strict';
// Shared synthetic survey. Each consumer tests a distinct paid path.
const base=require('./dm-spell-containment.cjs');
const {assert,p,cold,no,worlds}=base;
const {setup}=require('./dm-spell-instant.cjs');
const timing=require('../game/spell-timing.js');
const {create}=require('../campaign/spell-decision.cjs');
const {earned}=require('./dm-spell-earned.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const counter=require('../campaign/spell-levels/3/counterspell.cjs');
const {sha}=require('./dm-spell-ceremony.cjs');
function build(h,actor,rank){
  const f=setup(h,actor,rank,h.id==='wall-of-light'?'board':'room');
  const {s,other,q}=f;
  s.turn=timing.start(actor,[actor,other,'guardian']);s.turnNo=s.turnSerial=1;
  for(const u of Object.values(s.units))Object.assign(u,{ac:12,saves:{dex:0,con:0},speed:30});
  const a=f.a=s.localChoice;
  q.targets=[];q.decision=a.token;
  Object.assign(a,{place:'room',contactFree:true,surveyed:true});
  const {cells,links}=s.places.room;
  if(h.id==='wall-of-light'){
    for(let i=0;i<32;i++)cells.push({...p(i),z:1});
    Object.assign(a,{origin:p(7),length:20,along:{q:1,r:0,z:0},up:{q:0,r:0,z:1}});
    s.units.guardian.hidden=true;
    s.units[other].saves.con=40;
  }else{
    for(let i=0;i<32;i++)for(const r of [1,2]){
      const x={...p(i),r},y={...p(i),r:r-1};
      cells.push(x);
      for(const [from,to] of [[x,y],[y,x]])links.push({from,to,feet:5,walk:true,spread:true});
    }
    // This pocket has one normal exit through the proposed cut.
    s.places.room.links=links.filter(({from,to})=>from.r!==to.r||from.q!==7&&to.q!==7);
    s.units.guardian.width=2;
    Object.assign(a,{origin:p(2),axis:'r',profile:'vertical',panels:10,width:10,thickness:3,mergedStone:true,
      supported:true,unsupportedFeet:0,clearance:true,enclosureReviewed:true,
      pushes:[{id:'guardian',position:{...p(10),r:1}}],
      enclosed:[{id:other,attempt:true,react:true,escapes:true,approvedPath:true,path:[{...p(7),r:1}]}]});
  }
  return f;
}
function deny({s,q,engine},fn){
  const t=cold(s);fn(t.localChoice,t);
  assert.throws(()=>engine.quote(t,q));
}
function report(f,out,detail){
  const {s,q}=f;
  console.log(JSON.stringify({id:q.id,actor:q.actor,rank:q.rank,context:s.context,paid:1,draws:out.last.rolls.length,
    digest:sha(out),...detail}));
}
if(require.main===module){
  const h=require('../campaign/spell-levels/5/wall-of-light.cjs');
  const {s,q,other,actor}=build(h,'ally',5);
  s.casters[other]={...cold(earned(other,counter.id).caster),components:s.casters[other].components};
  s.counterOffers={[other]:[actor]};
  const engine=create(library,worlds,[h,counter]),approval=engine.quote(s,q);
  const pending=engine.commit(s,q,approval,null,no),offers=engine.offers(pending);
  const veto=engine.respond(cold(pending),offers.find(o=>o.approval?.rank===5),no);
  assert(veto.last.countered&&!veto.effects.length);
  assert.equal(veto.casters[actor].pools['slot-5'].remaining,s.casters[actor].pools['slot-5'].remaining-1);
  const pass=offers.find(o=>o.kind==='pass');
  const stale=cold(pending);stale.localChoice.length=10;
  assert.throws(()=>engine.respond(stale,pass,no));
  const resumed=engine.respond(cold(pending),pass,()=>1);
  assert(resumed.last.local.id===h.id);
  console.log(JSON.stringify({id:h.id,actor,rank:q.rank,context:s.context,counter:true,changedSurveyRefused:true,
    resumed:sha(resumed)}));
}
module.exports={...base,deny,build,report};
