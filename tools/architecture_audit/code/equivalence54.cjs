'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {fixture}=require('./journey54.cjs');
const {Characters:C,createTactics,Square}=require('../../../campaign/game-runtime.cjs'),K=C.house43.creator;
const dm=require('../../../campaign/dm-house43.cjs').open(),out='private/architecture-audit/5.4/';
const rows=JSON.parse(fs.readFileSync(out+'ui/before-class-activation/earned.json')).rows.filter(r=>r.phase==='encounter');
const classes=Object.keys(K.classes),evidence=[];
for(let i=0;i<classes.length;i++){
 const partyBuild=K.party(K.defaults(classes[i]),K.defaults(classes[(i+1)%classes.length]));
 const f=fixture({partyBuild},dm);
 for(const level of [1,5]){if(level===5)f.train();for(const k of ['hero','ally','hero'])if(k!==f.state.play.actor)f.act(f.offers().find(a=>a.op==='switch'))} f.reach('mine-den-patrol-charge');
 const s=f.state.play;if(!s.fight)continue;
 const k=s.actor,r=rows[evidence.length];
 assert.equal(dm.head(f.state),r.head);
 const m={...require('../../../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
 const seed=k==='hero'?1356:2;
 const input={actors:structuredClone(s.sheets),members:s.fight.party,seed,floor:m.encounter.floor,foe:{q:3,r:1},positions:{hero:{q:2,r:1},ally:{q:2,r:2}}};
 const T=createTactics(Square.map(m).adapter(input));
 let b;
 for(let j=0;j<500;j++){
  b=T.create({...input,seed:seed+j},input.floor);
  if(T.owner(b)===k&&!b.pending)break;
 }
 assert.equal(T.owner(b),k);
 const field=[...new Set(f.offers().map(x=>x.target?.spell||x.target?.mode||x.target?.id||x.target?.action))];
 const missing=T.actions(b).filter(a=>!a.reason&&!field.includes(a.id));
 const diff={head:r.head,cls:r.cls,slot:k,missing:missing.map(a=>a.id),field};
 const types=new Set();diff.casts=[];
 for(const opt of f.offers()){
  const a=opt.target;
  if(!['room-spell','field-cast'].includes(a?.action)||types.has(a.spell))continue;
  types.add(a.spell);
  try{
   const choose=(st,id)=>dm.choose(st,{head:dm.head(st),id});
   let next=choose(f.state,opt.id);
   if(next.play.pending)next=choose(next,dm.scene(next).actions.find(a=>a.op==='confirm').id);
   const cost=a.aim?.slot||a.slot;
   if(cost)assert.equal(next.play.sheets[k].slots[cost-1],s.sheets[k].slots[cost-1]-1);
   assert(next.play.ending||!next.play.fight||dm.scene(next).actions.length);
   const view=dm.view(next);assert.equal(view.head,dm.head(next));
   assert.equal(dm.head(dm.restore(JSON.parse(JSON.stringify(next)),view.head)),view.head);
   diff.casts.push({id:a.spell,head:dm.head(next),slot:cost||0});
  }catch(e){console.error('FAIL',r.cls,a.spell,e.message,e.stack.split('\n')[1]);process.exitCode=1}
 }
 console.log('CAST',r.cls,[...types].join(','));
 const bonus={barbarian:'rage',monk:'step-of-the-wind',rogue:'cunning-dash'}[r.cls];
 if(bonus){
  assert(!r.offers.some(q=>q.id===bonus));
  const act=f.offers().find(a=>a.target?.action===bonus);assert(act);
  const actor=s.sheets[k],before=structuredClone(actor.resources),turns=require('../../../campaign/encounter-turns.cjs');
  const old=turns.remaining(s,k),head=dm.head(f.state),stale=f.state;
  f.act(act);f.resume();
  const after=f.state.play;
  assert(after.fight.bonus&&!after.fight.used);
  assert(!f.offers().some(q=>q.target?.action===bonus));
  assert.throws(()=>dm.choose(f.state,{id:act.id,head}));
  assert.equal(dm.head(stale),head);
  if(bonus!=='rage')assert.equal(turns.remaining(after,k),old+turns.speed(after,k));
  const expect={...before};if(bonus==='rage')expect.rage--;
  if(r.cls==='monk')expect.ki--;
  assert.deepEqual(after.sheets[k].resources,expect);
  diff.activation={bonus,paid:true,restored:true,staleRefused:true};
 }
 if(r.cls==='barbarian'){
  const before=b.units[k].resources.rage;
  const next=T.step(b,k,{kind:'act',aim:{action:'rage'}});
  assert.equal(next.units[k].resources.rage,before-1);assert(next.units[k].rageUntil);
  diff.ragePaid=true;
 }
 evidence.push(diff);console.log(r.cls,diff.missing.join(','));
}
assert.equal(evidence.length,rows.length);
fs.writeFileSync(out+'code/activation.json',JSON.stringify(evidence,null,1));
