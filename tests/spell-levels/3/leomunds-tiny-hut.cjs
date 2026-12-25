'use strict';
const assert=require('node:assert/strict');
const {setup,p,cold}=require('../../spell-world/travel.cjs');
const {one}=require('../../spell-levels.cjs');
const {id,apply,reconcile,permits,light}=require('../../../campaign/spell-levels/3/leomunds-tiny-hut.cjs');
const results=[];
for(const actor of ['hero','ally'])for(const rank of one(id).scope.castRanks){
  const {s,other,e}=setup(actor,id,rank);
  for(const u of Object.values(s.units))u.largerThanMedium=false;
  s.units.book={place:'room',kind:'object',position:p(1,0)};
  const input={...e,option:'blue'};
  const room={actor,revision:1,stamp:'room',place:'room',static:true,complete:true,flatFloor:true,
    cells:s.places.room.cells,colorChoices:['blue','red']};
  const hut=apply(s,input,room),a=p(2,0),b=p(3,0);
  const use=(kind,k,inside=false)=>permits(hut,'room',inside?a:b,inside?b:a,kind,k);
  assert(use('creature',other)&&use('creature',other,true)&&use('object','book'));
  assert(!use('creature','watcher')&&!use('object','new'));
  assert(!use('magic')&&!use('magic',null,true)&&!use('vision')&&use('vision',null,true));
  const options={actor,stamp:'room',revision:2,instance:e.instance,light:'dim'};
  assert.throws(()=>light(hut,{...options,actor:other}));
  const lit=light(hut,options);assert.equal(lit.shelters[e.instance].light,'dim');
  const away=cold(lit);away.units[other].position=b;
  assert.deepEqual(reconcile(away).shelters,lit.shelters);
  away.units[actor].position=b;
  assert.deepEqual(reconcile(away).shelters,{});
  assert.deepEqual(reconcile({...lit,clock:s.clock+28800}).shelters,{});
  const crowd=cold(s);
  for(let i=0;i<7;i++)crowd.units['guest'+i]={...s.units[actor],hidden:true};
  assert(apply(crowd,input,room).shelters);
  crowd.units.extra={...s.units[actor],hidden:true};assert.equal(apply(crowd,input,room).shelters,undefined);
  const large=cold(s);large.units[other].largerThanMedium=true;
  assert.equal(apply(large,input,room).shelters,undefined);
  assert.throws(()=>apply(s,input,{...room,complete:false}));
  assert.deepEqual(hut.units,s.units);assert.equal(hut.clock,s.clock);
  results.push({actor,rank,until:hut.shelters[e.instance].until,hiddenCrowdFailure:true,casterExit:true});
}
console.log(JSON.stringify(results));
