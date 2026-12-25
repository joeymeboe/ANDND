'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {paid,seats,one,cold}=require('../3/conjure-animals.cjs');
const {setup,orders,reassert,lapse}=require('../3/animate-dead.cjs');
const rule=require('../../../campaign/spell-levels/6/create-undead.cjs');
function run(){
  const records=[];
  for(const k of seats)for(const rank of one(rule.id).castRanks){
    const n=rank===6?3:4;
    for(const mode of ['animate','reassert']){
      eq(rule.capacity(rank,mode),n);
      const f=setup(rule,k,rank,n),s=mode==='animate'?paid(f,60):reassert(f,rank);
      eq(s.effects,[]);assert(f.keys.every(x=>s.units[x].form==='ghoul'&&s.units[x].ac===12));
      if(mode==='animate'){orders(f,s,120);lapse(f,s)}
      const {state:x,q,engine,keys}=f;
      const items=y=>y.casters[k].components.items;
      for(const change of [y=>items(y)[2].quantity--,y=>items(y)[2].copper--,y=>items(y)[1].owner=f.other,
        y=>items(y)[0].quantity=0,y=>y.places.garden.nights.moon.start=y.clock+1,
        y=>y.casters[k].grants=[]]){
        const bad=cold(x);change(bad);assert.throws(()=>engine.quote(bad,q));
      }
      const dawn=cold(x);dawn.places.garden.nights.moon.end=dawn.clock+60;
      const held=engine.commit(dawn,q,engine.quote(dawn,q),null,assert.fail);
      assert.throws(()=>engine.progress(held,held.revision,60,false,assert.fail));
      if(mode==='animate'){
        x.units[keys[0]].remains='bones';assert.throws(()=>engine.quote(x,q));
      }
      records.push([k,rank,'field',mode,n]);
    }
    const extra=setup(rule,k,rank,n+1);assert.throws(()=>extra.engine.quote(extra.state,extra.q));
  }
  return {id:rule.id,records,night:true,commandFeet:120,retainedPerBodyCp:15000};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
