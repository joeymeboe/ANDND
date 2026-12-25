'use strict';
const {assert,point:p,cold,view,setup,run,paid}=require('../../dm-spell-instant.cjs');
const rule=require('../../../campaign/spell-levels/4/shadow-of-moil.cjs');
const {advance}=require('../../../campaign/spell-support.cjs');
const {resolve}=require('../../../campaign/spell-focus.cjs');
const {damage}=require('../../../campaign/spell-engine/rolls.cjs');
function build({s,q,actor}){
  q.targets=[];
  s.units.guardian.position=p(2);
  s.casters[actor].components.items.push({owner:actor,id:'eye',type:rule.material.id,copper:15000,quantity:1});
}
function verify({s,actor},out){
  assert.deepEqual(out.last.rolls,[]);assert.equal(out.turn.actions,0);
  assert.deepEqual(out.casters[actor].components,s.casters[actor].components);
  assert.equal(rule.active(out,actor).until,60);
  const target={...out.units[actor],resist:rule.resist(out,actor)};
  assert.equal(damage(target,[{type:'radiant',sum:11}]).damage,5);
  assert.equal(rule.light(out,actor,'room',p(2),'bright'),'dim');
  assert.equal(rule.light(out,actor,'room',p(2),'dim'),'dark');
  assert.equal(rule.light(out,actor,'room',p(3),'bright'),'bright');
}
function edges(){
  const f=setup(rule),{q,s,engine,actor,other}=f;build(f);
  for(const change of [t=>t.casters.hero.components.items[1].copper--,
    t=>t.casters.hero.components.items.pop(),t=>t.casters.hero.components.canSpeak=false]){
    const bad=cold(s);change(bad);assert.throws(()=>engine.quote(bad,q));
  }
  assert.throws(()=>engine.quote(s,{...q,decision:'hidden'}));
  const out=paid(f),scene=view(out);
  assert(!rule.view(out,scene,other,()=>false).ray(p(7),p(0),actor).visible);
  assert(rule.view(out,scene,other,()=>true).ray(p(7),p(0),actor).visible);
  assert(!rule.obscured(out,actor,actor,false));
  assert(rule.obscured(out,other,actor,false));
  assert.deepEqual(rule.modifiers(out,actor,other,()=>false),{advantage:1,disadvantage:0});
  assert.deepEqual(rule.modifiers(out,other,actor,()=>false),{advantage:0,disadvantage:1});
  assert.deepEqual(rule.modifiers(out,other,actor,()=>true),{advantage:0,disadvantage:0});
  const event={reviewed:true,kind:'attack',revision:2,attacker:'guardian',target:actor,
    passes:true,serial:7,instance:2};
  const no=()=>assert.fail('unexpected roll');
  assert.equal(rule.retaliate(out,{...event,passes:false},no),null);
  assert.equal(rule.retaliate(out,{...event,attacker:other},no),null);
  const lit=cold(out);
  lit.effects.push({spell:'aura-of-life',caster:other,target:other,rank:4,instance:1,
    concentration:true,start:0,until:600});
  lit.units[other].position=p(1);
  const lightScene={...view(lit),revision:lit.revision};
  assert.equal(rule.retaliate(lit,{...event,attacker:other},n=>n===20?20:5,lightScene).delta.damage,5);
  assert.throws(()=>rule.retaliate(lit,{...event,attacker:other},()=>2,lightScene));
  const restored=cold(out);
  const result=rule.retaliate(out,event,()=>5);
  assert.deepEqual(result,rule.retaliate(restored,event,()=>5));
  assert.equal(result.delta.damage,10);assert.equal(result.rolls.length,2);
  assert.equal(out.units.guardian.hp,110);
  assert.throws(()=>rule.retaliate(out,event,no));
  assert.equal(rule.retaliate(out,{...event,serial:8},()=>3).delta.damage,6);
  const released=resolve(out,{revision:2,actor,instance:2,reason:'release'});
  assert(!rule.active(released,actor));
  out.effects[0].suppressed=true;
  assert.equal(rule.retaliate(out,{...event,serial:9},no),null);
  assert.equal(rule.light(out,actor,'room',p(0),'dim'),'dim');
  out.effects[0].suppressed=false;
  advance(out,60);assert(!rule.active(out,actor));
}
run(rule,build,verify,edges);
