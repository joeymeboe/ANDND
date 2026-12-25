'use strict';
const assert=require('node:assert/strict');
const {fixture}=require('../spell-world/authority.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
// One earned room cast per effect. Reopen the same private segment without
// new draws or an additional turn debit.
function room(h,actor='hero'){
  const f=fixture(actor,h.id,0,{build:h.handler});
  const {q,s}=f;
  q.mode='cantrip';
  for(const u of Object.values(s.units))Object.assign(u,{hp:45,maxHp:45,saves:{int:2,con:2,dex:2}});
  return f;
}
function cast(f,values){
  const {q,s,engine,journal}=f;
  const quote=engine.quote(s,q),reader=journal();
  assert.equal(quote.pool,null);
  const record=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},(d,i)=>{
    assert.equal(d,values[i][0]);return values[i][1];
  });
  const next=reader.restore(cold(record));
  assert.deepEqual(next,record.state);
  assert.deepEqual(next.last.rolls,values.map(([sides,value])=>({sides,value})));
  assert.equal(next.turn.actions,0);
  assert.deepEqual(next.casters,s.casters);
  return next;
}
module.exports={room,cast,cold};
