// contact-r5. Test-only dispatch from actual movement output, never client
// events. This synthetic ward permits one entry and one start per turn.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {step,area}=require('../../campaign/spell-world/movement.cjs');
const Saves=require('../../campaign/spell-engine/saves.cjs');
const {grid,rail,p}=require('../spell-world/geometry.cjs');
const expected=require('../../evidence/production/spells/4.6/world-r5/events.json');
const at=(q,z=0)=>p(q,0,z);
const geometry=grid([rail(7),[at(2,1),at(2,2)]]);
geometry.connect(at(2),at(2,1));
const request={actor:'ally',id:'synthetic-ward'};
const effect={dc:12,save:{ability:'dex',half:true},damage:{type:'cold',count:1,sides:6}};
const cold=s=>JSON.parse(JSON.stringify(s));
function initial(){
  const unit=q=>({position:at(q),remaining:30,hp:30,maxHp:30,temp:0,saves:{dex:2}});
  return {turnNo:0,revision:1,clock:0,casters:{},effects:[],units:{hero:unit(0),ally:unit(6)},
    areas:{ward:area([at(2)],{movable:true,onEntry:true,onStart:true,exempt:['ally']}),
      sand:area([at(1),at(2)],{difficult:true}),wall:area([at(4)],{barrier:true})}};
}
function advance(s,command,draw){
  const {world,events}=step(s,geometry,command),applied=[];
  for(const contact of events){
    if(contact.reason==='stopped')continue;
    const {area,subject,reason,turn}=contact;
    assert.equal(area,'ward');
    assert.equal(turn,world.turnNo);
    assert.equal(subject,command.subject);
    assert(['enter','start'].includes(reason));
    const result={ids:[subject],cover:[0]};
    Saves.validate(world,request,effect,result);
    const outcomes=Saves.apply(world,request,effect,result,draw);
    assert.equal(outcomes.length,1);
    const [{id,part,save,delta,hp}]=outcomes;
    assert.equal(id,subject);
    assert.deepEqual(part,{type:'cold',values:[5],sum:5});
    assert.equal(save.mod,2);
    assert.equal(save.dc,12);
    applied.push([area,id,reason,turn,save.total,save.passes,delta.damage,hp]);
  }
  return {world,events,applied};
}
function run(commands,d20,resume){
  const dice=d20.flatMap(value=>[[6,5],[20,value]]);
  const draws=[],trace=[],applied=[],hp=[];
  const draw=sides=>{
    const next=dice[draws.length];
    assert(next,'extra draw');
    assert.equal(sides,next[0]);
    draws.push([sides,next[1]]);
    return next[1];
  };
  let s=initial();
  for(const options of commands){
    if(resume)s=cold(s);
    const before=structuredClone(s),command={revision:s.revision,subject:'hero',...options};
    const out=advance(s,command,draw);
    assert.deepEqual(s,before);
    s=out.world;
    assert.equal(s.revision,before.revision+1);
    const after=structuredClone(s);
    assert.throws(()=>advance(s,command,()=>assert.fail('stale roll')),/Invalid spell movement/);
    assert.deepEqual(s,after);
    const {position,remaining}=s.units[command.subject];
    trace.push({kind:command.kind,at:position,remaining,events:out.events});
    hp.push(s.units.hero.hp);
    assert.equal(s.units.ally.hp,30);
    applied.push(...out.applied);
  }
  assert.deepEqual(draws,dice);
  return {s,trace,applied,draws,hp};
}
const walk=q=>({kind:'walk',path:[at(q)]});
const forced=(...path)=>({kind:'forced',path,feet:path.length*5});
const start=(turnNo,subject='hero')=>({kind:'start',turnNo,subject});
const move=(...cells)=>({kind:'area',area:'ward',cells});
const end={kind:'end',area:'ward'};

test('contact-r5 · 11 movement commands, four distinct save outcomes and no duplicate damage',()=>{
  const commands=[walk(1),forced(at(2),at(3),at(4)),walk(2),start(1),forced(at(2,1),at(2)),
    move(at(3)),move(at(2),at(6)),start(2,'ally'),start(3),end,start(4)];
  const out=run(commands,[9,10,9,10],false);
  assert.deepEqual(run(commands,[9,10,9,10],true),out);
  assert.deepEqual(out.trace,expected);
  assert.deepEqual(out.applied,[
    ['ward','hero','enter',0,11,false,5,25],
    ['ward','hero','start',1,12,true,2,23],
    ['ward','hero','enter',1,11,false,5,18],
    ['ward','hero','start',3,12,true,2,16]
  ]);
  assert.deepEqual(out.hp,[30,25,25,23,18,18,18,18,16,16,16]);
  assert(!Object.hasOwn(out.s.areas,'ward'));
});

test('same-turn crossings, an obstruction and a retry agree across split and continuous movement',()=>{
  const path=[at(1),at(2),at(3),at(2),at(3),at(4)];
  const full=run([forced(...path)],[9],false);
  const split=run(path.map(cell=>forced(cell)),[9],true);
  assert.deepEqual(full.trace[0].events,[
    {area:'ward',subject:'hero',reason:'enter',turn:0},
    {subject:'hero',reason:'stopped',at:at(3)}
  ]);
  assert.deepEqual(split.trace.flatMap(t=>t.events),full.trace[0].events);
  assert.deepEqual(split.applied,full.applied);
  assert.deepEqual(split.draws,full.draws);
  assert.deepEqual(split.hp,[30,25,25,25,25,25]);
  assert.deepEqual({...split.s,revision:full.s.revision},full.s);
});

test('sweeping onto a stationary subject and ending the area before the next start require zero rolls',()=>{
  const out=run([move(at(0)),end,start(1),forced(at(1),at(2))],[],true);
  assert.deepEqual(out.applied,[]);
  assert.deepEqual(out.trace.flatMap(t=>t.events),[]);
  assert.deepEqual(out.hp,[30,30,30,30]);
});
