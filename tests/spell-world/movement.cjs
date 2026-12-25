'use strict';
const assert=require('node:assert/strict');
const {step,area}=require('../../campaign/spell-world/movement.cjs');
const {grid,rail,p}=require('./geometry.cjs');
const geometry=grid([rail(7),[p(2,0,1),p(2,0,2)]]);
geometry.connect(p(2,0),p(2,0,1));
const initial={turnNo:0,revision:1,units:{hero:{position:p(0,0),remaining:30},ally:{position:p(6,0),remaining:30}},
  areas:{ward:area([p(2,0)],{movable:true,onEntry:true,onStart:true,exempt:['ally']}),
    sand:area([p(1,0),p(2,0)],{difficult:true}),wall:area([p(4,0)],{barrier:true})}};
let w=initial;
const trace=[];
function run(kind,options,expected,subject='hero'){
  const command={kind,revision:w.revision,subject,...options};
  const r=step(w,geometry,command);
  assert.deepEqual(r.events.map(e=>e.reason),expected);
  assert.deepEqual(step(JSON.parse(JSON.stringify(w)),geometry,command),r);
  assert.throws(()=>step(r.world,geometry,command));
  w=r.world;trace.push({kind,at:w.units[subject].position,remaining:w.units[subject].remaining,events:r.events});
}
run('walk',{path:[p(1,0)]},[]);assert.equal(w.units.hero.remaining,20);
run('forced',{path:[p(2,0),p(3,0),p(4,0)],feet:15},['enter','stopped']);
assert.deepEqual(w.units.hero.position,p(3,0));assert.equal(w.units.hero.remaining,20);
run('walk',{path:[p(2,0)]},[]);
run('start',{turnNo:1},['start']);
run('forced',{path:[p(2,0,1),p(2,0)],feet:10},['enter']);
run('area',{area:'ward',cells:[p(3,0)]},[]);
run('area',{area:'ward',cells:[p(2,0),p(6,0)]},[]);
run('start',{turnNo:2},[],'ally');
run('start',{turnNo:3},['start']);
run('end',{area:'ward'},[]);
run('start',{turnNo:4},[]);
assert.throws(()=>step(w,geometry,{revision:w.revision,kind:'walk',subject:'hero',path:[p(2,0,2)]}));
assert.deepEqual(initial.units.hero.position,p(0,0));
console.log(JSON.stringify(trace));
