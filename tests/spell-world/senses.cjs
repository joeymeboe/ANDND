'use strict';
const assert=require('node:assert/strict');
const {setup,cold}=require('./knowledge.cjs');
const {p}=require('./geometry.cjs');
const {one}=require('../spell-levels.cjs');
const {change,observe,receive,cloud}=require('../../campaign/spell-rulings/senses.cjs');
const {advance}=require('../../campaign/spell-support.cjs');
const C=require('../../game/spell-components.js');
function run(rule){
  const seeing=rule.id==='true-seeing',rows=[];
  for(const actor of ['hero','ally'])for(const rank of one(rule.id).scope.castRanks){
    const {s,other,event}=setup(actor),u=s.units[other],e=event(rule.id,rank,[other]);
    const proof={actor,subject:other,revision:s.revision,touch:true};
    assert.throws(()=>rule.apply(s,e,proof));u.position=p(1,0);
    u.willing=false;if(seeing)assert.throws(()=>rule.apply(s,e,proof));else assert(rule.apply(s,e,proof));
    u.willing=true;
    const {material}=rule.spec({rank}),components={verbal:true,somatic:seeing,material};
    if(seeing){
      const caster=s.casters[actor];assert.throws(()=>C.plan(caster,components));
      caster.components.items.push({id:'oil',type:'eye-ointment',copper:2500,owner:actor,quantity:1});
      const paid=C.pay(caster,C.plan(caster,components));
      assert(!paid.components.items.some(i=>i.id==='oil'&&i.quantity));
    }
    const n=rule.apply(s,e,proof);
    const common={audience:other,stamp:'room',revision:2,permitted:true,words:'A chime.'};
    const fact=seeing?{...common,kind:'magically-hidden-door',seeable:true,clear:true,feet:120}:
      {...common,kind:'spoken',language:'elvish',speaker:'guardian',audible:true,silence:false,medium:'speech'};
    assert.equal(receive(n,other,fact),common.words);assert.equal(receive(n,actor,fact),null);
    for(const patch of seeing?[{feet:121},{clear:false},{seeable:false},{kind:'mundane'},{permitted:false}]:
      [{audible:false},{silence:true},{medium:'writing'},{medium:'telepathy'}])
      assert.equal(receive(n,other,{...fact,...patch}),null);
    if(!seeing){
      const speaker={...fact,speaker:other,audience:'guardian',language:'common'};
      assert.equal(receive(n,'guardian',speaker),common.words);
      n.units.guardian.languages=[];
      assert.equal(receive(n,'guardian',speaker),null);
    }
    const resumed=cold(n);advance(resumed,3600);assert.equal(receive(resumed,other,fact),null);
    rows.push({actor,rank,seconds:3600,observer:other,expired:true});
  }
  console.log(JSON.stringify(rows));
}
function sensors(){
  for(const actor of ['hero','ally']){
    const {s,other}=setup(actor),instance='link';
    const effect={caster:actor,instance,until:3700,concentration:true};
    const room={actor,stamp:'room',revision:1,origin:'guardian',observations:[]};
    const proof={actor,revision:1,spent:'action'};
    const e={...room,instance,option:'sense'};
    s.units.guardian.type='beast';
    s.effects=[{...effect,spell:'beast-sense',target:'guardian'}];
    assert.deepEqual(observe(s,actor,instance,room),{personal:true,additional:[]});
    const n=change(s,e,proof);
    const words='Steps.',sense={origin:'guardian',kind:'sound',permitted:true,sensed:true,live:true,words};
    const lifted={...room,revision:2,observations:[sense,{...sense,kind:'memory',words:'private'}]};
    assert.deepEqual(observe(cold(n),actor,instance,lifted),{personal:false,additional:[words]});
    assert.throws(()=>observe(n,other,instance,lifted));
    const back=change(n,{...e,revision:2,option:'return'},{...proof,revision:2});
    assert(observe(back,actor,instance,{...lifted,revision:3}).personal);
    const eye={...effect,spell:'arcane-eye',position:p(6,0),plane:'a'};
    s.effects=[eye];
    const edges=Array.from({length:7},(_,i)=>({from:p(6+i,0),to:p(7+i,0),solid:true,gapInches:1,feet:5,plane:'a',approved:true}));
    const go=path=>change(s,{...e,option:'move'},{...proof,plane:'a',edges:path});
    assert.throws(()=>go(edges));assert.throws(()=>go([{...edges[0],gapInches:0.9}]));
    const moved=go(edges.slice(0,6));assert.deepEqual(moved.units,s.units);
    const item={...sense,kind:'sight',origin:instance,clear:true,darkvision:true,feet:30};
    const v=observe(moved,actor,instance,{...room,origin:instance,revision:2,position:p(12,0),plane:'a',
      observations:[item,{...item,feet:31},{...item,kind:'sound'}]});
    assert.deepEqual(v,{personal:true,additional:[words]});
    s.effects=[{...effect,spell:'skywrite',visibleSkyAtCast:true,stationary:true,message:'sky'}];
    const watch={actor:other,strongWind:false,canSee:true,permitted:true,stamp:'room',revision:1};
    const sky=words=>cloud(s,actor,instance,{sky:{language:'common',words}},watch);
    assert.equal(sky('Look up.'),null);s.units[other].reads=['common'];
    assert.equal(sky('Look up.'),'Look up.');
    assert.throws(()=>sky(Array(11).fill('sky').join(' ')));
    watch.strongWind=true;assert.equal(sky('Look up.'),null);
  }
  console.log('PASS distinct sources for Beast Sense and Arcane Eye, bounded visible Skywrite.');
}
if(require.main===module)sensors();
module.exports={run};
