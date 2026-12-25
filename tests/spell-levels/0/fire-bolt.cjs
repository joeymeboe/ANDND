'use strict';
// Synthetic pilot only. The world lane supplied the rolls and expected results.
const assert=require('node:assert/strict');
const {load,present}=require('../../spell-world/pilot.cjs');
const {p}=require('../../spell-world/scenes.cjs');
const expected=require('../../spell-world/fire-bolt.json');
const {library}=require('../../spell-engine/pilot.cjs');
const {derive}=require('../../../campaign/spell-access.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const W=require('../../../campaign/spell-world/targets.cjs');
const bolt=require('../../../campaign/spell-levels/0/fire-bolt.cjs');
const timing=require('../../../game/spell-timing.js');

function fixture(actor,concealed=false,mode='board'){
  // load() assigns the requested seat to a cleric and the other to a wizard.
  const f=load(actor==='hero'?'ally':'hero',mode,concealed);
  assert.equal(f.other,actor);
  f.state.turn=timing.start(actor);
  f.choice={...f.choice,actor,id:'fire-bolt',mode:'cantrip',rank:0,targets:[expected.target]};
  f.engine=create(library,f.scene,[bolt]);
  return f;
}
function cast({state,choice,engine},draws){
  const before=structuredClone(state),quote=engine.quote(state,choice);
  assert.deepEqual([quote.kind,quote.seconds,quote.pool,quote.material,quote.replace],['action',0,null,null,null]);
  assert.deepEqual(state,before);
  let cursor=0;
  const next=engine.commit(state,choice,quote,null,(sides,index)=>{
    assert.equal(index,cursor);
    assert.equal(sides,draws[cursor]?.[0],'unexpected die at draw '+index);
    return draws[cursor++][1];
  });
  assert.equal(cursor,draws.length);
  assert.deepEqual(next.last.rolls,draws.map(([sides,value])=>({sides,value})));
  assert.equal(next.last.events.length,1);
  assert.equal(next.last.events[0].id,choice.targets[0]);
  assert.equal(next.revision,state.revision+1);
  assert.equal(next.turn.actions,0);
  assert.deepEqual(next.casters,before.casters);
  assert.deepEqual(state,before);
  return {next,event:next.last.events[0]};
}
function checkDraws(actor){
  for(const c of expected.cases){
    const f=fixture(actor,c.concealed),target=f.state.units[expected.target];
    assert.deepEqual([target.ac,target.hp],[expected.ac,expected.hp]);
    const {next,event}=cast(f,c.draws),a=event.attack;
    assert.deepEqual([a.mod,a.dc,a.total,a.passes,a.crit],
      [expected.bonus,expected.ac+c.cover,c.total,c.hit,c.id==='critical'],c.id);
    assert.equal(next.units[expected.target].hp,c.hp,c.id);
    assert.deepEqual(event.part,c.hit?
      {values:c.draws.slice(1).map(d=>d[1]),sum:expected.hp-c.hp,type:'fire'}:undefined,c.id);
    assert.equal(event.ignited,undefined);
    if(c.concealed)assert.deepEqual(next.units.unseen,f.state.units.unseen);
  }
}
function checkScaling(actor){
  // Total level varies with the wizard class held at one and all slots spent.
  for(const [characterLevel,n] of [[1,1],[4,1],[5,2],[10,2],[11,3],[16,3],[17,4],[20,4]]){
    const f=fixture(actor),caster=f.state.casters[actor];
    f.state.casters[actor]={...derive(library,{actor,cls:'wizard',level:1,characterLevel,
      mods:{int:3},cantrips:['fire-bolt']},{'slot-1':2}),components:caster.components};
    Object.assign(f.state.units.guardian,{hp:100,maxHp:100});
    for(const [d20,count] of [[19,n],[20,n*2]]){
      const {event,next}=cast(f,[[20,d20],...Array(count).fill([10,2])]);
      assert.deepEqual(event.part,{values:Array(count).fill(2),sum:count*2,type:'fire'});
      assert.equal(next.units.guardian.hp,100-count*2);
    }
  }
}
function checkPreview(actor){
  const clear=fixture(actor),hidden=fixture(actor,true),view=present(hidden);
  assert.deepEqual(view,present(clear));
  assert.deepEqual(view.actions.map(a=>a.label),['Aim at guardian','Aim at book']);
  assert.deepEqual(view.area.ids,['guardian']);
  assert.doesNotMatch(JSON.stringify(view),/unseen|cover|binding/i);
  const spec=bolt.spec({rank:0,characterLevel:1}).target;
  for(const [f,cover] of [[clear,0],[hidden,2]]){
    const scene=f.scene(f.state,actor);
    assert.deepEqual(W.preview(scene,actor,spec,f.choice.targets),{ids:['guardian'],cells:[]});
    assert.deepEqual(W.bind(scene,actor,spec,f.choice.targets).result.cover,[cover]);
  }
}
function checkSelection(actor){
  const {state,choice,engine}=fixture(actor,true),quote=engine.quote(state,choice);
  const moved=structuredClone(state);
  moved.units.guardian.position=p(2,1);
  const before=structuredClone(moved);
  assert.notEqual(engine.quote(moved,choice).binding,quote.binding);
  let draws=0;
  assert.throws(()=>engine.commit(moved,choice,quote,null,()=>++draws),/confirmation changed/);
  const swapped={...choice,targets:[actor==='hero'?'ally':'hero']};
  assert.throws(()=>engine.commit(state,swapped,quote,null,()=>++draws),/confirmation changed/);
  assert.equal(draws,0);
  assert.deepEqual(moved,before);
  for(const targets of [[],['unseen'],['guardian','book']])
    assert.throws(()=>engine.quote(state,{...choice,targets}),/Invalid spell target/);
  assert.throws(()=>engine.quote(state,{...choice,rank:1}),/grant/);
  for(const [change,error] of [[{canSpeak:false},/verbal/],[{freeHands:0},/free hand/]]){
    const blocked=structuredClone(state);
    Object.assign(blocked.casters[actor].components,change);
    assert.throws(()=>engine.quote(blocked,choice),error);
  }
  for(const feet of [120,125]){
    const f=fixture(actor,false,'field'),from=f.state.units[actor].position,to=p(from.q,from.r-feet/5);
    f.state.units.guardian.position=to;
    f.geometry.cells.push(to);
    f.geometry.rays.push({from,to,clear:true,visible:true,cover:0});
    if(feet===120)assert.equal(cast(f,[[20,9],[10,6]]).next.units.guardian.hp,9);
    else assert.throws(()=>f.engine.quote(f.state,f.choice),/Invalid spell target/);
  }
}
function checkObjects(actor){
  const f=fixture(actor);
  f.choice.targets=['book'];
  // The pilot's generic aiming menu includes scenery without combat stats.
  assert.throws(()=>f.engine.quote(f.state,f.choice),/Invalid spell attack/);
  const book=f.state.units.book={...f.geometry.objects.pop(),kind:'object',ac:14,hp:10,maxHp:10,
    flammable:true,wornBy:null,carriedBy:null,burning:false};
  for(const carriedBy of [null,actor]){
    book.carriedBy=carriedBy;
    const {next,event}=cast(f,[[20,12],[10,3]]);
    assert.equal(next.units.book.hp,7);
    assert.equal(next.units.book.burning,carriedBy===null);
    assert.equal(!!event.ignited,carriedBy===null);
  }
}
function verify(){
  assert.equal(expected.edition,'2014');
  assert.deepEqual(expected.cases.map(c=>c.id),['short','tie','cover','covered-tie','critical']);
  const row=library.lookup('fire-bolt');
  assert.deepEqual([row.source,row.page,row.level,row.range,row.attack,row.components,row.damageTypes],
    ['phb',242,0,['point','feet',expected.range],['R'],['V','S'],['fire']]);
  const options=require('../../../campaign/dm-spell-options.json').rows.find(r=>r.id===row.id);
  assert.deepEqual(options.characterDice,[{1:'1d10',5:'2d10',11:'3d10',17:'4d10'}]);
  assert.deepEqual(options.facets,['creature','object']);
  for(const [rank,characterLevel] of [[1,1],[0,0],[0,21],[0,4.5]])
    assert.throws(()=>bolt.spec({rank,characterLevel}),/Invalid Fire Bolt/);
  for(const actor of ['hero','ally']){
    checkDraws(actor);
    checkScaling(actor);
    checkPreview(actor);
    checkSelection(actor);
    checkObjects(actor);
    console.log('PASS',actor,'Fire Bolt',expected.cases.map(c=>c.id).join(', '),
      '| normal and critical L1/4/5/10/11/16/17/20 | private cover | stale aim | V/S | 120/125 ft | scenery and ignition');
  }
}
if(require.main===module)verify();
module.exports={verify};
