'use strict';
const assert=require('node:assert/strict');
const {fixture,pay}=require('./authority.cjs');
const {p}=require('./travel.cjs');
const {hash}=require('./knowledge.cjs');
function setup(h,actor,rank){
  const f=fixture(actor,h.id,rank,{build:h.handler}),{q,s,a,other}=f;
  q.targets=[];Object.assign(a,{complete:true,includeOrigin:false,direction:{q:1,r:0}});
  for(const u of Object.values(s.units))Object.assign(u,{hp:100,maxHp:100,saves:{dex:0,con:0}});
  s.units[other].position=p(4,0);s.units.watcher.hidden=true;
  return f;
}
function test(h,actor,rank){
  const f=setup(h,actor,rank),{a,s,q,engine,other}=f;
  const tidal=h.id==='tidal-wave',items=s.casters[actor].components.items;
  if(tidal){
    Object.assign(a,{flatGround:true,point:p(4,0),length:35,width:10,height:10});
    assert.throws(()=>engine.quote(s,q));a.length=10;
    for(const [k,x] of [['near',11],['far',12],['covered',9]])
      s.units[k]={place:'room',kind:'object',position:p(x,0),burning:true,protected:k==='covered'};
  }else{
    const type=rank%2?'ammunition':'thrown-weapon';
    items[0].type=type;Object.assign(a,{item:items[0].id,type,damageType:rank%2?'piercing':'slashing',canLaunch:true,magical:true});
    assert.throws(()=>engine.quote(s,q));a.magical=false;
    a.item='unfunded';assert.throws(()=>engine.quote(s,q));a.item=items[0].id;
  }
  assert(!JSON.stringify(engine.quote(s,q)).includes('watcher'));
  let saves=0;
  const {next,rec}=pay(f,d=>d===20?(saves++?1:20):3),amount=tidal?12:9;
  assert.equal(saves,2);assert.equal(next.last.rolls.length,tidal?6:5);
  assert.equal(next.units[other].hp,100-Math.floor(amount/2));assert.equal(next.units.watcher.hp,100-amount);
  if(tidal){
    assert.equal(next.units.watcher.conditions[0].kind,'prone');
    assert.deepEqual(next.units[other].conditions,[]);
    assert(!next.units.near.burning&&next.units.far.burning&&next.units.covered.burning);
  }else{
    assert.equal(next.last.local.report.events[0].part.type,a.damageType);
    assert.deepEqual(next.casters[actor].components.items,items);
  }
  return {actor,rank,amount,digest:hash(rec)};
}
module.exports={setup,test};
