'use strict';
const {example,assert,p,Conditions,follow}=require('./spiritual-weapon.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const h=require('../../../campaign/spell-levels/2/calm-emotions.cjs');
const {cast,actor,other,report}=example(h,'hero',2,({s,a,actor,other})=>{
  Object.assign(s.units[other],{type:'humanoid',conditions:[{id:'prior',kind:'frightened'}]});
  Object.assign(s.units.guardian,{type:'humanoid',hostileTo:[actor],saves:{cha:0}});
  a.origin=p(8);
  a.recipients={
    [other]:{reviewed:true,voluntaryFailure:true,mode:'suppress',condition:'prior'},
    guardian:{reviewed:true,voluntaryFailure:false,mode:'indifferent',toward:[actor]}
  };
},[[20,1]]);
assert(!Conditions.traits(cast,other).frightened&&h.indifferent(cast,'guardian',actor));
const hurt=follow(h.harm,cast,'harm',{actor:'guardian',attacked:true});
assert(!h.indifferent(hurt,'guardian',actor)&&!Conditions.traits(hurt,other).frightened);
const end=Focus.resolve(hurt,{actor,revision:hurt.revision,instance:hurt.effects[0].instance,reason:'release'});
assert(Conditions.traits(end,other).frightened);
report(end);
