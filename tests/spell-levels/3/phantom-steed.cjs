'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {board,paid,ev,advance,cold,seats,one,p,Summons}=require('./conjure-animals.cjs');
const rule=require('../../../campaign/spell-levels/3/phantom-steed.cjs');
function make(k,rank){
  const f=board(rule,k,rank);
  f.site.groundReviewed=true;f.site.ground=f.site.cells;f.site.steedLooks=['dappled'];
  Object.assign(f.proof,{profile:'steed',rider:k,appearance:'dappled',positions:[p(2,3)]});
  f.state.units[k].speed=30;
  f.state.casters[k].components.items.push({type:'book',id:'manual',quantity:1,owner:k,copper:0});
  return f;
}
function run(){
  const records=[];
  for(const k of seats)for(const rank of one(rule.id).castRanks){
    const f=make(k,rank),out=paid(f,60),name=ev(out).group,g=out.summons[name],target=g.members[0];
    eq(out.units[target].hp,13);eq(out.units[target].width,2);eq(out.units[target].speed,100);
    const equip=at=>rule.equip(out,ev(out,{place:'garden',item:'bit',at})).summons[name].tack;
    eq(equip(p(5,3)).length,3);eq(equip(p(5,0)).length,2);
    const status=rule.status(out,ev(out));eq([status.miles,status.fastMiles],[10,13]);
    const mount=ev(out,{kind:'mount',open:true,suitable:true});
    assert.throws(()=>rule.ride(out,{...mount,actor:f.other}));
    const ridden=rule.ride(cold(out),mount);
    eq(ridden.units[k].remaining,15);eq(ridden.units[k].position,ridden.units[target].position);
    const exit=state=>rule.ride(state,ev(state,{kind:'dismount',open:true,to:f.state.units[k].position}));
    assert.throws(()=>exit(ridden));
    const fading=rule.dismiss(ridden,ev(ridden));eq(fading.turn.actions,0);
    fading.turnNo++;advance(fading,59);
    assert.throws(()=>rule.status(fading,ev(fading)));
    const back=exit(fading);eq(back.units[k].remaining,0);
    advance(back,1);assert(!Summons.reconcile(back).units[target]);
    const hurt=cold(out);hurt.units[target].hp--;
    eq(Summons.reconcile(hurt).summons[name].fading,hurt.clock+60);
    advance(out,3600);eq(Summons.reconcile(out).summons[name].fading,out.clock+60);
    advance(out,60);eq(Summons.reconcile(out).units,f.state.units);
    records.push([k,rank,'field','slot']);
  }
  for(const k of seats){
    const f=make(k,3);f.q.mode='ritual';
    eq(paid(f,660).casters,f.state.casters);
    f.state.units.guardian.position=p(3,4);assert.throws(()=>f.engine.quote(f.state,f.q));
    f.state.units.guardian.position=p(3,1);f.site.groundReviewed=false;
    assert.throws(()=>f.engine.quote(f.state,f.q));
  }
  return {id:rule.id,records,rituals:2,speed:100,fade:60};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
