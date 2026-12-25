'use strict';
const assert=require('node:assert/strict');
const F=require('./scenes.cjs'),W=require('../../campaign/spell-world/targets.cjs');
const {adapt,offers}=require('../../campaign/spell-world/scene.cjs');
const {pilot,library}=require('../spell-engine/pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {p,map}=F;
const blast={kind:'point',range:20,area:{shape:'sphere',size:5}},aim=p(3,1);
function load(actor='hero',mode='board',concealed=true){
  const {state,choice,other}=pilot(actor);
  const points={hero:p(2,5),ally:p(3,5),guardian:p(3,1)};
  for(const [id,u] of Object.entries(state.units))u.position=points[id];
  if(concealed)state.units.unseen={...state.units.guardian,position:p(3,2),hidden:true};
  const objects=[{id:'book',team:'neutral',position:p(2,4)}];
  const cells=mode==='board'?F.yard().observers.hero.cells:[...Object.values(points),p(3,2),p(2,4),p(4,5)];
  const eyes=()=>({ids:['hero','ally','guardian','book'],cells});
  const geometry={mode,id:mode==='board'?'yard':mode,feet:5,objects,observers:{hero:eyes(),ally:eyes()}};
  if(mode==='board')geometry.map=map;
  else{
    geometry.cells=cells;
    geometry.rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
  }
  state.context=mode;
  const scene=(s,k)=>adapt(s,geometry,k);
  const engine=create(library,scene);
  return {state,choice,other,geometry,scene,engine};
}
function present(f){
  const {state,choice,scene}=f,actor=choice.actor,s=scene(state,actor);
  const entries=[
    {targets:['unseen'],label:'Unseen occupant',verb:'ability'},
    {targets:['guardian'],label:'Aim at guardian',verb:'ability'},
    {targets:['book'],label:'Aim at book',verb:'ability'}];
  const menu=offers(s,actor,{kind:'either',range:20},entries,i=>'offer-'+i);
  return {actions:menu.actions,area:W.preview(s,actor,blast,[],aim)};
}
function verify(){
  for(const actor of ['hero','ally']){
    const a=load(actor),b=load(actor,'board',false);
    assert.deepEqual(present(a),present(b));
    for(const f of [a,b]){
      const cast=f.scene(f.state,f.other);
      const bolt={kind:'either',range:120,sight:false};
      assert.deepEqual(W.bind(cast,f.other,bolt,['guardian']).result.cover,[f===a?2:0]);
      assert.deepEqual(W.preview(cast,f.other,bolt,['guardian']),{ids:['guardian'],cells:[]});
    }
    const {state,choice,scene}=a,s=scene(state,actor);
    assert.deepEqual(W.bind(s,actor,blast,[],aim).result.ids,['guardian','unseen']);
    assert.deepEqual(present(a).area.ids,['guardian']);
    assert.deepEqual(present(a).actions.map(o=>o.label),['Aim at guardian','Aim at book']);
    assert(!JSON.stringify(present(a)).includes('unseen'));
    const menu=offers(s,actor,{kind:'creature',range:20},
      [{targets:['guardian'],label:'Aim at guardian',verb:'ability'}],i=>'offer-'+i);
    assert.deepEqual(menu.resolve('offer-0',s).ids,['guardian']);
    const moved=structuredClone(state);
    moved.units.guardian.position=p(2,1);
    assert.throws(()=>menu.resolve('offer-0',scene(moved,actor)),/selection changed/);
    assert.throws(()=>menu.resolve('offer-1',s));
    for(const mode of ['board','field','room']){
      const f=load(actor,mode),{other,choice,engine,state}=f,before=structuredClone(state);
      const quote=engine.quote(state,choice);
      const {binding,...published}=quote,{binding:otherBinding,...expected}=pilot(actor).quote;
      assert.deepEqual(published,expected);
      assert.match(binding,/^[a-f0-9]{64}$/);assert.notEqual(binding,otherBinding);
      const shifted=structuredClone(state);shifted.units[other].position=p(4,5);
      assert.throws(()=>engine.commit(shifted,choice,quote,null),/confirmation changed/);
      assert.deepEqual(shifted.casters,state.casters);
      assert.deepEqual(state,before);
      const next=engine.commit(state,choice,quote,null,()=>assert.fail('draw'));
      assert.equal(next.casters[actor].pools['slot-1'].remaining,1);
      assert.deepEqual(next.effects.map(e=>e.target),[actor,other]);assert.equal(next.turn.actions,0);
      assert.deepEqual(state,before);
      const hidden=structuredClone(state);hidden.units[other].hidden=true;
      assert.throws(()=>engine.commit(hidden,choice,quote,null));assert.deepEqual(hidden.casters,state.casters);
      if(mode==='room'){
        f.geometry.rays=[];
        assert.throws(()=>engine.quote(state,choice));assert.deepEqual(state,before);
      }
    }
  }
  console.log('PASS public yard with book and guardian, opaque options, concealed pair, legal move rejected. Both seats pay once for Bless in board, field and measured room.');
}
if(require.main===module)verify();
module.exports={load,present,blast,aim};
