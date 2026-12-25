'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,p,scene,none,Links}=require('./earthbind.cjs');
const h=require('../../../campaign/spell-levels/2/levitate.cjs');
const Timing=require('../../../game/spell-timing.js');
function flying(actor,k,floor,rise){
  const f=fixture(h,actor,2);
  f.q.targets=[k];
  Object.assign(f.s.localChoice,{target:k,floor,rise});
  return {...f,event:(s,kind,extra)=>({actor,target:k,instance:2,reviewed:true,kind,revision:s.revision,
    stamp:s.sceneStamp,turn:s.turnNo,...f.proof,floor,...extra})};
}
test('Willing self · paid lift, movement budget, checked climb and occupied landing',()=>{
  const k='hero',{paid,s,event,other}=flying(k,k,p(0,0),10);
  s.units[k].skills={athletics:4};
  const raised=paid();
  assert(h.heldAloft(raised,k));assert.deepEqual(raised.last.rolls,[]);
  const up=h.adjust(raised,event(raised,'adjust',{feet:10}));
  assert.equal(up.units[k].remaining,20);assert.equal(up.units[k].position.z,4);
  assert.throws(()=>h.adjust(up,event(up,'adjust',{feet:-15})));
  const floor=p(1,0);
  const climb=event(up,'climb',{floor,fixed:true,reachable:true,support:p(0,0,5),to:p(1,0,4),checkDC:15});
  const over=h.climb(up,climb,scene(up,k),d=>{assert.equal(d,20);return 17});
  assert.equal(over.units[k].remaining,10);assert.deepEqual(over.units[k].position,p(1,0,4));
  const blocked=Links.event(over,{kind:'dismiss',source:over.effects[0],actor:k,reviewed:true,
    revision:over.revision},none);
  assert(h.heldAloft(blocked,k)&&!blocked.pendingFall);
  assert.throws(()=>h.settle(blocked,event(blocked,'land',{floor})));
  blocked.units[other].position=p(2,0);blocked.revision++;
  const down=h.settle(blocked,event(blocked,'land',{floor}));
  assert.deepEqual(down.units[k].position,floor);assert.equal(down.units[k].hp,s.units[k].hp);
  assert(!h.heldAloft(down,k)&&!down.pendingLevitation&&!down.pendingFall);
});
test('Unwilling target · successful Constitution save spends the cast without a lift',()=>{
  const {paid,s}=flying('ally','watcher',p(5,0),20);
  const n=paid(d=>{assert.equal(d,20);return 20});
  assert(n.last.events[0].save.passes);assert.deepEqual(n.units,s.units);
  assert.deepEqual(n.effects,[]);
});
test('Loose object · maximum weight, verified identity, later action and gentle expiry',()=>{
  const k='box',actor='ally',{paid,s,q,event,engine}=flying(actor,k,p(2,0),20);
  const u=s.units[k]={kind:'object',place:'room',position:p(2,0),instance:'box-one',destroyed:false,
    loose:true,occupies:false,airborne:false,weightLb:501,heldBy:null,wornBy:null,carriedBy:null};
  s.localChoice.objectInstance=u.instance;
  assert.throws(()=>engine.quote(s,q));u.weightLb=500;
  u.heldBy=actor;assert.throws(()=>engine.quote(s,q));u.heldBy=null;
  const n=paid();
  assert.equal(n.units[k].position.z,4);assert.deepEqual(n.last.rolls,[]);
  assert.throws(()=>h.adjust(n,event(n,'adjust',{feet:-10})));
  n.turn=Timing.next(n.turn,actor);n.turnNo++;n.revision++;
  const lower=h.adjust(n,event(n,'adjust',{feet:-10}));
  assert.equal(lower.turn.actions,0);assert.equal(lower.units[k].position.z,2);
  assert.deepEqual(lower.casters,n.casters);
  const down=Links.advance(lower,600);
  assert(!down.pendingFall&&!down.pendingLevitation);
  assert.deepEqual(down.units[k],s.units[k]);
});
