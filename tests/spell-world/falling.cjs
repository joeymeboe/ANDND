'use strict';
const assert=require('node:assert/strict');
const {load}=require('./pilot.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {resolve}=require('../../campaign/spell-focus.cjs');
const {stage,settle}=require('../../campaign/spell-world/falling.cjs');
const fly=require('../../campaign/spell-levels/3/fly.cjs');
const counter=require('../../campaign/spell-levels/3/counterspell.cjs');
const floor=(_,p)=>({...p,z:0}),closed=()=>true,never=()=>assert.fail('unpaid roll');
const cold=s=>JSON.parse(JSON.stringify(s));
const results=[];
for(const actor of ['hero','ally'])for(const mode of ['room','board'])for(const success of [false,true]){
  const {state:s,choice,scene,other}=load(actor,mode,false);
  const engine=create(library,scene,[counter,fly]);
  s.counterOffers={hero:['ally'],ally:['hero']};
  for(const seat of [actor,other]){
    const book=['counterspell','fly'];
    const caster=derive(library,{actor:seat,cls:'wizard',level:13,mods:{int:4},prepared:book,learned:book});
    s.casters[seat]={...caster,components:{canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
      items:[{id:'pouch',owner:seat,type:'components',quantity:1}]}};
  }
  const q={...choice,id:'fly',rank:6,targets:[actor]};
  const first=engine.commit(s,q,engine.quote(s,q),null,never);
  const pick=(s,r)=>engine.offers(s).find(x=>x.approval?.rank===r);
  const second=engine.respond(cold(first),pick(first,4),never);
  const tape=success?[10]:[9,12];
  const cast=engine.respond(cold(second),pick(second,3),n=>{assert.equal(n,20);return tape.shift()});
  assert.deepEqual(tape,[]);
  assert.equal(fly.airborne(cast,actor),success);
  const slots=[cast.casters[actor].pools['slot-6'],cast.casters[other].pools['slot-4'],cast.casters[actor].pools['slot-3']].map(x=>x.remaining);
  assert.deepEqual(slots,[0,2,2]);
  assert.deepEqual(cast.turn.reactions,{hero:false,ally:false});
  const row={actor,mode,success,slots};results.push(row);
  if(!success){assert.equal(cast.effects.length,0);continue}
  const posed=cold(cast);posed.units[actor].position.z=4;
  const released=resolve(posed,{revision:posed.revision,reason:'release',actor,instance:posed.effects[0].instance},never);
  const pending=stage(posed,released,floor),revision=pending.revision;
  assert.equal(pending.pendingFall[0].feet,20);
  assert.throws(()=>settle(pending,revision,floor,()=>false,never));
  assert.throws(()=>settle(pending,revision,(_,p)=>({...p,z:1}),closed,never));
  const occupied=cold(pending);occupied.units[other].position=floor(actor,posed.units[actor].position);
  assert.throws(()=>settle(occupied,revision,floor,closed,never));
  const land=input=>settle(input,revision,floor,closed,(s,i)=>{assert.equal(s,6);return [3,4][i]});
  const end=land(pending),u=end.units[actor];
  assert.deepEqual(end,land(cold(pending)));
  assert.throws(()=>land(end));assert.equal(end.pendingFall,undefined);
  assert.equal(u.hp,8);assert.equal(u.conditions.at(-1).kind,'prone');
  assert.deepEqual(u.position,floor(actor,posed.units[actor].position));
  assert.deepEqual(end.casters,cast.casters);
  const rescue=cold(pending);
  rescue.effects.push({target:actor,spell:'feather-fall',until:s.clock+60});
  const safe=settle(rescue,revision,floor,closed,never);
  assert.equal(safe.units[actor].hp,15);assert.deepEqual(safe.units[actor].conditions,[]);
  assert.deepEqual(safe.effects,[]);
  Object.assign(row,{feet:end.lastFall.feet,damage:end.lastFall.delta.damage,position:u.position,prone:true,rescuedHp:15});
}
console.log(JSON.stringify(results,null,2));
