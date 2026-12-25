'use strict';
const assert=require('node:assert/strict');
const {Characters:C,Square:S,createTactics}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const L=require('../campaign/dm-house-lifecycle43.cjs');
const Power=require('../campaign/session-powers43.cjs');
const {yard}=require('./spell-house-return.cjs');
const H=C.house43,K=H.creator,play='4'.repeat(32);
const doc={...require('../campaign/square.json'),startLevel:1};
const cold=x=>JSON.parse(JSON.stringify(x));
function grow(h,seat){
  for(const level of [2,3]){
    const a=h.sheets[seat];
    let picks=H.level(a,level).picks;
    if(level===3){
      for(const key of ['book','learn','prepared']){
        const id='growth-spell-'+key;
        if(!picks[id])continue;
        picks[id][0]='darkvision';
        picks=H.level(a,level,picks).picks;
      }
    }
    const step={level,picks};
    H.checkAdvance(a,step);
    h.sheets[seat]=C.growth.apply(a,step);
  }
  if(h.sheets[seat].cls!=='sorcerer'){
    assert(!h.sheets[seat].prepared.includes('darkvision'));
    h.sheets[seat]=C.longRest(h.sheets[seat]);
  }
  h.actor=seat;
}
for(const [cls,seat] of [['wizard','hero'],['druid','ally'],['sorcerer','hero']]){
  const other=seat==='hero'?'ally':'hero',dm=yard(h=>grow(h,seat));
  const actors={[seat]:K.defaults(cls),[other]:K.defaults('fighter')};
  const partyBuild=K.party(actors.hero,{...actors.ally,name:'Pip'});
  const start=dm.start({play,partyBuild,seed:16});
  const find=(state,who)=>dm.scene(state).actions.filter(a=>a.target?.id==='darkvision'&&a.target.target===who);
  const choose=(state,action)=>dm.choose(state,{head:dm.head(state),id:action.id});
  const act=(state,op)=>choose(state,dm.scene(state).actions.find(a=>a.op===op));
  assert.equal(E.canSee(start.play,other),false);
  assert.deepEqual(find(start,other).map(a=>a.target.amount),[2],cls);
  const review=choose(start,find(start,other)[0]);
  const before=start.play.sheets[seat].slots;
  assert.deepEqual(review.play.sheets[seat].slots,before);
  const cancel=act(review,'cancel');
  assert(!cancel.play.buffs);
  assert.deepEqual(cancel.play.sheets[seat].slots,before);
  const done=act(dm.restore(cold(review),dm.head(review)),'confirm');
  const s=dm.restore(cold(done),dm.head(done)).play;
  assert.deepEqual(s.sheets[seat].slots,before.map((n,i)=>n-Number(i===1)));
  assert.equal(s.clock,6);assert.equal(E.canSee(s,other),true);
  assert(!find(done,other).length);
  assert(Power.describe(s,other).some(line=>line.startsWith('Darkvision')));
  const smoked=cold(s);smoked.world.smoke=['yard'];
  assert.equal(E.canSee(smoked,other),false);
  assert.throws(()=>choose(done,find(start,other)[0]));
  const aging=cold(s);
  E.tick(aging,28793,[]);assert(E.canSee(aging,other));
  E.tick(aging,1,[]);assert(!E.canSee(aging,other));
  const far=cold(start.play);far.members[other].position[1]=4;
  Power.create(E).options(far,(op,key)=>assert(!(key.id==='darkvision'&&key.target===other)));
  const map=require('./class-board54.cjs').actors(doc,1832,actors.hero.cls,s.partyBuild);
  map.actors=cold(s.sheets);
  Object.assign(map,L.enter(cold(s),{party:['hero','ally']}));
  const T=createTactics(S.map(doc).adapter(map)),b=T.create(map,map.floor);
  assert.deepEqual(b.units[other].buffs,s.buffs);
  assert.equal(T.buffs({...b,result:'withdrawal'})[0].left,4798);
}
console.log('PASS Darkvision · real level 3 choices, both seats, rank, cost, cancel, stale, reload, smoke, expiry and board carry.');
