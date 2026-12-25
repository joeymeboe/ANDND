'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {setup,p,cold}=require('./travel.cjs');
const {pilot}=require('../spell-engine/pilot.cjs');
const {cross}=require('../../campaign/spell-world/passage.cjs');
const {transfer}=require('../../campaign/spell-world/transition.cjs');
const {adapt}=require('../../campaign/spell-world/scene.cjs');
const {step}=require('../../campaign/spell-world/movement.cjs');
const {empty}=require('../../campaign/spell-world/relocation.cjs');
const {member}=require('../../campaign/spell-rulings/summons.cjs');
const flock=require('../../campaign/spell-levels/2/flock-of-familiars.cjs');
const called=require('../../campaign/dm-spell-called.cjs');
function view(s,k){
  const id=s.units[k].place,cells=s.places[id].cells;
  const rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
  return adapt(s,{mode:s.context,id,cells,rays,feet:5,observers:{[k]:{ids:Object.keys(s.units),cells}}},k);
}
function test(actor){
  const {s,other}=setup(actor,'summon-beast',2),{state}=pilot(actor);
  Object.assign(s,{turn:state.turn,casters:state.casters,context:'field',turnNo:1,turnSerial:1,effects:[],areas:{}});
  s.units[other].position=p(7,0);
  const unit={kind:'creature',place:'room',position:p(1,0),team:'ally',hp:20,willing:true};
  const b=cold(s),group='group-'+actor+'-2';
  const base={spell:'summon-beast',instance:2,caster:actor,rank:2,start:b.clock,until:b.clock+10};
  b.summons={[group]:{...base,members:['spirit'],place:'room',orders:{},turns:{}}};
  b.units.spirit={...unit,summon:group,rank:2,species:'bestial-spirit'};
  b.effects.push({...base,target:actor,concentration:true,group});
  function go(v,seconds){
    const from=v.units[actor].place,to=from==='room'?'hall':'room';
    const cmd={actor,id:'walk',stamp:v.sceneStamp,revision:v.revision};
    return cross(v,cmd,()=>({walk:{...cmd,from,to,seconds,edge:p(1,0),exit:p(1,0),
      arrivals:[actor,'spirit'].map((id,i)=>({id,start:p(i,0),position:p(i,0)})),
      allowed:true,discovered:true,passable:true,nextStamp:to+'-'+v.revision,mode:'room'}}),view);
  }
  const there=go(b,4);
  eq(member(there,there.summons[group],'spirit').place,'hall');
  assert(view(there,actor).known(actor,'spirit'));
  assert.throws(()=>go(cold(there),6));eq(there.summons[group].place,'hall');
  const back=go(cold(there),5);
  eq(member(back,back.summons[group],'spirit').place,'room');
  const walk=(x,subject,to)=>step(x,x.places.room,{subject,revision:x.revision,kind:'walk',path:[to]});
  const lost=cold(back);lost.effects=[];
  assert.throws(()=>view(lost,actor));assert.throws(()=>walk(lost,other,p(8,0)));
  const f=cold(s);
  called.register(f,{actor,id:flock.id,instance:3,rank:2},[{id:'owl',unit:{...unit,familiar:true,owner:actor}}],3600,{stored:[]});
  const event={actor,stamp:f.sceneStamp,reviewed:true,member:'owl',instance:3,spell:flock.id,turn:1,revision:f.revision};
  const remote=flock.contact(f,{...event,kind:'senses',channel:'both',packet:'approved',witnessApproved:true});
  const eyes=view(cold(remote),actor);
  assert(eyes.known(actor,actor)&&!eyes.known(actor,other)&&!eyes.knownPoint(actor,p(1,0)));
  eq(eyes.ray(p(0,0),p(1,0),'owl'),{visible:false,clear:true,cover:0});
  assert(view(remote,other).known(other,'owl'));
  remote.turnSerial++;
  const local=flock.releaseSight(remote,{...event,revision:remote.revision,startOfTurn:true,turn:2});
  assert(view(local,actor).known(actor,'owl'));
  const large=cold(s);
  large.units.steed={...unit,position:p(2,0),width:2,remaining:30};
  large.units[other].position=p(4,0);
  assert(!empty(large,'room',p(3,0)));assert.throws(()=>walk(large,other,p(3,0)));
  assert.throws(()=>walk(large,'steed',p(1,0)));
  const route={from:s.sceneStamp,to:'next',mode:'room',next:actor,cells:s.places.room.cells,allowed:true,
    seconds:0,anchors:Object.fromEntries(Object.entries(large.units).map(([id,u])=>[id,u.position]))};
  assert.throws(()=>transfer(large,route));
  large.units.steed.width=1;
  const moved=transfer(large,route);eq(moved.sceneStamp,'next');
  return {actor,returned:true,expiryHeld:true,lossHeld:true,localSightRestored:true,secondCellBlocked:true};
}
console.log(JSON.stringify(['hero','ally'].map(test)));
