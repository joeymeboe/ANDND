'use strict';
const assert=require('node:assert/strict');
const {setup,p,cold}=require('./travel.cjs');
const {hash}=require('./knowledge.cjs');
const {pilot}=require('../spell-engine/pilot.cjs');
const {cross}=require('../../campaign/spell-world/passage.cjs');
const {knock}=require('../../campaign/spell-world/objects.cjs');
const {area,step}=require('../../campaign/spell-world/movement.cjs');
const {adapt}=require('../../campaign/spell-world/scene.cjs');
const {wall}=require('../../campaign/spell-world/space.cjs');
const shelter=require('../../campaign/spell-levels/3/leomunds-tiny-hut.cjs');
const guard=require('../../campaign/spell-levels/3/spirit-guardians.cjs');
function origin(actor){
  const {s,other}=setup(actor,'knock',2);
  const {state}=pilot(actor);s.turn=state.turn;s.casters=state.casters;
  s.context='field';s.turnNo=1;s.areas={mud:area([p(2,0)],{difficult:true})};
  s.units.door={position:p(1,0),place:'room',kind:'object',occupies:false,closable:true,closed:true,
    passage:'doorway',fasteners:[],arcaneLock:{caster:'watcher',allow:[],suppressedUntil:0}};
  s.units.book={position:p(1,0),place:'room',kind:'object',occupies:false,carriedBy:other};
  s.witnesses={[actor]:['note'],[other]:[]};
  return {s,other};
}
function frame(s,k){
  const id=s.units[k].place,cells=s.places[id].cells;
  const rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
  return adapt(s,{id,cells,rays,mode:s.context,feet:5,
    observers:{[k]:{cells,ids:Object.keys(s.units)}}},k);
}
function walk(s,k,xs,kind='walk'){
  return step(s,s.places[s.units[k].place],{kind,revision:s.revision,subject:k,feet:20,path:xs.map(x=>p(x,0))});
}
function check(actor){
  const {s,other}=origin(actor);
  const lookup=b=>{
    const from=b.units[actor].place,out=from==='room',to=out?'hall':'room';
    return {tap:{actor,revision:b.revision,stamp:b.sceneStamp,from,to,
      nextStamp:to+'-'+b.revision,mode:out?'room':'field',allowed:true,discovered:true,passable:true,
      door:'door',passage:'doorway',edge:p(1,0),exit:p(1,0),seconds:5,
      arrivals:[actor,other].map((id,i)=>({id,start:p(i,0),position:p(i,0)}))}};
  };
  const cmd=b=>({actor,id:'tap',stamp:b.sceneStamp,revision:b.revision});
  const go=(b,table=lookup)=>cross(b,cmd(b),table,frame);
  assert.throws(()=>go(s));
  const e={...cmd(s),kind:'resolved',spell:'knock',rank:2,targets:['door'],instance:'sound'};
  const {state:b}=knock(s,e,{...e,place:'room',target:'door',lock:'arcane',clear:true,authorized:true,accessible:true,visible:true});
  assert.equal(b.units[actor].place,'room');
  for(const field of ['discovered','allowed','passable']){
    const bad=lookup(b);bad.tap[field]=false;assert.throws(()=>go(b,()=>bad));
  }
  for(const change of [u=>u.places.hall.authorized=false,u=>u.pendingContacts=[{}],
    u=>u.focusSave={actor},u=>u.steelWind={},u=>u.banishmentTransit={away:{}},
    u=>u.turn.held[actor]={cast:{}},u=>u.effects.push({spell:'investiture-of-wind',until:u.clock+2}),
    u=>u.effects.push({spell:'hold-person',suppressed:true,linkMask:{sources:[{until:u.clock+5}]}}),
    u=>u.units[other].willing=false,u=>u.units[other].position=p(3,0),
    u=>u.turn.prompt={kind:'release'},u=>u.effects.push({spell:'fly',target:actor,until:u.clock+5}),u=>u.units.door.fasteners.push({engaged:true}),
    u=>Object.assign(u.units.watcher,{place:'hall',position:p(1,0)})]){
    const c=cold(b);change(c);assert.throws(()=>go(c));
  }
  assert.throws(()=>cross(b,{...cmd(b),to:'hall'},lookup,frame));
  const source={caster:actor,spell:guard.id,rank:3,instance:8,dc:14,alignment:'neutral',
    start:b.clock,until:b.clock+10,concentration:true};
  b.effects.push(source);
  const a=guard.register(b,frame(b,actor),'aura',source,[actor,other]);
  const at=go(a),view=frame(at,other);
  assert(!view.known(other,'watcher'));assert(!view.entities.some(u=>u.id==='door'));
  assert(view.known(other,'book'));assert.equal(at.units.book.place,'hall');
  assert.equal(at.areas.aura.place,'hall');assert.equal(at.areas.mud.place,'room');
  assert.equal(walk(at,other,[2]).world.units[other].remaining,10);
  assert.throws(()=>cross(at,cmd(a),lookup,frame));
  assert.throws(()=>go({...at,clock:700}));
  const back=go(at),restore=go(cold(go(cold(a))));
  assert.deepEqual(back,restore);assert.equal(back.clock,110);assert.deepEqual(back.witnesses,s.witnesses);
  assert(!back.areas.aura);assert.equal(back.units.watcher.place,'room');
  assert.equal(back.units.book.place,'room');assert.equal(walk(back,other,[2]).world.units[other].remaining,5);
  assert.equal(back.units.door.arcaneLock.suppressedUntil,700);
  return hash(back);
}
function boundary(actor){
  const {s,other}=origin(actor);
  for(const u of Object.values(s.units))u.largerThanMedium=false;
  const e={actor,revision:s.revision,stamp:s.sceneStamp,kind:'resolved',spell:shelter.id,
    targets:[],rank:3,option:'blue',instance:'hut'};
  const n=shelter.apply(s,e,{...e,place:'room',static:true,complete:true,colorChoices:['blue'],
    flatFloor:true,cells:s.places.room.cells});
  const from=p(0,0),to=p(5,0);
  const inside=frame(n,actor).ray(from,to,'watcher'),outside=frame(n,'watcher').ray(to,from,actor);
  assert(inside.visible&&!inside.clear&&!outside.visible&&!outside.clear);
  const forced=walk(n,'watcher',[4,3,2],'forced');
  assert.equal(forced.world.units.watcher.position.q,3);assert.equal(forced.events.at(-1).reason,'stopped');
  assert.throws(()=>walk(forced.world,'watcher',[2]));
  const alone=cold(n);alone.units[other].position=p(8,0);alone.areas={};alone.units[actor].remaining=30;
  const returned=walk(alone,actor,[1,2,3,2,1,0]).world;
  assert.deepEqual(returned.shelters,{});assert(frame(returned,actor).ray(from,to,'watcher').clear);
  const wallState=wall(returned,returned.revision,'screen',{place:'room',edges:[[p(0,0),p(1,0)]]});
  wallState.units[actor].remaining=5;assert.throws(()=>walk(wallState,actor,[1]));
  return hash(returned);
}
console.log(JSON.stringify(['hero','ally'].map(actor=>({actor,roundTrip:check(actor),crossings:boundary(actor)}))));
