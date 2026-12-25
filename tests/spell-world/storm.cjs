'use strict';
// A single double-funded room. Its two owners cast from actual earned
// Wizard grants and both journal segments restore through the paid reader.
const {assert,setup,point:p,view,cold}=require('../dm-spell-instant.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {hash}=require('../../campaign/spell-world/surfaces.cjs');
const {area}=require('../../campaign/spell-world/movement.cjs');
const Stride=require('../../campaign/spell-world/stride.cjs');
const Links=require('../../campaign/spell-engine/links.cjs');
const Timing=require('../../game/spell-timing.js');
const Storm=require('../../campaign/spell-levels/4/storm-sphere.cjs');
const Light=require('../../campaign/spell-levels/4/sickening-radiance.cjs');
const {step}=require('../../campaign/spell-world/storm.cjs');
const scene=s=>({...view(s),id:'room'});
const none=()=>assert.fail('unexpected roll');
const k='guardian';
function next(s,actor){
  return {...cold(s),revision:s.revision+1,turnNo:s.turnNo+1,turnSerial:s.turnSerial+1,
    turn:Timing.next(s.turn,actor)};
}
function cast(s,f,terms){
  const actor=f.actor,token=f.s.localChoice.token;
  const input={...s,localChoice:{...f.s.localChoice,...terms,revision:s.revision}};
  const choice={...f.q,targets:[],decision:token,revision:s.revision};
  const hooks=[Storm,Light],reader=create(library,scene,hooks),book=segment(library,scene,input,hooks);
  const quote=reader.quote(input,choice);
  const record=book.append(book.begin(),{kind:'confirm',choice,quote,replace:null},none);
  const out=book.restore(cold(record));
  assert.deepEqual(out,record.state);
  assert.equal(out.casters[actor].pools['slot-4'].remaining,s.casters[actor].pools['slot-4'].remaining-1);
  assert.equal(out.last.rolls.length,0);assert.equal(out.turn.actions,0);
  assert.equal(out.last.local.id,choice.id);
  return {out,digest:hash(record)};
}
function paid(){
  const a=setup(Storm,'hero',4,'room'),b=setup(Light,'ally',4,'room'),s=a.s;
  s.areas={remote:{...area([p(5)],{difficult:true}),place:'elsewhere'}};
  s.turnNo=s.turnSerial=1;s.turn=Timing.start(a.actor,[a.actor,b.actor,k]);
  s.casters.ally=b.s.casters.ally;
  s.units.ally.position=p(1);s.units[k].position=p(5);
  for(const u of Object.values(s.units))Object.assign(u,{saves:{str:0,con:0},kind:'creature',remaining:30});
  const wind=cast(s,a,{origin:p(10)});
  const light=cast(next(wind.out,b.actor),b,{center:p(12),subjects:[],place:'room'});
  assert.deepEqual(light.out.effects.map(x=>x.spell),[Storm.id,Light.id]);
  const n=Stride.begin(next(light.out,k),k,30);
  return {n,receipts:[wind.digest,light.digest]};
}
const event=(s,data)=>({actor:k,turn:s.turnNo,stamp:s.sceneStamp,revision:s.revision,reviewed:true,...data});
const walk=(s,q,draw=none,kind='walk')=>step(s,event(s,{kind,to:p(q),feet:5}),draw,scene);
const find=(s,h)=>s.effects.find(x=>x.spell===h.id);
const fail=sides=>sides===20?1:3;
const start=(s,draw=none)=>Light.start(s,event(s,{kind:'start',instance:find(s,Light).instance}),draw,scene);
const end=(s,draw=none)=>Storm.endTurn(s,event(s,{kind:'end-turn',instance:find(s,Storm).instance}),scene(s),draw);
function toggle(s,h,kind='suppress'){
  const {caster,target,instance,rank,spell}=find(s,h);
  return Links.event(s,{reviewed:true,kind,revision:s.revision,by:'fixture',until:null,
    source:{caster,target,instance,rank,spell}},none);
}
function main(){
  const {n,receipts}=paid(),original=cold(n);
  const entered=walk(n,6,fail),hit=entered.world;
  assert.deepEqual(entered,walk(cold(n),6,fail));assert.deepEqual(n,original);
  assert.equal(entered.events.length,1);
  assert.equal(hit.units[k].hp,108);assert.equal(hit.stride.spent,10);
  assert.equal(hit.units[k].remaining,20);assert.deepEqual(hit.areas,n.areas);
  assert.equal(Light.traits(hit,k).added,1);assert.throws(()=>start(hit));
  const exit=walk(hit,5).world;
  assert.equal(exit.stride.spent,15);assert.equal(Light.traits(exit,k).dimFeet,5);
  const back=walk(exit,6);assert.deepEqual(back.events,[]);
  assert.equal(back.world.stride.spent,25);assert.equal(back.world.units[k].remaining,5);
  assert.throws(()=>walk(back.world,7));assert.deepEqual(back.world.casters,n.casters);
  const ended=end(back.world,fail);
  assert.equal(ended.units[k].hp,102);assert.equal(ended.lastStorm.events.length,1);
  assert.throws(()=>end(ended));assert.throws(()=>walk(ended,5));
  const later=Stride.begin(next(next(next(ended,'hero'),'ally'),k),k,30);
  const again=start(later,fail);assert.equal(again.world.units[k].hp,90);
  assert.equal(Light.traits(again.world,k).added,2);
  assert.throws(()=>start(again.world));assert.throws(()=>walk(again.world,5));
  const left=end(exit);assert.deepEqual(left.lastStorm.events,[]);
  const gustOff=toggle(n,Storm),lightOff=toggle(n,Light);
  const cheap=walk(gustOff,6,fail).world;
  assert.equal(cheap.stride.spent,5);assert.equal(cheap.units[k].hp,108);
  const afterExit=walk(toggle(hit,Storm),5).world;
  assert.equal(walk(afterExit,6).world.stride.spent,20);
  const resumed=walk(toggle(afterExit,Storm,'restore'),6);
  assert.equal(resumed.world.stride.spent,25);assert.equal(resumed.events.length,0);
  const dark=walk(lightOff,6).world;
  assert.equal(dark.stride.spent,10);assert.equal(dark.units[k].hp,120);
  assert(!Light.contains(lightOff,'room',p(6)));
  const restored=toggle(lightOff,Light,'restore');
  assert.deepEqual(walk(restored,6,fail).events,entered.events);
  assert.equal(walk(toggle(gustOff,Storm,'restore'),6,fail).world.stride.spent,10);
  const forced=walk(n,6,fail,'forced');assert.equal(forced.world.stride.spent,0);
  assert.equal(forced.world.units[k].remaining,30);assert.equal(forced.events.length,1);
  const rough=cold(n);rough.areas.rough=area([p(6)],{difficult:true});
  assert.equal(walk(rough,6,fail).world.stride.spent,10);
  const expires=Links.advance(n,60);
  assert.equal(walk(expires,6,fail).world.stride.spent,5);
  const gone=walk(Links.advance(n,600),6);assert.equal(gone.world.stride.spent,5);
  assert.equal(gone.events.length,0);
  const blocked=cold(n);blocked.areas.trigger=area([p(6)],{onEntry:true});
  assert.throws(()=>walk(blocked,6,fail));assert.deepEqual(blocked.units,n.units);
  const stale=cold(n);stale.areas.old=Storm.terrain(n,scene(n),find(n,Storm).instance);
  assert.throws(()=>walk(stale,6,fail));
  const cmd=event(n,{kind:'walk',to:p(6)});
  const covered=step(n,cmd,fail,s=>({...scene(s),ray:(from,to)=>({clear:to.q!==6})}));
  assert.equal(covered.world.stride.spent,5);assert.equal(covered.world.units[k].hp,108);
  const shifted=cold(n);find(shifted,Storm).place='elsewhere';
  assert.equal(walk(shifted,6,fail).world.stride.spent,5);
  const plain=cold(n);delete plain.stride;delete plain.areas;
  const raw=walk(plain,6,fail);
  assert.equal(raw.world.units[k].remaining,20);assert(!Object.hasOwn(raw.world,'areas'));
  for(const patch of [{turn:n.turnNo+1},{stamp:'old'},{reviewed:false},{revision:n.revision-1}])
    assert.throws(()=>step(n,{...cmd,...patch},fail,scene));
  for(const patch of [{revision:n.revision-1},{id:'elsewhere'},{cells:scene(n).cells.filter(c=>c.q!==6)}])
    assert.throws(()=>step(n,cmd,fail,s=>({...scene(s),...patch})));
  assert.deepEqual(n,original);
  console.log(JSON.stringify({receipts,walkSpent:[hit,exit,back.world].map(w=>w.stride.spent),
    hp:[n,hit,exit,back.world,ended,again.world].map(w=>w.units[k].hp),
    suppressedSpent:[cheap.stride.spent,dark.stride.spent],forcedSpent:forced.world.stride.spent,
    movementEvents:[entered.events.length,back.events.length],end:ended.turnNo,start:again.world.turnNo},null,2));
}
if(require.main===module)main();
