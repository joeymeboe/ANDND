'use strict';
const assert=require('node:assert/strict');
const {setup,p,cold}=require('./travel.cjs');
const {settle}=require('../../campaign/spell-world/falling.cjs');
const {open,climb,pull,allows,end}=require('../../campaign/spell-world/pocket.cjs');
const results=[];
for(const actor of ['hero','ally']){
  const {s,e,other}=setup(actor,'rope-trick',2);
  e.targets=['rope'];s.places.room.revision=31;s.turn={active:actor};s.casters={};
  for(const k of [actor,other])Object.assign(s.units[k],{largerThanMedium:false,maxHp:15,conditions:[]});
  s.units.rope={kind:'object',type:'rope',feet:20,position:p(2,0),carriedBy:null,occupies:false,place:'room'};
  s.units[actor].position=p(3,0);
  const proof={...e,place:'room',foot:p(2,0),top:p(2,0,4),mapRevision:31,clear:true,touch:true};
  const initial=open(s,e,proof);
  const command=(s,k=actor)=>({actor:k,instance:e.instance,stamp:e.stamp,revision:s.revision});
  const up=(s,k,landing)=>climb(s,{...command(s,k),option:'enter'},
    {...command(s,k),climbed:true,approvedReturn:true,landing});
  const one=up(initial,actor,p(2,0));
  assert.throws(()=>up(one,other,p(2,0)));
  const back=climb(one,{...command(one),option:'leave'},{...command(one),climbed:true});
  assert.equal(back.units[actor].place,'room');assert.deepEqual(back.units[actor].position,p(2,0));
  const both=up(cold(one),other,p(1,0)),inside=both.pockets[e.instance].inside;
  assert(allows(both,e.instance,inside,'room','look-out'));
  for(const kind of ['attack','spell','look-in'])for(const pair of [[inside,'room'],['room',inside]])
    assert(!allows(both,e.instance,...pair,kind));
  const hidden=pull(both,{...command(both),retract:true});
  assert.equal(hidden.units.rope.place,inside);
  assert.throws(()=>climb(hidden,{...command(hidden),option:'leave'},{...command(hidden),climbed:true}));
  const expired=cold(hidden);expired.clock+=3600;
  const finish={...command(expired),reason:'expiry'};
  const moved=cold(expired);moved.places.room.revision++;
  assert.throws(()=>end(moved,finish));
  const busy=cold(expired);busy.units.watcher.position=p(1,0);assert.throws(()=>end(busy,finish));
  const down=end(expired,finish);
  assert.deepEqual(down,end(cold(expired),finish));assert.equal(down.pendingFall.length,2);
  assert.throws(()=>end(down,{...finish,revision:down.revision}));
  const fall=n=>settle(n,n.revision,(_,from)=>({...from,z:0}),()=>true,()=>2);
  const landed=fall(cold(fall(down)));
  for(const k of [actor,other]){
    assert.equal(landed.units[k].place,'room');assert.equal(landed.units[k].hp,11);
    assert.deepEqual(landed.units[k].items,['pack']);
  }
  assert.equal(landed.units.rope.place,'room');assert(!landed.units.rope.bound);
  assert(!landed.pendingFall);assert.equal(landed.clock,3700);
  results.push({actor,guests:2,returnAt:3700,feet:20,landed:2,restGranted:false});
}
console.log(JSON.stringify(results));
