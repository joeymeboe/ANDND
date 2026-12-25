'use strict';
// Test the external injury handoff, never a player-supplied hit or roll.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../campaign/session-journal40.cjs');
const {connect}=require('../campaign/spell-reader.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {build}=require('./spell-world/encounter.cjs');
const {setup}=require('./spell-world/cast.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.creator2;
const House=require('../campaign/dm-house-events43.cjs');
const play='7'.repeat(32),rules='6'.repeat(64);
function trial(field){
  const actor=field?'hero':'ally',source=field?'ally':'hero';
  const env=field?setup('field',actor):build('board',source,2);
  const {encounter,...state}=env.initial??env.state;
  const g=env.g??env.geometry;
  const partyBuild=K.party(K.defaults('cleric'),{...K.defaults('cleric'),name:'Echo'});
  const house=field?House.start({inventory:{entry:'room'}},{partyBuild,play,seed:9}):undefined;
  if(house)house.actor=actor;
  state.revision=4;
  state.units[actor].conSave=1;
  const hp=state.units[actor].hp;
  const mine={caster:actor,spell:'shield-of-faith',target:actor,rank:1,instance:2,concentration:true,start:0,until:600};
  const spare={caster:source,spell:'resistance',target:actor,rank:0,instance:3,concentration:true,start:0,until:60};
  state.effects=[mine,spare];
  const options={library,geometryFor:()=>g,plans:()=>[],
    injuryFor:s=>s.revision===4?{kind:'injury',reviewed:true,revision:s.revision,actor,
      stamp:s.sceneStamp,part:{type:'force',sum:1}}:null};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-resistance-'));
  const dice=field?[[20,5],[4,4]]:[[20,5]];
  let store,reader;
  function reopen(){
    store?.close();store=open(dir);
    reader=connect({store,state,play,rules,house,frame:env.frame,options,draw:sides=>{
      const [die,value]=dice.shift();assert.equal(sides,die);return value;
    }});
  }
  try{
    reopen();reader.start();
    const view=reader.injury(0,'1'.repeat(32)),{actions,revision,stamp}=view;
    assert.equal(view.actor,actor);assert(view.pending);
    assert.deepEqual(actions.map(a=>a.label),['Use Resistance · Add 1d4 to the concentration save','Save without using Resistance']);
    assert.doesNotMatch(JSON.stringify(view),/focusSave|damage|force|instance|shield-of-faith/);
    if(!field)assert(reader.snapshot().changes.held);
    const req={actor,revision,stamp,id:actions[field?0:1].id,operation:'2'.repeat(32)};
    assert.throws(()=>reader.choose({...req,actor:source}));
    assert.throws(()=>reader.advance(revision,req.operation));
    assert.throws(()=>reader.injury(revision,req.operation));
    reopen();assert.deepEqual(reader.view(),view);
    const saved=reader.choose(req);
    reopen();assert.deepEqual(reader.choose(req),saved);
    const {state:out}=reader.snapshot();
    assert(!out.focusSave&&!saved.pending&&!dice.length);
    assert.deepEqual(out.effects,[field?mine:spare]);
    assert.equal(out.units[actor].hp,hp-1);
    assert.equal(out.lastFocus.total,field?10:6);
    assert.deepEqual(out.casters,state.casters);
    console.log('PASS',field?'field use':'board decline','one hit, suspended menu, cold retry');
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
for(const field of [true,false])if(!process.argv[2]||process.argv[2]===(field?'field':'board'))trial(field);
