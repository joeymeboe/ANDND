'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {plan,pay}=require('../game/spell-components.js');
const {profile}=require('../game/spell-progression.js');
const caster=(overrides={},actor='hero')=>({
  ...profile({edition:'test-rules',actor,level:13,cls:'wizard',mods:{int:4}}),
  components:{armorProficient:true,canSpeak:true,freeHands:1,focusTypes:['wand'],items:[],...overrides}
});
const item=(type,extra={})=>({id:'hero-'+type,type,quantity:1,...extra});
const wand=item('wand',{held:true});
const pouch=item('components');
const ordinary={verbal:true,somatic:true,material:{id:'leather'}};
const orb={verbal:true,somatic:true,material:{id:'diamond-50',minCopper:5000}};
const raise={verbal:true,somatic:true,material:{id:'diamond',minCopper:50000,consume:true}};
const diamond=item('diamond',{copper:50000,quantity:2});
const denied=(c,spec)=>assert.throws(()=>plan(c,spec));

test('silent, somatic-only and verbal-only cases check the relevant ability and armor',()=>{
  const quiet=caster({canSpeak:false});
  assert.equal(plan(quiet,{somatic:true}).method,'none');
  denied(quiet,{verbal:true});
  denied(quiet,ordinary);
  const full=caster({freeHands:0});
  assert.equal(plan(full,{verbal:true}).method,'none');
  denied(full,{somatic:true});
  denied(caster({armorProficient:false}),{verbal:true});
  denied(caster({armorProficient:false}),{});
});

test('a held grant-compatible focus shares the S/M hand, not a somatic-only gesture',()=>{
  const full=caster({items:[wand],freeHands:0});
  assert.equal(plan(full,ordinary).method,'focus');
  assert.equal(plan(full,ordinary).itemId,wand.id);
  denied(full,{somatic:true});
  denied(caster({items:[wand],focusTypes:['emblem']}),ordinary);
  denied(caster({items:[{...wand,held:false}]}),ordinary);
  const shield=caster({items:[item('emblem',{held:true})],focusTypes:['emblem'],freeHands:0});
  assert.equal(plan(shield,ordinary).method,'focus');
  denied(shield,{somatic:true});
});

test('pouch needs a free hand, actual materials work without a focus',()=>{
  const bag=caster({items:[pouch]});
  const quote=plan(bag,ordinary);
  assert.equal(quote.method,'pouch');
  assert.deepEqual(pay(bag,quote),bag);
  denied(caster({items:[pouch],freeHands:0}),ordinary);
  denied(caster({items:[item('leather',{quantity:0})]}),ordinary);
  assert.equal(plan(caster({items:[item('leather')]}),ordinary).method,'item');
  assert.equal(plan(caster({items:[item('leather',{held:true})],freeHands:0}),ordinary).method,'item');
});

test('Chromatic Orb requires one eligible diamond, reusable at the exact price',()=>{
  const gem=item('diamond-50',{copper:5000});
  const bypass=[wand,pouch,item('pearl-100',{copper:10000})];
  for(const copper of [0,1,4999])denied(caster({items:[...bypass,{...gem,copper,quantity:2}]}),orb);
  denied(caster({items:bypass}),orb);
  denied(caster({freeHands:0,items:[wand,gem]}),orb);
  for(const copper of [5000,5001]){
    const c=caster({items:[...bypass,{...gem,copper}]});
    const before=structuredClone(c),q=plan(c,orb);
    assert.equal(q.itemId,gem.id);
    assert.equal(q.consume,false);
    assert.deepEqual(pay(c,q),before);
    assert.deepEqual(c,before);
  }
});

test('Raise Dead debits one 500 gp unit only on commit and retains unrelated items and slot pools',()=>{
  const more={...diamond,copper:70000,id:'other'};
  const c=caster({items:[more,diamond,wand,pouch]});
  const before=structuredClone(c),q=plan(c,raise);
  assert.deepEqual(plan(c,raise),q);
  assert.deepEqual(c,before);
  assert.equal(q.itemId,diamond.id);
  assert.equal(q.quantityBefore,2);
  assert.ok(q.consume&&Object.isFrozen(q.spec.material));
  const one=pay(c,q),expected=structuredClone(before);
  expected.components.items[1].quantity=1;
  assert.deepEqual(one,expected);
  assert.deepEqual(c,before);
  assert.throws(()=>pay(one,q));
  const empty=pay(one,plan(one,raise));
  assert.equal(empty.components.items[1].quantity,0);
  assert.equal(plan(empty,raise).itemId,'other');
  denied(caster({items:[{...diamond,copper:49999},pouch,wand]}),raise);
});

test('an unpriced consumed component is still spent, with no substitution',()=>{
  const m={material:{id:'token',consume:true}};
  denied(caster({items:[wand,pouch]}),m);
  const c=caster({items:[item('token',{held:true})],freeHands:0});
  const after=pay(c,plan(c,m));
  assert.deepEqual(after.components.items,[item('token',{held:false,quantity:0})]);
  assert.equal(after.components.freeHands,1);
  denied(after,m);
});

test('resume rechecks caster, edition, ownership, speech, funds, material ID and quoted payment',()=>{
  const c=caster({items:[diamond]});
  const q=JSON.parse(JSON.stringify(plan(c,raise)));
  assert.equal(pay(c,q).components.items[0].quantity,1);
  for(const bad of [{edition:'later'},{actor:'ally'}])assert.throws(()=>pay({...c,...bad},q));
  for(const change of [{canSpeak:false},{armorProficient:false},{freeHands:0},{items:[]},
    {items:[{...diamond,owner:'ally'}]},{items:[{...diamond,copper:49999}]},
    {items:[{...diamond,quantity:1}]},{items:[{...diamond,id:'different'}]}])
    assert.throws(()=>pay(caster(change),q));
  for(const change of [{itemId:'forged'},{quantityBefore:42},{consume:false},{method:'focus'}])
    assert.throws(()=>pay(c,{...q,...change}));
  const ally=caster({items:[{...diamond,id:'ally-diamond',owner:'ally'}]},'ally');
  assert.equal(pay(ally,plan(ally,raise)).components.items[0].quantity,1);
});

test('invalid fields, repeated keys, impossible hands and invalid counts fail closed',()=>{
  for(const patch of [{items:[wand,wand]},{items:[wand],freeHands:2},{freeHands:-1},
    {items:[{...diamond,quantity:-1}]},{items:[{...diamond,copper:1.1}]},
    {focusTypes:['components']},{canSpeak:'yes'}])denied(caster(patch),{});
  for(const spec of [null,{voice:true},{verbal:'yes'},{material:null},{material:{}},
    {material:{id:'x',minCopper:-1}},{material:{id:'x',consume:1}},
    {material:{id:'x',cost:1}}])denied(caster(),spec);
});

test('classic loading and CommonJS agree for the same fixture',()=>{
  const source=fs.readFileSync(require.resolve('../game/spell-components.js'),'utf8');
  const api=vm.runInNewContext(source+'\nSpellComponents');
  const c=caster({items:[diamond]});
  assert.equal(JSON.stringify(api.pay(c,api.plan(c,raise))),JSON.stringify(pay(c,plan(c,raise))));
});
