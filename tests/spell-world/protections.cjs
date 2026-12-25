'use strict';
// Joined host checks on the current writers' files. No proposal loader.
const assert=require('node:assert/strict');
const {setup,cold,hash}=require('./knowledge.cjs');
const {p,grid,rail}=require('./geometry.cjs');
const {load}=require('./pilot.cjs');
const {start,confirm,noRoll}=require('../spell-levels/3/protection-from-energy.cjs');
const {begin,refresh,leg}=require('../../campaign/spell-world/stride.cjs');
const {area}=require('../../campaign/spell-world/movement.cjs');
const {commitContact}=require('../../campaign/spell-world/path.cjs');
const {bind}=require('../../campaign/spell-world/targets.cjs');
const guard=require('../../campaign/spell-levels/3/spirit-guardians.cjs');
const freedom=require('../../campaign/spell-levels/4/freedom-of-movement.cjs');
const {damage}=require('../../campaign/spell-engine/attacks.cjs');
const g=grid([rail(10)]);
function speed(actor){
  const {s,other}=setup(actor);
  const source={caster:'guardian',spell:guard.id,rank:3,instance:1,dc:14,concentration:true,
    alignment:'neutral',start:100,until:700};
  const free={caster:other,target:actor,spell:freedom.id,rank:4,instance:2,start:100,until:106};
  Object.assign(s,{effects:[source,free],areas:{mud:area([p(3,0)],{difficult:true})},turnNo:2});
  Object.assign(s.units[actor],{position:p(4,0),place:'room',hp:50,maxHp:50});
  Object.assign(s.units.guardian,{position:p(0,0),place:'room'});
  Object.assign(s.units[other],{position:p(3,0),place:'hall'});
  const placed=guard.register(s,{revision:s.revision,cells:g.cells,known:()=>true,
    ray:()=>({clear:true,visible:true})},'spirits',source,['guardian']);
  const at=begin(placed,actor,30);
  const walk=b=>leg(b,g,b.revision,p(3,0)).world;
  const pool=b=>[b.stride.spent,b.units[actor].remaining];
  const denied=cold(at);denied.units[other].place='room';assert.throws(()=>walk(denied));
  denied.units[other].occupies=false;assert.deepEqual(pool(walk(denied)),[5,25]);
  denied.areas.mud.barrier=true;assert.throws(()=>walk(denied));
  const expired=walk({...at,clock:106});assert.deepEqual(pool(expired),[10,5]);
  const off=cold(at);off.effects[1].suppressed=true;assert.deepEqual(pool(walk(off)),[10,5]);
  const hit=walk(at);assert.deepEqual(pool(hit),[5,25]);assert(hit.pendingContacts);
  const {world}=commitContact(cold(hit),hit.revision,guard.contact,d=>d===8?3:10);
  assert.equal(world.units[actor].hp,41);
  world.units[actor].conditions=[{kind:'grappled',id:'grip',magical:false}];
  const held=refresh(world);assert.deepEqual(pool(held),[5,0]);
  const pay={revision:held.revision,actor,turn:held.turnNo,condition:'grip'};
  const released=freedom.escape(cold(held),pay);assert.deepEqual(pool(released),[10,20]);
  assert.throws(()=>freedom.escape(released,pay));
  return hash(released);
}
function sight(actor,mode){
  const {state:s,other,geometry:g,scene}=load(actor,mode,false);
  const e={target:other,caster:actor,spell:'greater-invisibility',rank:4,instance:1,
    condition:'invisible',conditionId:'veil',start:100,until:160};
  s.clock=100;s.effects=[e];g.objects[0].carriedBy=other;
  const see=(id=other,sight=true)=>bind(scene(s,actor),actor,{kind:'either',range:30,sight},[id]);
  assert.throws(()=>see());assert.throws(()=>see('book'));see(other,false);
  delete g.objects[0].carriedBy;see('book');
  g.objects[0].wornBy=other;assert.throws(()=>see('book'));
  g.perceives=(k,id)=>k===actor&&id===other;see();assert.throws(()=>see('book'));
  delete g.perceives;e.suppressed=true;see();e.suppressed=false;s.clock=160;see();
  if(mode==='room'){
    g.perceives=()=>true;s.clock=100;
    for(const ray of g.rays)if(ray.to.q===s.units[other].position.q)
      Object.assign(ray,{visible:false,clear:false,cover:null});
    assert.throws(()=>see());assert.throws(()=>see(other,false));
  }
  return mode;
}
function resistance(actor){
  const f=start('protection-from-energy',actor,3,'room'),s=confirm(f,noRoll),id=f.other;
  const hurt=b=>{const e={id};damage(b,e,{type:'fire',sum:9},{},noRoll);return e.delta.damage};
  assert.equal(hurt(cold(s)),4);
  const at=cold(s);at.clock=s.effects[0].until;
  assert.equal(hurt(at),9);
  return hash(s.effects);
}
console.log(JSON.stringify(['hero','ally'].map(actor=>({actor,speed:speed(actor),
  sight:['room','board'].map(m=>sight(actor,m)),energy:resistance(actor)}))));
