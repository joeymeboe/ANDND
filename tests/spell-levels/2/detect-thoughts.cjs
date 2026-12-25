'use strict';
const {example,assert,p,next,follow}=require('./spiritual-weapon.cjs');
const {view}=require('../../../campaign/spell-rulings/knowledge.cjs');
const h=require('../../../campaign/spell-levels/2/detect-thoughts.cjs');
const barrier={reviewed:true,rockInches:0,metalInches:0,lead:false,protected:false};
const {cast,actor,other,report}=example(h,'ally',2,({s,a,actor,other})=>{
  Object.assign(s.units[other],{hidden:true,position:p(5),languages:['common'],mods:{int:2}});
  s.units[actor].mods={int:4};s.units[other].saves.wis=0;
  Object.assign(s.units.guardian,{position:p(6),languages:['common']});
  Object.assign(a,{mode:'scan',complete:true,barriers:{[other]:barrier,guardian:{...barrier,lead:true}}});
},[]);
assert.deepEqual(cast.effects[0].detected,[other]);
assert.deepEqual(view(cast,actor).memories,['You sense thinking creatures nearby.']);
const read=(s,mode,words)=>follow(h.focus,next(s,actor),'focus',{mode,subject:other,barrier,
  observation:{actor,subject:other,approved:true,kind:mode,words}},()=>1);
const surface=read(cast,'surface','A bell is on their mind.');
assert(!surface.turn.actions&&!view(surface,other).memories.length);
const deep=read(surface,'probe','They are worried about the time.');
assert(!deep.turn.actions&&deep.effects[0].probed&&view(deep,other).memories.length===1);
assert(!view(deep,'guardian').memories.length&&view(deep,actor).memories.length===3);
const end=follow(h.contest,next(deep,other),'contest',{barrier},(n,i)=>i?18:4);
assert(!end.effects.length&&!end.turn.actions&&end.lastAgent.events[0].subject.passes);
report(end);
