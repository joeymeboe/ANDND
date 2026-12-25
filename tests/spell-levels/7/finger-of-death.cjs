'use strict';
const spell=require('../../../campaign/spell-levels/7/finger-of-death.cjs');
const {site,assert,sha,cold}=require('../../dm-spell-ceremony.cjs');
const {admit,event}=require('../../dm-spell-called.cjs');
const {scene,Links}=require('../../dm-spell-agents.cjs');
const {turn}=require('../3/magic-circle.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {s,q,a,actor,other}=site(spell,'hero',7,'board'),target='guardian',origin='test-origin';
s.turnNo=s.turnSerial;q.targets=[target];
Object.assign(s.units[target],{origin,hp:18,maxHp:20});
Object.assign(a,{target,origin,typeReviewed:true,formResolved:true,nextCasterTurn:s.turnSerial+2});
const roster=[];
s.summonSheets={};
admit({s,q,a:{roster}},'risen',{type:'undead',species:'zombie',page:316,hp:22,ac:8,speed:20,initiative:-2,cr:0.25});
const quote=create(library,scene,[spell]).quote(s,q),reader=segment(library,scene,s,[spell]);
assert.doesNotMatch(JSON.stringify(quote),/test-origin|zombie|summonSheets|risen/);
const saved=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},n=>n===8?3:6);
const cast=reader.restore(cold(saved));
assert.deepEqual(cast,saved.state);
assert.equal(cast.casters[actor].pools['slot-7'].remaining,s.casters[actor].pools['slot-7'].remaining-1);
assert.deepEqual(cast.last.rolls.map(r=>r.sides),[8,8,8,8,8,8,8,20]);
assert.equal(cast.last.events[0].delta.damage,51);
assert(cast.units[target].dead&&!cast.units.risen);
const raise=st=>spell.rise(st,{kind:'rise',actor,target,origin,instance:cast.last.local.instance,
  spell:q.id,turn:st.turnSerial,stamp:st.sceneStamp,revision:st.revision,reviewed:true,
  startVerified:true,bodyApproved:true,placementVerified:true,templatesApproved:true,contactFree:true,
  place:'room',roster});
assert.throws(()=>raise(cast));
const start=turn(turn(cast,other),actor);
start.turnSerial=start.turnNo;
const risen=raise(start),z=risen.units.risen;
assert.equal(z.owner,actor);
assert.equal(z.species,'zombie');
assert.equal(risen.calls[0].until,null);
assert.deepEqual(z.position,cast.units[target].position);
assert(!risen.units[target].occupies&&risen.units[target].dead);
assert.throws(()=>raise(risen));
const later=Links.advance(risen,86400);
const command=event(later,later.calls[0],{kind:'command',targets:['risen'],order:'guard',
  orderApproved:true,heard:true,verbal:true,understood:true});
const ordered=spell.command(later,command);
assert.equal(ordered.units.risen.order,'guard');
assert.deepEqual(ordered.turn,later.turn);
assert.deepEqual(ordered.casters,cast.casters);
console.log(JSON.stringify({id:q.id,actor,journal:sha(saved),risen:sha(risen),ordered:sha(ordered)}));
