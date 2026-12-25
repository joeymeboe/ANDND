'use strict';
const {assert,point:p,cold,view,setup,run,paid}=require('../../dm-spell-instant.cjs');
const rule=require('../../../campaign/spell-levels/5/steel-wind-strike.cjs');
function build({s,q,actor,other}){
  s.casters[actor].components={freeHands:0,canSpeak:false,armorProficient:true,focusTypes:[],items:[
    {id:'token',type:rule.material.id,owner:actor,quantity:1,copper:10,held:true}]};
  s.units[other].position=p(6);s.units.guardian.position=p(2);
  Object.assign(s.localChoice,{kind:'strike',place:'room',attackVisibilityReviewed:true});
  q.targets=['guardian',other];q.decision=s.localChoice.token;
}
function verify({s,actor,other},out){
  assert.equal(out.turn.actions,0);
  assert.deepEqual(out.casters[actor].components,s.casters[actor].components);
  assert.deepEqual(out.steelWind.targets,['guardian',other]);
  assert(out.last.events.every(e=>!e.attack.passes));assert.equal(out.last.rolls.length,2);
  const event={kind:'stay',revision:2,instance:2,actor};
  const stayed=rule.arrive(out,view(out),event);
  assert.deepEqual(stayed.units,out.units);assert(!stayed.steelWind);
  assert.throws(()=>rule.arrive(stayed,view(stayed),event));
}
function edges(){
  const f=setup(rule),{s,q,actor,engine,other}=f;build(f);
  for(const change of [t=>t.localChoice.attackVisibilityReviewed=false,t=>t.units.guardian.hidden=true,
    t=>t.units[other].position=p(7),t=>t.blocked=true,t=>t.casters.hero.components.items[0].copper=9,
    t=>{t.casters.hero.components.freeHands=1;t.casters.hero.components.items[0].held=false}]){
    const bad=cold(s);change(bad);assert.throws(()=>engine.quote(bad,q));
  }
  assert.throws(()=>engine.quote(s,{...q,targets:[other,other]}));
  const critical=paid(f,(sides,i)=>sides===10?3:i===0?20:1);
  assert.deepEqual(critical.last.events.map(e=>e.attack.crit),[true,false]);
  assert.equal(critical.last.events[0].part.values.length,12);
  assert.equal(critical.units.guardian.hp,84);
  assert.equal(critical.units[other].hp,120);
  const event={kind:'teleport',revision:2,actor,instance:2,decision:'after'};
  const dest=cold(critical);
  Object.assign(dest.localChoice,{kind:'destination',token:'after',position:p(7),revision:2,
    landAllowed:true,arrivalReviewed:true,beside:other});
  const landed=rule.arrive(dest,view(dest),event);
  assert.deepEqual(landed.units[actor].position,p(7));
  assert.deepEqual(landed.casters,dest.casters);
  assert.deepEqual(landed.last.rolls,dest.last.rolls);
  assert.deepEqual(rule.arrive(cold(dest),view(dest),event),landed);
  for(const change of [t=>t.localChoice.position=p(8),t=>t.blocked=true,
    t=>t.units.guardian.position=p(7),t=>t.localChoice.revision=1]){
    const bad=cold(dest);change(bad);assert.throws(()=>rule.arrive(bad,view(bad),event));
  }
  for(const i of [1,3,4,5]){
    const key='extra-'+i;
    s.units[key]={...s.units.guardian,position:p(i)};q.targets.push(key);
  }
  assert.throws(()=>engine.quote(s,q));q.targets.pop();
  const normal=paid(f,n=>n===20?16:2);
  assert.equal(normal.last.events.length,5);
  assert(normal.last.events.every(e=>e.part.values.length===6&&e.delta.damage===12));
}
run(rule,build,verify,edges);
