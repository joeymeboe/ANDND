'use strict';
const cage=require('../../../campaign/spell-levels/7/forcecage.cjs');
const {site,assert,point,cold,sha,add}=require('../../dm-spell-ceremony.cjs');
const {scene,absent,Links}=require('../../dm-spell-agents.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {blocked}=require('../../../campaign/spell-world/space.cjs');
const f=site(cage,'hero',7,'board'),{s,q,a,actor,other}=f;
add(f,'ruby-dust',150000);
const {cells,links}=s.places.room;
for(let i=6;i<=10;i++){
  const p={...point(i),r:1};
  cells.push(p);
  for(const t of [point(i),...i>6?[{...p,q:i-1}]:[]])
    for(const [from,to] of [[p,t],[t,p]])links.push({from,to,feet:5,walk:true,spread:true});
}
s.units[other].saves.cha=0;
Object.assign(s.units.guardian,{position:point(8),width:2});
Object.assign(a,{origin:point(7),shape:'box',feet:10,surveyed:true,contactFree:true,
  pushes:[{id:'guardian',path:[point(9)]}]});
const quote=create(library,scene,[cage]).quote(s,q);
const journal=segment(library,scene,s,[cage]);
const saved=journal.append(journal.begin(),{kind:'confirm',choice:q,quote,replace:null},absent);
const cast=journal.restore(cold(saved));
assert.deepEqual(cast,saved.state);
assert.equal(cast.casters[actor].pools['slot-7'].remaining,s.casters[actor].pools['slot-7'].remaining-1);
assert.deepEqual(cast.casters[actor].components,s.casters[actor].components);
assert.deepEqual(cast.last.events[0].trapped,[other]);
assert.deepEqual(cast.units.guardian.position,point(9));
const projected=cage.project(cast,'room');
assert(blocked(projected,'room',point(7),point(6)));
assert(blocked(projected,'room',point(8),point(9),'ray'));
assert(!blocked(projected,'room',point(7),point(8)));
assert.deepEqual(cast.walls,{});
const attempt={actor:other,instance:cast.effects[0].instance,kind:'teleport',place:'room',
  stamp:cast.sceneStamp,revision:cast.revision,reviewed:true,paid:true,serial:1};
const denied=cage.escape(cast,attempt,scene(cast),()=>16);
assert.equal(denied.lastEscape.save.dc,17);
assert.equal(denied.lastEscape.allowed,false);
assert.deepEqual(denied.units,cast.units);
assert.deepEqual(cage.project(Links.advance(denied,3600),'room').walls,{});
console.log(JSON.stringify({id:q.id,actor,cast:sha(cast),escape:sha(denied)}));
