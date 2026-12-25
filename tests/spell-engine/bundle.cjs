// Synthetic reviewed requirements. No source text or catalogue conversion.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {plan,pay}=require('../../game/spell-components.js');
const need=(id,quantity,minCopper,consume)=>({id,quantity,minCopper,consume});
const spec=(...alternatives)=>({somatic:true,verbal:true,material:{alternatives}});
const row=(id,type,quantity,copper,held=false)=>({id,type,quantity,copper,held});
const caster=(actor,items,freeHands=1)=>({
  actor,edition:'synthetic-2014',pools:{example:{remaining:1}},
  components:{freeHands,canSpeak:true,armorProficient:true,focusTypes:['wand'],
    items:items.map(r=>({owner:actor,...r}))}
});
const wire=value=>JSON.parse(JSON.stringify(value));
const recipe=spec([need('gem',2,100,true),need('gem',1,200,false),
  need('powder',3,25,true),need('token',1,0,false)],[need('spare',1,1,true)]);
const stock=[row('b','gem',2,100),row('p','powder',3,25,true),row('a','gem',1,100),
  row('s','spare',1,1),row('t','token',1,0),row('c','gem',2,200)];

for(const actor of ['hero','ally']){
  test(actor+' · complete recipe, stricter reservations, split costs and atomic payment',()=>{
    const c=caster(actor,stock),before=structuredClone(c),input=structuredClone(recipe);
    const q=plan(c,input);
    assert.deepEqual(plan(caster(actor,[...stock].reverse()),input),q);
    assert.deepEqual(c,before);
    assert.deepEqual(input,recipe);
    assert.equal(q.method,'bundle');
    assert.equal(q.alternative,0);
    assert.equal(q.reservedCopper,475);
    assert.equal(q.spentCopper,275);
    assert.equal(q.consume,true);
    assert.deepEqual(q.items.map(r=>[r.itemId,r.copper,r.quantityBefore,r.reserved,r.spent]),
      [['c',200,2,1,0],['a',100,1,1,1],['b',100,2,1,1],['p',25,3,3,3],['t',0,1,1,0]]);
    for(const obj of [q,q.spec,q.spec.material,q.spec.material.alternatives,...q.spec.material.alternatives,
      ...q.spec.material.alternatives.flat(),q.items,...q.items])assert(Object.isFrozen(obj));
    const next=pay(c,wire(q)),expected=structuredClone(before);
    const [b,p,a]=expected.components.items;
    b.quantity=1;
    p.quantity=a.quantity=0;
    p.held=false;
    expected.components.freeHands=2;
    assert.deepEqual(next,expected);
    assert.deepEqual(c,before);
    assert.equal(plan(next,input).alternative,1);
    assert.throws(()=>pay(next,q),/plan changed/);
    assert.deepEqual(next,expected);
  });

  test(actor+' · held units are distinct, reusable and consumed allocations share one stack',()=>{
    const joined=spec([need('chip',1,5,false),need('chip',2,5,true),need('seal',1,0,true)]);
    const chips=row('three','chip',3,5,true),seal=row('one','seal',1,0,true);
    const c=caster(actor,[chips,seal],0);
    const q=plan(c,joined);
    assert.deepEqual(q.items.map(r=>[r.itemId,r.reserved,r.spent]),[['three',3,2],['one',1,1]]);
    assert.equal(q.reservedCopper,15);
    assert.equal(q.spentCopper,10);
    const after=pay(c,q);
    assert.deepEqual(after.components.items.map(r=>[r.id,r.quantity,r.held]),[['three',1,true],['one',0,false]]);
    assert.equal(after.components.freeHands,1);
    for(const patch of [{quantity:2},{owner:actor==='hero'?'ally':'hero'},{held:false},{copper:4}])
      assert.throws(()=>plan(caster(actor,[{...chips,...patch},seal],0),joined));
    for(const key of ['owner','copper']){
      const missing=structuredClone(c);
      delete missing.components.items[1][key];
      assert.throws(()=>plan(missing,joined));
    }
    const exhausted=pay(c,plan(c,spec([need('chip',3,5,true),need('seal',1,0,true)])));
    assert.equal(exhausted.components.freeHands,2);
    assert(exhausted.components.items.every(r=>!r.held&&!r.quantity));
  });
}

test('the next alternative starts with full stock, no partial debit and no pooling',()=>{
  const c=caster('hero',[row('one','gem',1,100),row('small','gem',3,99),
    row('held','wand',1,500,true),row('pouch','components',1,500)]);
  const before=structuredClone(c);
  const first=[need('gem',1,100,true),need('gem',1,100,false)];
  const second=[need('gem',1,100,false)];
  assert.throws(()=>plan(c,spec(first)),/inaccessible material/);
  assert.throws(()=>plan(c,spec([need('gem',2,100,true)])),/inaccessible material/);
  assert.throws(()=>plan(c,spec([need('missing',1,0,false)])),/inaccessible material/);
  const q=plan(c,spec(first,second));
  assert.equal(q.alternative,1);
  assert.deepEqual(q.items.map(r=>[r.itemId,r.reserved,r.spent]),[['one',1,0]]);
  assert.equal(q.consume,false);
  assert.strictEqual(pay(c,wire(q)),c);
  assert.deepEqual(c,before);
});

test('a zero-value payment still consumes units, and new stock requires a fresh choice',()=>{
  const c=caster('ally',[row('stamp','seal',2,0)]);
  const alternatives=spec([need('coin',1,1,true)],[need('seal',2,0,true)]);
  const q=plan(c,alternatives);
  assert.equal(q.alternative,1);
  assert.equal(q.spentCopper,0);
  assert.equal(q.consume,true);
  assert.equal(pay(c,q).components.items[0].quantity,0);
  c.components.items.push({...row('new','coin',1,1),owner:'ally'});
  assert.equal(plan(c,alternatives).alternative,0);
  assert.throws(()=>pay(c,q),/plan changed/);
  assert.deepEqual(c.components.items.map(r=>r.quantity),[2,1]);
});

test('changed payment, voice, armor, hands, stock or chosen alternative invalidates the whole quote',()=>{
  const c=caster('ally',stock),q=plan(c,recipe);
  const refused=(snapshot,quote)=>{
    const before=structuredClone(snapshot);
    assert.throws(()=>pay(snapshot,quote));
    assert.deepEqual(snapshot,before);
  };
  for(const patch of [{actor:'hero'},{edition:'new'}, {alternative:1},{spentCopper:0},{reservedCopper:0},
    {consume:false},{freeHands:0},{items:q.items.slice(1)},{items:[...q.items].reverse()}])
    refused(c,{...q,...patch});
  for(const patch of [{itemId:'other'},{spent:1},{reserved:0},{quantityBefore:10},{copper:300},{held:true}]){
    const changed=wire(q);
    Object.assign(changed.items[0],patch);
    refused(c,changed);
  }
  for(const patch of [{canSpeak:false},{armorProficient:false},{freeHands:0}])
    refused({...c,components:{...c.components,...patch}},q);
  for(const patch of [{quantity:0},{quantity:4},{copper:26},{owner:'hero'},{held:false},{id:'new'}]){
    const changed=structuredClone(c);
    Object.assign(changed.components.items[1],patch);
    refused(changed,q);
  }
});

test('all alternatives need explicit, complete, safe requirements',()=>{
  const c=caster('hero',[row('one','chip',2,Number.MAX_SAFE_INTEGER)]);
  const req=need('chip',1,0,true);
  for(const alternatives of [null,[],[[]],[req],[[req],[]],[[req],[null]],[[req],new Array(1)],
    [[{...req,quantity:0}]],[[{...req,quantity:1.5}]],[[{...req,minCopper:-1}]],
    [[{...req,consume:0}]],[[{...req,pooled:true}]],[[{...req,quantity:2}]]])
    assert.throws(()=>plan(c,{material:{alternatives}}));
  for(const key of Object.keys(req)){
    const broken={...req};
    delete broken[key];
    assert.throws(()=>plan(c,spec([req],[broken])));
  }
  assert.throws(()=>plan(c,{material:{id:'chip',alternatives:[[req]]}}));
});

test('classic and CommonJS paths agree, and single-item quotes keep the original shape',()=>{
  const code=readFileSync(require.resolve('../../game/spell-components.js'),'utf8');
  const api=vm.runInNewContext(code+'\nSpellComponents');
  const c=caster('hero',stock),q=plan(c,recipe);
  assert.deepEqual(wire(api.plan(c,recipe)),q);
  assert.deepEqual(wire(api.pay(c,wire(q))),pay(c,q));
  const material={id:'gem',minCopper:100,consume:true};
  assert.deepEqual(plan(c,{material}),{actor:'hero',edition:c.edition,
    spec:{verbal:false,somatic:false,material},method:'item',itemId:'a',quantityBefore:1,consume:true});
});
