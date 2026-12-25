'use strict';
// No House grants. Only the signed-off ability, level and learning from
// a rebuilt builder fixture can enter the separate development book.
const assert=require('node:assert/strict');
const book=require('../campaign/mystic/index.cjs'),B=require('../campaign/mystic/more-starters.cjs');
let hits=0,wards=0;
for(const [id,spec] of Object.entries(B.opts)){
  if(spec.hold)continue;
  const author=B.author(),who=id==='exorcist'?'ally':'hero';
  const start=B.starter(author,id,who),{actor}=B.levels(author,start.row.actor);
  const c=author.context(actor),wardsOnly=id==='exorcist';
  const unit=(q,hp)=>({hp,maxHp:hp,place:'room',position:{q,r:0,z:0},saves:{con:0,int:0,dex:0}});
  const skill=wardsOnly?{id:'exp-mantle-of-pride',mode:'exp-exaltation'}:
    {id:'psychic-assault',mode:'psionic-blast',dice:[1,2,3,4,5]};
  const api=book.open({roster:{[who]:c},units:{[who]:unit(0,actor.hp),recipient:unit(1,40)},
    offers:{turn:{actor:who,kind:'start',event:true,verified:true,revision:0,clock:0,serial:1},
      cast:{actor:who,kind:'power',verified:true,revision:1,allowed:true,cost:5,...skill,
        target:'recipient',targetApproved:true,clear:true,visible:true,inReach:true}}});
  const state=api.observe(api.start(),{actor:who,offer:'turn',request:'begin',revision:0});
  const cmd={actor:who,offer:'cast',request:'confirm',revision:1};
  const q=api.quote(state,cmd);
  assert.equal(q.before,27);assert.equal(q.paid,5);assert.equal(state.seats[who].psi,27);
  const after=api.send(state,cmd);
  assert.equal(after.seats[who].psi,22);
  if(wardsOnly){assert.equal(after.units.recipient.temp,30);wards++}
  else{assert.equal(after.units.recipient.hp,25);hits++}
}
console.log('Disposable fifth-level book ·',hits,'paid attacks and',wards,'paid expansion ward passed');
