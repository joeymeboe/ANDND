'use strict';
const {test}=require('node:test');
const {assert,point,setup,paid,cold}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/2/misty-step.cjs');
const award=require('../../../campaign/dm-spell-awards.cjs');
const {digest}=require('../../../campaign/dm-spell-lists.cjs');
const no=()=>assert.fail('unexpected die');
function aim(actor,rank,context){
  const f=setup(h,actor,rank,context);
  f.q.targets=[];f.q.decision=f.s.localChoice.token;
  Object.assign(f.s.localChoice,{kind:'destination',place:'room',position:point(6),landAllowed:true,arrivalReviewed:true});
  return f;
}
for(const actor of ['hero','ally']){
  test(actor+' · earned bonus cast and cold confirmation through rank seven',()=>{
    for(const context of ['board','field','room'])for(let rank=2;rank<=7;rank++){
      const f=aim(actor,rank,context),out=paid(f,no);
      assert.equal(out.turn.actions,1);assert(!out.turn.bonus&&out.turn.bonusCast);
      assert.deepEqual(out.units[actor].position,point(6));assert.deepEqual(out.units[f.other],f.s.units[f.other]);
      assert.equal(out.revision,f.s.revision+1);assert.deepEqual(out.effects,[]);
    }
  });
  test(actor+' · an authorized reward is an action without spending a class slot',()=>{
    const {s,q,engine}=aim(actor,2,'room');
    const proof={actor,instance:'gift',group:'dmg-reward-468',verified:true,revision:digest};
    const state=award.issued(proof),[offer]=award.offers(proof,state,actor);
    const p=s.casters[actor];p.components.canSpeak=false;
    assert.throws(()=>engine.quote(s,q));
    assert.throws(()=>award.project(p,proof,state,offer));
    s.casters[actor]=award.project(p,proof,state,offer,true);
    Object.assign(s,{spellAwards:[{proof,state}],awardsActive:true});
    Object.assign(q,{mode:'use',provider:offer.provider});
    const quote=engine.quote(s,q);assert.equal(quote.kind,'action');assert.equal(quote.seconds,0);
    const out=engine.commit(s,q,quote,null,no);
    const settled=award.settle(s,out,q);
    assert.deepEqual(out.units[actor].position,point(6));assert.equal(out.turn.actions,0);assert(out.turn.bonus);
    assert.deepEqual(settled.state.casters[actor].pools,p.pools);assert.equal(settled.cost.after,0);
    for(const wrong of [null,'bonus',undefined]){
      const bad=cold(s),g=bad.casters[actor].grants.at(-1);
      if(wrong===undefined)delete g.activation;else g.activation=wrong;
      assert.throws(()=>engine.commit(bad,q,quote,null,no));
    }
  });
  test(actor+' · ordinary grants cannot replace timing, landing or scene authority',()=>{
    const {s,q,engine,other}=aim(actor,2,'room'),quote=engine.quote(s,q);
    for(const change of [
      n=>{n.casters[actor].grants.find(g=>g.id===h.id&&g.rank===2).activation='action'},
      n=>{n.blocked=true},n=>{n.units[other].position=point(6)},n=>{n.localChoice.position=point(5)},
      n=>{n.localChoice.position=point(8)},n=>{n.localChoice.landAllowed=false},
      n=>{n.localChoice.place='outside'},n=>{n.localChoice.actor=other},n=>{n.sceneStamp='changed'}
    ]){
      const n=cold(s);change(n);const before=cold(n);
      assert.throws(()=>engine.commit(n,q,quote,null,no));assert.deepEqual(n,before);
    }
  });
}
