'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const K=require('../../../campaign/game-runtime.cjs').Characters.house43.creator;
const {fixture}=require('./journey54.cjs');
const f=fixture({partyBuild:K.party(K.defaults('tarocchi'),K.defaults('wizard'))}),{dm}=f;
f.train();
const pick=(kind,n=0)=>f.act(f.offers().filter(a=>a.target?.id===kind).at(n));
pick('cards-force-menu');pick('cards-rank',10);pick('cards-force',-1);pick('cards-select');pick('cards-cancel');
f.reach('mine-den-patrol-charge');
let chosen=[];
for(let n=0;n<8;n++){
 const opts=f.offers(),s=f.state,actor=s.play.actor;
 const seen=new Set(chosen.map(c=>c.id));
 console.log(actor,[...new Set(opts.map(x=>x.target?.spell))]);
 for(const opt of opts){
  const {spell:id,payment}=opt.target??{};
  if(!payment||seen.has(id))continue;
  seen.add(id);
  const head=dm.head(s);
  assert(dm.view(s).actions.some(v=>v.id===opt.id));
  let next=dm.choose(s,{head,id:opt.id});
  if(next.play.pending)next=dm.choose(next,{head:dm.head(next),id:dm.scene(next).actions.find(a=>a.op==='confirm').id});
  assert(!next.play.sheets[actor].cards.hand.includes(payment.card));
  assert(!next.play.sheets[actor].cards.pile.includes(payment.card));
  const after=dm.head(next);
  assert.deepEqual(dm.restore(JSON.parse(JSON.stringify(next)),after),next);
  assert.throws(()=>dm.choose(next,{head,id:opt.id}));
  chosen.push({id,head,after,card:payment.card,restored:true,stale:true});
 }
 const g=s.play.fight;
 const d=p=>Math.min(...g.origins.filter(Boolean).map(q=>Math.max(Math.abs(q[1]-p[1]),Math.abs(q[2]-p[2]))));
 const step=opts.filter(a=>a.target?.action==='move').sort((a,b)=>d(a.target.key)-d(b.target.key))[0];
 if(!step||d(step.target.key)>=d(s.play.members[actor].position))break;
 f.act(step);
}
console.log(chosen.map(x=>x.id));
for(const id of ['scorching-ray','chill-touch','shocking-grasp','fireball','misty-step'])assert(chosen.some(r=>r.id===id),id);
fs.writeFileSync('private/architecture-audit/5.4/code/cards.json',JSON.stringify(chosen,null,1)+'\n');
