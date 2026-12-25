// Host choices via the same narrow public projection as the joined yard.
'use strict';
const assert=require('node:assert/strict');
const {derive}=require('../campaign/spell-access.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {create}=require('../campaign/spell-session.cjs');
const {options}=require('../campaign/spell-options.cjs');
const {setup}=require('./spell-world/cast.cjs');
const bolt=require('../campaign/spell-levels/0/fire-bolt.cjs');
const noRoll=()=>assert.fail('Unexpected draw');
function sample(actor,id='detect-magic',entry='sheet'){
  const {state,geometry,other}=setup('field',actor);
  const cleric=id==='greater-restoration',attack=id==='fire-bolt';
  const features=id==='detect-magic'?[{id:'gift',ability:'int',max:1,reset:'long',rank:1,spell:id}]:[];
  const p=derive(library,{actor,cls:cleric?'cleric':'wizard',mods:cleric?{wis:3}:{int:3},
    level:cleric?9:3,learned:attack?[]:[id],prepared:attack?[]:[id],cantrips:attack?[id]:[],
    rituals:id==='detect-magic'?[id]:[],features});
  p.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],items:[
    {owner:actor,type:'book',id:'tome',quantity:1},
    {owner:actor,type:'diamond-dust',id:'dust',quantity:1,copper:10000}]};
  state.casters[actor]=p;
  state.units[other].exhaustion=1;
  geometry.permitted={[actor]:[id]};
  const plan=cleric?{id,target:'Companion',targets:[other],condition:'exhaustion'}:
    attack?{id,target:'Guardian',targets:['guardian']}:{id,target:'Self',targets:[]};
  const input={library,handlers:[bolt],geometryFor:()=>geometry};
  const accepted={items:{'diamond-dust':'diamond dust'},features:{'feature-gift':'Gift'}};
  const plans=()=>Array.isArray(entry)?entry.map(condition=>({...plan,condition})):
    entry==='both'?[plan,plan]:entry==='sheet'?[plan]:[structuredClone(plan)];
  const host=(names=accepted)=>create({...input,...options({...input,plans,...names})});
  return {state,session:host(),host};
}
function verify(){
  const play='0'.repeat(32);
  for(const actor of ['hero','ally']){
    const {state:s,session,host}=sample(actor);
    const menu=(state,reader=session)=>reader.menu({revision:0,state},play);
    const start=structuredClone(s),first=menu(s);
    const labels=first.actions.map(a=>a.label);
    assert.equal(labels.length,4);
    for(const text of ['Slot 1 · 4 left','Slot 2 · 2 left','Ritual · No slot · 10m 6s','Gift · Level 1 · 1 left'])
      assert(labels.some(x=>x.includes(text)),text);
    for(const entry of ['actions','both']){
      const f=sample(actor,'detect-magic',entry);
      assert.deepEqual(menu(f.state,f.session).actions,first.actions);
    }
    assert.equal(menu(s,host({})).actions.length,3);
    const apply=(reader,state,action)=>{
      const m=menu(state,reader),a=m.actions.find(r=>r.label.includes(action));
      assert(a,action);
      return reader.execute(state,m.resolve(m.stamp,a.id),noRoll);
    };
    for(const mode of ['Slot 1','Slot 2','Gift','Ritual']){
      const held=apply(session,s,mode);
      assert.deepEqual(apply(session,held,'Cancel'),s);
      const result=apply(session,held,'Confirm');
      const pools=result.casters[actor].pools;
      for(const [key,label] of [['slot-1','Slot 1'],['slot-2','Slot 2'],['feature-gift','Gift']])
        assert.equal(pools[key].remaining,pools[key].max-Number(label===mode));
      if(mode==='Ritual')assert.equal(result.pending.remaining,606);
    }
    assert.deepEqual(s,start);
    const c=sample(actor,'greater-restoration');
    assert.equal(menu(c.state,c.host({})).actions.length,0);
    assert.match(menu(c.state,c.session).actions[0].label,/Reduce exhaustion by 1/);
    const ids=['exhaustion','private-one','private-two'];
    const multi=sample(actor,'greater-restoration',ids);
    const other=actor==='hero'?'ally':'hero';
    const effects=multi.state.units[other].conditions=[
      {kind:'charmed',id:ids[1]},{kind:'petrified',id:ids[2]}];
    const cures=menu(multi.state,multi.session).actions.map(a=>a.label);
    assert.equal(cures.length,3);
    assert.doesNotMatch(JSON.stringify(cures),/private-/);
    const picked=apply(multi.session,multi.state,'End petrification');
    assert.match(menu(picked,multi.session).actions[0].label,/End petrification/);
    const cured=apply(multi.session,picked,'Confirm');
    assert.deepEqual(cured.units[other].conditions,[effects[0]]);
    assert.equal(cured.units[other].exhaustion,1);
    effects[1].kind='charmed';
    assert.deepEqual(menu(multi.state,multi.session).actions.map(a=>a.label),[cures[0]]);
    const choice=apply(c.session,c.state,'Consumes 1 × diamond dust (100 gp)');
    const changed=structuredClone(choice);
    changed.casters[actor].components.items[1].copper=10500;
    assert.throws(()=>apply(c.session,changed,'Confirm'),/no longer available|changed/);
    assert.equal(changed.casters[actor].components.items[1].quantity,1);
    const done=apply(c.session,choice,'Confirm');
    assert.equal(done.casters[actor].components.items[1].quantity,0);
    assert.equal(done.casters[actor].pools['slot-5'].remaining,0);
    const f=sample(actor,'fire-bolt'),v=menu(f.state,f.session);
    assert.match(v.actions[0].label,/1d10 fire on hit.*2d10 on crit.*Hit chance unknown/);
    f.state.units.guardian.ac=99;
    assert.equal(JSON.stringify(menu(f.state,f.session)),JSON.stringify(v));
    console.log('PASS',actor,'slot, ritual, limited grant, changed consumable, alternate entry and hidden AC');
  }
}
if(require.main===module)verify();
module.exports={sample};
