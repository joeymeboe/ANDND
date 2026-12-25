'use strict';
// Exercise a complete temporary dismissal between two approved scenes.
// Preserve the original identity, orders and expenditure across the return.
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {setup,p,cold}=require('./travel.cjs');
const {pilot}=require('../spell-engine/pilot.cjs');
const {event}=require('../dm-spell-called.cjs');
const {register}=require('../../campaign/dm-spell-called.cjs');
const F=require('../../campaign/spell-levels/2/flock-of-familiars.cjs');
const {ready}=require('../../campaign/spell-world/roster.cjs');
const {adapt}=require('../../campaign/spell-world/scene.cjs');
const {cross}=require('../../campaign/spell-world/passage.cjs');
const {perceive}=require('../../campaign/spell-rulings/knowledge.cjs');
function frame(s,k,stale=false){
  const id=s.units[k].place,cells=s.places[id].cells;
  const rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
  const objects=stale?[{id:'owl',position:p(3,0)},{id:'band',owner:'owl',position:p(3,0)}]:[];
  return adapt(s,{id,cells,rays,mode:s.context,objects,feet:5,
    observers:{[k]:{cells,ids:[...Object.keys(s.units),'owl','band']}}},k);
}
function run(actor){
  const {s}=setup(actor,F.id,2),{state}=pilot(actor);
  Object.assign(s,{context:'field',turn:state.turn,casters:state.casters,turnNo:1,turnSerial:1,effects:[],areas:{}});
  const unit={kind:'creature',type:'celestial',position:p(2,0),place:'room',width:1,
    owner:actor,familiar:true,team:'ally',hp:2,conditions:[],mayAttack:false,mayCast:false,canDeliver:false};
  register(s,{id:F.id,actor,instance:4,rank:2},[{id:'owl',unit}],3600,
    {stored:[],other:null,order:'independent'});
  const proof={member:'owl',pocketApproved:true,gearClear:true,contactFree:true};
  const sent=F.finishGroup(s,event(s,s.calls[0],{...proof,cause:'dismiss',detachApproved:true,place:'room',permanent:false}));
  const pending=cold(sent);
  assert(ready(pending)&&F.reserved(pending,'owl')&&!pending.calls[0].members.length);
  assert(!frame(pending,actor,true).entities.some(u=>u.id==='owl'||u.id==='band'));
  eq(perceive(pending,actor,{actor,revision:pending.revision,stamp:pending.sceneStamp,facts:[
    {kind:'appearance',actor,subject:'owl',permitted:true,visible:true,feet:10,apparent:'Invalid.'}]}),[]);
  for(const change of [
    n=>n.calls[0].stored[0].unit.hp++,
    n=>n.units.owl=unit,
    n=>n.casters.owl={},
    n=>n.effects=[],
    n=>n.calls[0].callOrder=[],
    n=>n.units.band={heldBy:'owl'}
  ]){
    const invalid=cold(pending);change(invalid);assert.throws(()=>ready(invalid));
  }
  assert.throws(()=>ready(pending,3600));
  const cmd={actor,revision:pending.revision,stamp:pending.sceneStamp,id:'out'};
  const hall=cross(pending,cmd,()=>({out:{...cmd,from:'room',to:'hall',mode:'room',seconds:5,
    nextStamp:'hall-2',edge:p(0,0),exit:p(0,0),arrivals:[{id:actor,start:p(0,0),position:p(0,0)}],
    passable:true,allowed:true,discovered:true}}),frame);
  assert(ready(hall)&&!frame(hall,actor,true).known(actor,'owl'));
  const visible=cold(hall);visible.turn.actions=1;visible.turnSerial++;visible.revision++;
  const recall=event(visible,visible.calls[0],{...proof,kind:'recall',place:'hall',point:p(3,0),clearance:true});
  const back=F.recall(visible,recall,frame(visible,actor,true));
  assert(ready(back)&&!F.reserved(back,'owl')&&frame(back,actor).known(actor,'owl'));
  eq(back.units.owl,{...s.units.owl,position:p(3,0),place:'hall'});
  eq(back.turn.actions,0);eq(pending,sent);
  return {actor,stored:1,projection:0,returned:1,actions:0,rejections:7};
}
console.log(JSON.stringify(['hero','ally'].map(run)));
