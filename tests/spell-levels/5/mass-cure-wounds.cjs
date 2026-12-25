'use strict';
const assert=require('node:assert/strict');
const h=require('../../../campaign/spell-levels/5/mass-cure-wounds.cjs');
const {cold,seats,start,confirm}=require('../../dm-spell-upper.cjs');
const {library:lib}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const point=q=>({q,r:0,z:0});
function scene(s){
  const cells=Array.from({length:22},(_,i)=>point(i));
  return {id:'test',revision:s.revision,cells,entities:Object.entries(s.units).map(([id,u])=>({
    id,kind:'creature',team:'ally',position:u.position})),known:(_,k)=>!s.units[k].hidden,
    knownPoint:(_,p)=>p.q!==11,ray:(_,p)=>p.q===10?{clear:false,visible:false,cover:Infinity}:
      {clear:true,visible:true,cover:p.q===18?2:0}};
}
let n=0;
for(const actor of seats)for(const rank of [5,6,7])for(const context of ['board','field','room']){
  const f=start(actor,h.id,rank,context),{state:s,q,other}=f;
  const engine=f.engine=create(lib,scene,[h]);
  for(const [id,x,type] of [[other,18],['guardian',12],['excluded',13,'construct'],['shade',15,'undead'],
    ['friend',6],['seven',7],['eight',8],['wall',10],['secret',9],['far',19]]){
    s.units[id]={...cold(s.units[other]),position:point(x),type:type||'humanoid',hp:1,maxHp:60,hidden:id==='secret'};
  }
  q.point=point(12);q.targets=[other,'excluded','friend','guardian','shade','seven'];
  const v=h.preview(scene(s),actor,q.point);
  assert(!v.ids.some(k=>['secret','far','wall'].includes(k)));
  const clear=cold(s);delete clear.units.secret;
  assert.deepEqual(v,h.preview(scene(clear),actor,q.point));
  assert.deepEqual(engine.quote(clear,q),engine.quote(s,q));
  const b=h.bind(scene(s),actor,h.spec({rank}).target,q.targets,q.point);
  assert.deepEqual(b.result.ids,q.targets);
  assert.deepEqual(b.result.cover,[2,0,0,0,0,0]);
  assert.deepEqual(b.positions.slice(1),q.targets.map(k=>s.units[k].position));
  const next=confirm(f,d=>{assert.equal(d,8);return 3});
  assert.equal(next.last.rolls.length,rank-2);
  for(const id of Object.keys(s.units)){
    const restored=[other,'friend','guardian','seven'].includes(id);
    assert.equal(next.units[id].hp,s.units[id].hp+(restored?3*(rank-2)+4:0));
  }
  for(const targets of [[],[other,other],['wall'],['secret'],['far'],[...q.targets,'eight']])
    assert.throws(()=>engine.quote(s,{...q,targets}));
  for(const p of [point(13),point(11)])assert.throws(()=>engine.quote(s,{...q,point:p,targets:[other]}));
  const moved=cold(s);moved.units[other].position=point(17);
  assert.throws(()=>engine.commit(moved,q,engine.quote(s,q),null,()=>assert.fail('stale draw')));
  n++;
}
console.log('Mass Cure Wounds',n,'selected subset, exact sphere, cover order, shared dice and exclusions, private twin, stale movement');
