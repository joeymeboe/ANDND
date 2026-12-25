'use strict';
// One private journal. The two attacks consume distinct effects and use
// different proficiencies. The third effect ends when the minute elapses.
const assert=require('node:assert/strict');
const {setup}=require('../../spell-world/cast.cjs');
const {grant,none}=require('../../spell-world/authority.cjs');
const {p}=require('../../spell-world/geometry.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const Timing=require('../../../game/spell-timing.js');
const Links=require('../../../campaign/spell-engine/links.cjs');
const h=require('../../../campaign/spell-levels/0/magic-stone.cjs');
const {state:s,choice,geometry,scene}=setup('room','hero');
s.casters.hero=grant('hero',h.id);
assert.equal(s.casters.hero.cls,'druid');
s.turnNo=1;s.clock=10;s.places={room:{authorized:true}};
for(const u of Object.values(s.units))u.place='room';
const stones=['amber','birch','cobalt'].map(id=>({id,serial:'copy-'+id}));
for(const {id,serial} of stones){
  s.units[id]={kind:'object',type:'pebble',place:'room',position:p(2,5),carriedBy:'hero',
    instance:serial,occupies:false,destroyed:false};
  geometry.observers.hero.ids.push(id);
  geometry.observers.ally.ids.push(id);
}
s.effects.push({spell:h.id,rank:0,caster:'hero',instance:1,concentration:false,target:'amber',
  stone:'copy-amber',holder:'hero',mod:4,start:0,until:60});
s.attackModifiers={hero:{guardian:{advantage:0,disadvantage:0}}};
const q={...choice,id:h.id,rank:0,mode:'cantrip',targets:[],decision:'imbue'};
const handler=h.handler((state,actor)=>({imbue:{actor,place:'room',stamp:state.sceneStamp,
  revision:state.revision,reviewed:true,spell:h.id,rank:0,subjects:[],stones}}));
const engine=create(library,scene,[handler]),quote=engine.quote(s,q);
assert.equal(quote.pool,null);
assert.doesNotMatch(JSON.stringify(quote),/amber|birch|cobalt/);
const log=segment(library,scene,s,[handler],{execute(state,e,draw){
  if(e.kind==='confirm')return engine.commit(state,e.choice,e.quote,null,draw);
  if(e.kind==='next')return {...state,turn:Timing.next(state.turn,'ally'),
    turnNo:state.turnNo+1,revision:state.revision+1};
  if(e.kind==='transfer')return h.transfer(state,e,scene(state,e.actor));
  return h.attack(state,e,scene(state,e.actor),draw);
}});
let record=log.append(log.begin(),{kind:'confirm',choice:q,quote,replace:null},none);
assert.deepEqual(record.state.casters,s.casters);
assert.equal(record.state.turn.actions,1);assert.equal(record.state.turn.bonus,false);
assert.deepEqual(record.state.effects.map(e=>e.instance),[2,2,2]);
function event(stone){
  const {revision,sceneStamp:stamp,turnNo:turn,turn:{active:actor}}=record.state;
  return {actor,turn,stamp,revision,place:'room',reviewed:true,caster:'hero',instance:2,stone,serial:'copy-'+stone};
}
record=log.append(record,{...event('amber'),kind:'transfer',recipient:'ally',interactionApproved:true},none);
const aim={target:'guardian',attackApproved:true,landing:{hit:p(3,1),miss:p(3,2)}};
record=log.append(record,{...event('birch'),...aim,kind:'sling',rangeReviewed:true,range:30},
  d=>{assert.equal(d,20);return 1});
assert(!record.state.lastStone.event.attack.passes);
assert.equal(record.state.turn.actions,0);
assert.deepEqual(record.state.effects.map(e=>e.target),['amber','cobalt']);
record=log.append(record,{kind:'next'},none);
record=log.append(record,{...event('amber'),...aim,kind:'throw'},(d,i)=>{
  assert.equal(d,[20,6][i]);return [8,5][i];
});
const out=log.restore(JSON.parse(JSON.stringify(record)));
assert.deepEqual(out,record.state);
assert.equal(out.lastStone.event.attack.mod,6);
assert.equal(out.lastStone.event.attack.total,14);
assert.equal(out.lastStone.event.delta.damage,9);
assert.equal(out.units.guardian.hp,6);
assert.deepEqual(out.effects.map(e=>e.target),['cobalt']);
assert.equal(out.units.amber.carriedBy,null);
assert.equal(out.turn.actions,0);
assert.deepEqual(Links.advance(out,60).effects,[]);
console.log('Magic Stone · one Druid bonus cast, handoff, miss, ally +6 hit for 9, remaining link expired, exact replay');
