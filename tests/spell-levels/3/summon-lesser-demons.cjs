'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {board,ev,paid,veto,release,advance,cold,seats,one,p,modes,Summons}=require('./conjure-animals.cjs');
const rule=require('../../../campaign/spell-levels/3/summon-lesser-demons.cjs');
function make(k,rank,mode,circle=false){
  const f=board(rule,k,rank,mode),{state:s,proof:o}=f;
  const outcomes=[2,4,8].map(n=>({profile:'manes',positions:f.open.slice(0,n*(rank>=6?2:1))}));
  Object.assign(o,{outcomes,contain:circle});
  if(circle){
    s.clock=86400;
    s.bloodProof={vial:{time:0,humanoid:true,reviewed:true}};
    s.casters[k].components.items=[{id:'vial',type:'fresh-humanoid-blood',owner:k,quantity:1,copper:0}];
    Object.assign(o,{vial:'vial',ground:true});
  }
  return f;
}
function run(){
  const records=[];
  for(const k of seats)for(const rank of one(rule.id).castRanks)for(const mode of modes){
    const f=make(k,rank,mode),face=1+modes.indexOf(mode)*2+seats.indexOf(k),draws=[[6,face],[20,12]];
    const out=paid(f,0,draws),name=ev(out).group,g=out.summons[name],target=g.members[0];
    eq(g.initiative,11);eq(g.members.length,[2,4,8][modes.indexOf(mode)]*(rank>=6?2:1));
    eq(out.units[target].team,'enemy');eq(out.units[target].hp,9);
    assert.throws(()=>Summons.command(out,ev(out,{verbal:true,heard:[target],order:'guard',targets:[target]})));
    const spent=Summons.turn(out,ev(out,{round:1,target,initiative:11,nearestReviewed:true}));
    eq(spent.lastSummonTurn.order,'pursue');
    assert(spent.lastSummonTurn.nearest.every(k=>!g.members.includes(k)));
    eq(release(out).units,f.state.units);
    if(mode==='field'&&rank===3)veto(f,draws);
    records.push([k,rank,mode,face,g.members.length]);
  }
  for(const k of seats){
    const f=make(k,3,'field',true),s=paid(f,0,[[6,2],[20,15]]),g=s.summons[ev(s).group];
    const count=x=>x.casters[k].components.items[0].quantity;
    eq(count(s),1);
    const target=g.members[0],a=s.units[k].position;
    const protection=ev(s,{demon:target,allowed:true,kind:'target',subject:k});
    assert(!rule.permits(s,protection));assert(!rule.permits(s,{...protection,kind:'circle'}));
    assert(rule.permits(s,{...protection,subject:f.other}));
    assert(!rule.permits(s,{...protection,subject:f.other,allowed:false}));
    s.units[target].position=p(a.q,4);
    const turn=ev(s,{target,round:1,nearestReviewed:true,initiative:g.initiative});
    assert.throws(()=>Summons.turn(s,{...turn,path:[a],open:true}));
    const pursued=Summons.turn(s,turn).lastSummonTurn;
    assert(!pursued.nearest.includes(k)&&pursued.nearest.includes(f.other));
    eq(count(release(s)),0);
    advance(s,3599);eq(count(Summons.reconcile(s)),1);
    advance(s,1);const gone=Summons.reconcile(cold(s));eq(count(gone),0);eq(Summons.reconcile(gone),gone);
    const {state:x,q,engine,proof}=f;
    for(const mutate of [z=>z.clock++,z=>z.bloodProof.vial.humanoid=false,z=>z.casters[k].components.items=[],
      z=>z.summonSheets.manes.demon=false,z=>z.summonSheets.manes.cr=0.5]){
      const bad=cold(x);mutate(bad);assert.throws(()=>engine.quote(bad,q));
    }
    proof.outcomes[2].positions.pop();assert.throws(()=>engine.quote(x,q));
  }
  return {id:rule.id,records,circles:2,maxGroup:16};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
