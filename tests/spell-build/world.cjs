'use strict';
// Focused boundary check. Only public library rows and local module exports.
const assert=require('node:assert/strict');
const library=require('../spell-source-join.cjs');
const {describeWorld,hooksFor,capabilities}=require('../../campaign/spell-build/world.cjs');
const sorted=a=>[...new Set(a)].sort();
function check(id,needs,decision){
  const row=library.lookup(id);
  assert.equal(row.id,id);
  const world=describeWorld(row);
  assert.deepEqual(world,{needs:sorted(world.needs),unresolved:sorted(world.unresolved)});
  assert.deepEqual(JSON.parse(JSON.stringify(world)),describeWorld(structuredClone(row)));
  for(const name of world.needs)assert(capabilities.includes(name),name);
  for(const name of ['scene-authority','observer',...needs])assert(world.needs.includes(name),id+' '+name);
  if(decision)assert(world.unresolved.includes(decision),id+' '+decision);
  return world;
}

// The same range form or damage type does not imply the same world effect.
const fire=check('fireball',['point','area','ignition','burst-paths'],'impact-and-cover');
assert(!fire.needs.includes('sight'));
const rays=check('scorching-ray',['ordered-targets','measured-rays']);
assert(!rays.needs.includes('ignition')&&!rays.needs.includes('area'));
check('chain-lightning',['sight','linked-targets','ordered-targets','objects'],'primary-and-branch-rays');
check('lightning-lure',['forced-motion','reviewed-choice'],'measured-path');
check('misty-step',['sight','measured-range','landing'],'approved-landing');
const travel=check('teleport',['journey','landing'],'authorized-destination');
assert(!travel.needs.includes('plane'));
check('plane-shift',['touch','plane','landing'],'planar-destination');
check('arcane-eye',['knowledge','sensor','follow-up','focus','clock'],'authorized-viewpoint');
check('animate-objects',['objects','construct','controlled-turn'],'controller-and-order');
check('suggestion',['adjudication','influence'],'private-ruling');
check('wall-of-force',['barrier'],'measured-cuts');
check('dream',[],'range-review');
check('druidcraft',['reviewed-choice'],'subject-review');

// No borrowed permissions or reflection of arbitrary client strings.
const unknown={id:'unreviewed-example',level:0,range:['point','self',null]};
const closed=describeWorld(unknown);
assert.deepEqual(closed,{needs:['observer','scene-authority'],unresolved:['world-review']});
assert.deepEqual(describeWorld({...unknown,permitted:true,name:'Fireball',needs:['ignition'],
  actor:'irrelevant',hooks:['arbitrary'],tags:['sight','approved']}),closed);
assert.throws(()=>describeWorld({}),TypeError);
fire.needs.length=0;
fire.unresolved.push('foreign');
assert(!check('fireball',['burst-paths'],'impact-and-cover').unresolved.includes('foreign'));

// Resolve only the fixed build-time vocabulary. Do not execute the methods.
assert.deepEqual(hooksFor('__proto__'),[]);
assert.deepEqual(capabilities,sorted(capabilities));
const refs=new Set();
for(const need of capabilities){
  const hooks=hooksFor(need);
  assert(hooks.length>0,need);
  assert.deepEqual(hooks,sorted(hooks));
  for(const ref of hooks)refs.add(ref);
  hooks.length=0;
  assert(hooksFor(need).length>0);
}
for(const ref of refs){
  assert.match(ref,/^[a-z0-9/-]+\.cjs#[a-zA-Z]+$/);
  const [path,method]=ref.split('#');
  assert.equal(typeof require('../../campaign/'+path)[method],'function',ref);
}
console.log('World descriptors passed. 13 public examples, one unknown, '+capabilities.length+
  ' capabilities, '+refs.size+' host exports.');
