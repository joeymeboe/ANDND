'use strict';
// Keep the survey and price identical across private enclosure states.
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,event,interval,p,cold,seats}=require('../spell-levels/3/plant-growth.cjs');
const sensor=require('../../campaign/spell-levels/3/clairvoyance.cjs');
const {view}=require('./knowledge.cjs');
function run(actor,index){
  const f=fixture(sensor,actor,3),{state:s,proof,q,site,engine,other}=f;
  const at=p(s.units[actor].position.q+1,5),focus='glass-eye';
  site.sensors={post:{at,approved:true,available:true,region:'north',familiar:[actor]}};
  s.casters[actor].components.items=[{id:focus,type:focus,quantity:1,copper:10000,owner:actor}];
  Object.assign(proof,{location:'post',at,sense:'seeing',focus});
  const price=engine.quote(s,q);
  function addBarrier(v,temple,duration,origin=at,seals=['sensors']){
    const zone={instance:91,origin,feet:5,place:'garden',start:v.clock,until:v.clock+duration};
    if(temple)(v.wards??={})['ward-91']={...zone,spell:'temple-of-the-gods'};
    else v.effects.push({...zone,spell:'mordenkainens-private-sanctum',caster:other,
      target:other,rank:4,concentration:false,seals});
  }
  function cast(duration){
    const v=cold(s);addBarrier(v,index===0,duration);eq(engine.quote(v,q),price);
    return interval({...f,state:v},600,w=>w.places.garden.sensors.post.available=false);
  }
  const denied=cast(601),open=cast(600),match=x=>x.effects.find(t=>t.spell===sensor.id);
  assert(!match(denied));assert(match(open));
  const read=(v,sense='seeing')=>{
    const e=event(v,actor,{sense,location:'post',viewer:other,visible:true,truesight:true});
    const fact={actor,location:'post',region:'north',kind:'place',observed:true,sense,
      stamp:v.sceneStamp,revision:v.revision,permitted:true,words:'Water.'};
    const observe=facts=>view(sensor.observe(cold(v),{...e,facts}),actor).memories;
    return {lines:observe([fact]),empty:observe([]),orb:sensor.appearance(cold(v),e)};
  };
  const visible=read(open);eq(visible.lines,['Water.']);assert(visible.orb?.luminous);
  const masked={lines:[],empty:[],orb:null};
  for(const temple of [false,true]){
    const behind=cold(open);addBarrier(behind,temple,5);eq(read(behind),masked);
    const near=cold(open);addBarrier(near,temple,5,p(at.q,4));eq(read(near),visible);
    behind.turn.actions=1;
    const changed=sensor.switchSense(behind,event(behind,actor,{sense:'hearing'}));
    eq(read(changed,'hearing'),masked);
    changed.clock+=5;eq(read(changed,'hearing'),visible);
  }
  const otherSeal=cold(open);addBarrier(otherSeal,false,5,at,['divination']);eq(read(otherSeal),visible);
  return {actor,placement:index?'sanctum':'temple',paidAndRestored:2,quoteEqual:true,
    postCast:['temple','sanctum'],adjacent:true,switched:true,expired:true};
}
console.log(JSON.stringify(seats.map(run)));
