'use strict';
const assert=require('node:assert/strict');
const {setup,cold}=require('./knowledge.cjs');
const {grid,rail,p}=require('./geometry.cjs');
const {begin,refresh,leg}=require('../../campaign/spell-world/stride.cjs');
const {run,commitContact}=require('../../campaign/spell-world/path.cjs');
const {area}=require('../../campaign/spell-world/movement.cjs');
const guard=require('../../campaign/spell-levels/3/spirit-guardians.cjs');
const g=grid([rail(10)]),out=[];
const scene=s=>({revision:s.revision,cells:g.cells,known:()=>true,ray:()=>({clear:true,visible:true})});
for(const actor of ['hero','ally']){
  function start(x,base=30){
    const {s,other}=setup(actor);
    const src={caster:'guardian',spell:guard.id,rank:3,instance:1,dc:14,concentration:true,
      alignment:'neutral',until:700};
    Object.assign(s,{effects:[src],areas:{},turnNo:2});
    Object.assign(s.units[actor],{position:p(x,0),hp:50,maxHp:50,saves:{wis:0}});
    s.units.guardian.position=p(0,0);s.units[other].position=p(9,0);
    const placed=guard.register(s,scene(s),'spirits',src,['guardian']);
    assert.throws(()=>begin(placed,other,base));
    return begin(placed,actor,base);
  }
  const pool=s=>[s.units[actor].position.q,s.stride.spent,s.units[actor].remaining];
  const walk=(s,x)=>leg(cold(s),g,s.revision,p(x,0)).world;
  function settle(s){
    const {world}=commitContact(s,s.revision,guard.contact,d=>d===8?3:10);
    assert.equal(world.units[actor].hp,41);
    return refresh(world);
  }
  const at=start(7),after=walk(walk(walk(at,6),5),4);
  assert.deepEqual(pool(after),[4,15,15]);
  const paused=walk(after,3);assert.deepEqual(pool(paused),[3,20,0]);
  assert.throws(()=>walk(paused,2));
  const halted=settle(paused);assert.throws(()=>walk(halted,2));
  assert.throws(()=>begin(halted,actor,30));
  assert.throws(()=>refresh({...halted,sceneStamp:'stale'}));
  const off=refresh({...halted,clock:700});assert.deepEqual(pool(off),[3,20,10]);
  const leave=walk(start(3),4);assert.deepEqual(pool(leave),[4,5,25]);
  const crossed=walk(leave,3);assert.throws(()=>walk(crossed,4));
  const resumed=walk(settle(crossed),4);assert.deepEqual(pool(resumed),[4,15,15]);
  const again=walk(resumed,3);assert(!again.pendingContacts);assert.deepEqual(pool(again),[3,20,0]);
  const sand=start(4);sand.areas.sand=area([p(3,0)],{difficult:true});
  const slow=walk(sand,3);assert.deepEqual(pool(slow),[3,10,5]);
  const slowExit=start(3);slowExit.areas.sand=area([p(4,0)],{difficult:true});
  assert.deepEqual(pool(walk(slowExit,4)),[4,10,20]);
  const limit=walk(walk(walk(start(6),5),4),3);
  assert.deepEqual(pool(limit),[3,15,0]);
  assert.throws(()=>walk(settle(limit),4));
  const stuck=cold(leave);stuck.units[actor].conditions=[{id:'grip',kind:'grappled'}];
  assert.throws(()=>walk(stuck,5));assert.deepEqual(pool(refresh(stuck)),[4,5,0]);
  const push=run(leave,g,{revision:leave.revision,subject:actor,kind:'forced',feet:5,path:[p(3,0)]});
  const forced=refresh(push.world);assert.deepEqual(pool(forced),[3,5,10]);
  const swept=cold(leave);swept.units.guardian.position=p(1,0);
  const charged=refresh(guard.refresh(swept,scene(swept),'spirits'));
  assert.deepEqual(pool(charged),[4,5,10]);assert(!charged.pendingContacts);
  const odd=start(3,25);assert.deepEqual(pool(odd),[3,0,12]);
  assert.deepEqual(pool(walk(odd,4)),[4,5,20]);
  assert.throws(()=>leg(leave,g,at.revision,p(5,0)));
  assert.throws(()=>walk({...leave,turnNo:3},5));
  const carried=cold(forced);carried.units[actor].hp=0;
  assert.equal(refresh(carried).units[actor].remaining,0);
  assert.deepEqual(pool(at),[7,0,30]);
  out.push({actor,lateEntry:pool(halted),expired:pool(off),exit:pool(leave),resumed:pool(resumed),
    reentry:pool(again),difficult:pool(slow),forced:pool(forced),sweep:pool(charged),odd:pool(odd)});
}
console.log(JSON.stringify(out));
