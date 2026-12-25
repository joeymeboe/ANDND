'use strict';
// Independent follow-up to the paid Arcane Eye fixture. Use a restored
// source record and the actual movement and observation wrappers.
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture}=require('./authority.cjs');
const {p,cold}=require('./travel.cjs');
const Eye=require('../../campaign/spell-levels/4/arcane-eye.cjs');
const Senses=require('../../campaign/spell-rulings/senses.cjs');
function run(actor){
  const {s,other}=fixture(actor,'tongues',3);
  const place='room',plane='one',region='north',instance=2,stamp=s.sceneStamp;
  s.turnSerial=5;
  const row={spell:Eye.id,caster:actor,target:actor,instance,rank:4,start:s.clock,until:s.clock+3600,
    position:p(2,0),place,plane,region,concentration:true};
  s.effects=[row];
  const edges=Array.from({length:6},(_,i)=>({from:p(2+i,0),to:p(3+i,0),feet:5,
    place,plane,region,approved:true,solid:true,gapInches:1}));
  const cmd={kind:'move',actor,revision:s.revision,stamp,instance,place,region,plane,turn:5,reviewed:true,edges};
  const moved=Eye.move(cold(s),cmd);
  eq(moved.turn.actions,0);eq(moved.units,s.units);eq(moved.effects[0].position,p(8,0));
  for(const patch of [{plane:'other'},{place:'hall'},{gapInches:'1'},{gapInches:0.5},
    {from:{q:'2',r:0,z:0}},{feet:10},{approved:false}]){
    assert.throws(()=>Eye.move(s,{...cmd,edges:[{...edges[0],...patch},...edges.slice(1)]}));
  }
  const fact={kind:'sight',origin:instance,actor,live:true,stamp,region,revision:moved.revision,
    permitted:true,at:p(14,0),pathReviewed:true,feet:30,darkvision:true,clear:true,words:'Water.'};
  const look={...cmd,kind:'observe',position:p(8,0),revision:moved.revision,facts:[fact]};
  eq(Eye.observe(moved,look),{personal:true,additional:['Water.']});
  function seal(v,temple,origin){
    const zone={instance:9,place,origin,feet:5,start:v.clock,until:v.clock+50};
    if(temple)v.wards={'ward-9':{...zone,spell:'temple-of-the-gods'}};
    else v.effects.push({...zone,spell:'mordenkainens-private-sanctum',caster:other,rank:4,
      target:other,seals:['sensors']});
  }
  for(const temple of [true,false]){
    const before=cold(s);seal(before,temple,p(5,0));
    const original=cold(before);assert.throws(()=>Eye.move(before,cmd));eq(before,original);
    assert.throws(()=>Senses.change(before,{...cmd,option:'move'},{actor,revision:s.revision,spent:'action',plane,edges}));
    const after=cold(moved);seal(after,temple,p(8,0));
    eq(Eye.observe(after,look),{personal:true,additional:[]});
    eq(Senses.observe(after,actor,instance,{actor,stamp,origin:instance,plane,position:p(8,0),
      revision:after.revision,observations:[fact]}),{personal:true,additional:[]});
  }
  const away=cold(moved);away.places.hall.plane='two';away.units[actor].place='hall';
  assert.throws(()=>Eye.observe(away,look));
  const pet=cold(s);pet.effects=[{...row,spell:'beast-sense',target:other,listening:true}];
  const packet={actor,stamp,revision:pet.revision,origin:other,observations:['sight','sound'].map(kind=>
    ({origin:other,live:true,permitted:true,sensed:true,kind,words:kind}))};
  pet.units[other].conditions=[{id:'blind',kind:'blinded'}];
  eq(Senses.observe(pet,actor,instance,packet),{personal:false,additional:['sound']});
  pet.units[other].conditions=[{id:'deaf',kind:'deafened'}];
  eq(Senses.observe(pet,actor,instance,packet),{personal:false,additional:['sight']});
  return {actor,feet:30,actions:1,bodyMoved:false,midRouteSeals:2,observationSeals:2,planeChanged:true};
}
console.log(JSON.stringify(['hero','ally'].map(run)));
