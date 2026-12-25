'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {board,paid,release,ev,advance,cold,seats,one,Summons}=require('../3/conjure-animals.cjs');
const rule=require('../../../campaign/spell-levels/6/conjure-fey.cjs');
function run(){
  const records=[];
  for(const k of seats)for(const rank of one(rule.id).castRanks)for(const form of ['fey','fey-beast']){
    const f=board(rule,k,rank);
    Object.assign(f.proof,{profile:form==='fey'?'sprite':'pony',form,positions:[f.open[0]]});
    const out=paid(f,60,[[20,12]]),name=ev(out).group,g=out.summons[name],target=g.members[0];
    eq(g.initiative,form==='fey'?16:12);eq(out.units[target].hp,form==='fey'?2:11);
    const order=ev(out,{targets:[target],heard:[target],order:'guard',verbal:true,aligned:true});
    assert.throws(()=>Summons.command(out,{...order,aligned:false}));
    const ordered=Summons.command(cold(out),order);
    eq(ordered.turn,out.turn);assert.throws(()=>release(ordered));
    const lost=release(ordered,'focus');
    eq(lost.units[target].team,'enemy');eq(lost.summons[name].orders,{});
    assert.throws(()=>Summons.command(lost,{...order,revision:lost.revision}));
    eq(Summons.turn(lost,ev(lost,{target,round:1,initiative:g.initiative})).lastSummonTurn.order,'hostile');
    advance(lost,3599);assert(Summons.reconcile(lost).units[target]);
    advance(lost,1);eq(Summons.reconcile(lost).units,f.state.units);
    eq(release(ordered,'dispel').units,f.state.units);
    out.units[target].hp=0;eq(Summons.reconcile(out).units,f.state.units);
    f.state.summonSheets[f.proof.profile].cr=rank+1;
    assert.throws(()=>f.engine.quote(f.state,f.q));
    records.push([k,rank,'field',form]);
  }
  return {id:rule.id,records,uncontrolledSeconds:3600};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
