'use strict';
const assert=require('node:assert/strict');
const {pilot}=require('../spell-engine/pilot.cjs');
const {perceive,observe,view}=require('../../campaign/spell-rulings/knowledge.cjs');
const {createHash}=require('node:crypto');
const cold=s=>JSON.parse(JSON.stringify(s));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function setup(actor='hero'){
  const {state:s,other}=pilot(actor);
  s.sceneStamp='room';s.clock=100;
  for(const [k,u] of Object.entries(s.units))Object.assign(u,{languages:[k==='guardian'?'elvish':'common'],
    intelligence:10,familiar:[],conditionImmunities:[],saves:{wis:0}});
  const event=(spell,rank,targets,option)=>({kind:'resolved',actor,spell,rank,targets,option,
    revision:s.revision,stamp:s.sceneStamp,instance:'cast-one'});
  return {s,other,event};
}
function test(){
  const rows=[];
  for(const actor of ['hero','ally']){
    const {s,other}=setup(actor);
    const audience=[actor,other,'guardian'];
    const room=who=>({stamp:'room',actor:who,revision:s.revision,facts:[
      {actor,kind:'magic',permitted:true,feet:30,visible:true,publicLabel:'Ring',school:'evocation'},
      {actor,kind:'magic',permitted:true,feet:5,visible:false,publicLabel:'private',school:'private'},
      {actor,kind:'magic',permitted:false,feet:5,visible:true,publicLabel:'private'},
      {actor,kind:'appearance',permitted:true,feet:120,visible:true,actual:'A painted curtain.',apparent:'A stone arch.',truesightApplies:true},
      {actor,kind:'heard',permitted:true,feet:10,audible:true,language:'elvish',speaker:'guardian',spoken:'Wait here.'},
      {actor,kind:'identified',permitted:true,feet:0,contact:true,completed:true,subject:'band',publicFinding:'The band sheds light.'},
      {actor,kind:'identified',permitted:true,feet:0,contact:true,completed:true,subject:'other',publicFinding:'private'}
    ]});
    const stamp={actor,stamp:'room',revision:s.revision};
    assert.deepEqual(perceive(s,actor,room(actor)),['A stone arch.']);
    assert.throws(()=>perceive(s,actor,room(actor),{...stamp,kind:'aura'}));
    for(const spell of ['true-seeing','tongues','detect-magic'])s.effects.push({spell,caster:actor,target:actor,until:110});
    assert.deepEqual(perceive(s,actor,room(actor)),['A painted curtain.','Wait here.','You sense magic nearby.']);
    const seen=observe(s,actor,room(actor),{...stamp,kind:'aura'});
    assert.equal(view(seen,actor).memories.at(-1),'Ring · evocation');
    assert.throws(()=>observe(seen,actor,room(actor),stamp));
    const clue=observe(seen,actor,{...room(actor),revision:seen.revision},{...stamp,revision:seen.revision,kind:'identify',subject:'band'});
    assert.equal(view(clue,actor).memories.at(-1),'The band sheds light.');
    const done=cold(clue);done.clock=110;
    assert.deepEqual(perceive(done,actor,{...room(actor),revision:done.revision}),['A stone arch.']);
    assert.deepEqual(perceive(s,other,room(other)),[]);
    assert.throws(()=>observe(s,other,room(actor)));
    const masked=room(actor);masked.facts=masked.facts.filter(x=>x.kind==='magic'&&x.permitted===false);
    assert.deepEqual(perceive(s,actor,masked),[]);
    for(const who of audience){
      assert.deepEqual(view(done,who),view(clue,who));
      if(who!==actor)assert.deepEqual(view(done,who).memories,[]);
      assert(!JSON.stringify(view(done,who)).includes('private'));
      rows.push({actor,observer:who,initial:hash(view(s,who)),seen:hash(view(clue,who)),restoredExpired:hash(view(done,who))});
    }
  }
  console.log(JSON.stringify(rows,null,2));
}
if(require.main===module)test();
module.exports={setup,cold,view,hash};
