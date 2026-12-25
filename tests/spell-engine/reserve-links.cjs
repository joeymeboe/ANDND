'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pilot}=require('./pilot.cjs');
const A=require('../../campaign/spell-engine/attacks.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const Links=require('../../campaign/spell-engine/links.cjs');
const Focus=require('../../campaign/spell-focus.cjs');
const Invisible=require('../../campaign/spell-levels/4/greater-invisibility.cjs');
const Bolt=require('../../campaign/spell-levels/0/fire-bolt.cjs');
const no=()=>assert.fail('unexpected draw');
const row=(spell,rank=6)=>({caster:'hero',target:'hero',instance:10,spell,rank,start:0,until:60,concentration:true});
function change(s,kind,extra){
  return Links.event(s,{revision:s.revision,reviewed:true,kind,...extra},no);
}
function mask(s,source){
  return change(s,'suppress',{source,by:'zone',until:2});
}
function dispel(s){
  return change(s,'dispel',{actor:'ally',target:'hero',rank:7,mod:0});
}
test('The Guise uses one active plane for damage, conditions and armor at the moment of impact',()=>{
  for(const lower of [true,false]){
    const {state:s}=pilot(),r={...row('tashas-otherworldly-guise'),lower};
    s.effects.push(r);s.units.hero.conditions=[{id:'cold',kind:'poisoned'},{id:'friend',kind:'charmed'}];
    s.units.hero.ac=16;
    const hit=n=>{
      const e={id:'hero'};
      A.damage(structuredClone(n),e,[{type:'fire',sum:7},{type:'necrotic',sum:9}],{},d=>{assert.equal(d,20);return 18});
      return e.delta.damage;
    };
    const ac=n=>A.apply(structuredClone(n),{actor:'guardian',id:Bolt.id},
      {...Bolt.spec({rank:0,characterLevel:1}),attack:2},{ids:['hero'],cover:[0]},()=>1)[0].attack.dc;
    assert.equal(hit(s),lower?9:7);assert.equal(ac(s),18);
    assert.deepEqual(C.list(s,'hero').map(c=>c.kind),[lower?'charmed':'poisoned']);
    assert.deepEqual(C.damageImmunities(s,'hero'),lower?['fire','poison']:['radiant','necrotic']);
    const off=mask(s,r);assert.equal(hit(off),16);assert.equal(ac(off),16);
    assert.deepEqual(Links.advance(off,2).effects,[r]);assert.deepEqual(dispel(s).effects,[]);
  }
});
test('Tenser blocks spell authorization while active. Recovery remains for the owning scheduler',()=>{
  const {state:s,engine,choice}=pilot(),r=row('tensers-transformation');
  const original=engine.quote(s,choice);
  s.effects.push(r);s.transformationCosts={hero:r.instance};
  assert.throws(()=>engine.quote(s,choice),/transformed caster/);
  const off=mask(s,r);
  assert.equal(engine.quote(off,{...choice,revision:off.revision}).replace,r.instance);
  assert.throws(()=>engine.commit(s,choice,original,null,no));
  const gone=dispel(s);assert.deepEqual(gone.effects,[]);
  assert.deepEqual(gone.transformationCosts,s.transformationCosts);
  for(const [spell,rank] of [['aura-of-vitality',3],['vampiric-touch',3],['soul-cage',6],['magic-jar',6]]){
    const source={...row(spell,rank),concentration:rank===3};
    const x=structuredClone(s);x.effects=[source];
    assert.deepEqual(Links.advance(mask(x,source),2).effects,[source]);
  }
});
test('Personal dispel preserves remote zones, including their exact focus and exhaustion ownership',()=>{
  for(const spell of ['sickening-radiance','storm-sphere']){
    const {state:s}=pilot(),r=row(spell,4);
    if(spell==='sickening-radiance')r.surface={recipients:{ally:2}};
    const shield={...row('fire-shield',4),shield:'warm',instance:8,concentration:false};
    s.effects.push(r,shield);
    assert.deepEqual(C.resistances(s,'hero'),['cold']);
    const out=dispel(s);assert.deepEqual(out.effects,[r]);assert.equal(Focus.current(out,'hero').instance,10);
    assert.deepEqual(C.resistances(out,'hero'),[]);assert.throws(()=>dispel(out));
    const invis={...row('greater-invisibility',4),caster:'ally',target:'ally',condition:'invisible',conditionId:'veil'};
    out.effects.push(invis);
    assert.equal(Invisible.invisible(out,'ally'),spell!=='sickening-radiance');
    const off=mask(out,r);assert(Invisible.invisible(off,'ally'));
    const on=Links.advance(off,2);assert.equal(Invisible.invisible(on,'ally'),spell!=='sickening-radiance');
    const end=change(on,'dismiss',{source:r,actor:'hero'});
    assert.deepEqual(end.effects,[invis]);assert(Invisible.invisible(end,'ally'));
  }
});
