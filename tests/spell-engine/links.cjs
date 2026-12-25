'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Links=require('../../campaign/spell-engine/links.cjs');
const Conditions=require('../../campaign/spell-engine/conditions.cjs');
const Focus=require('../../campaign/spell-focus.cjs');
const cold=s=>JSON.parse(JSON.stringify(s));
function graph(states){
  if(!process.argv.includes('--trace'))return;
  for(const [step,s] of Object.entries(states))
    console.log('GRAPH '+JSON.stringify({step,clock:s.clock,links:s.effects,rolls:s.lastDispel?.rolls??[]}));
}
const never=()=>assert.fail('unexpected die');
const row=(spell,rank,caster='hero',target='guest')=>({spell,caster,instance:7,rank,target,
  start:0,until:60,concentration:!['death-ward','regenerate'].includes(spell)});
const host=(s,kind,fields)=>({reviewed:true,revision:s.revision,kind,...fields});
const change=(s,kind,fields)=>Links.event(s,host(s,kind,fields),never);
function state(...effects){
  const units={hero:{hp:12},ally:{hp:11},guest:{hp:4,maxHp:17,conditions:[{kind:'poisoned',id:'existing'}]}};
  return {revision:11,clock:0,casters:{hero:{actor:'hero'},ally:{actor:'ally'}},units,effects};
}
test('A separate ordered check for every higher source, one per cast on the selected recipient',()=>{
  const held={...row('hold-monster',5,'ally'),condition:'paralyzed',conditionId:'held'};
  const bane={...row('elemental-bane',6),decision:'fire'};
  const sibling={...bane,target:'ally'};
  const s=state(row('death-ward',4),bane,sibling,held,{...held,conditionId:'second'},
    {...row('regenerate',7),suppressed:true});
  const before=cold(s),e=host(s,'dispel',{actor:'hero',target:'guest',rank:4,mod:3});
  assert.deepEqual(Links.eligible(s,e).map(x=>[x.source.spell,x.dc]),
    [['death-ward',null],['elemental-bane',16],['hold-monster',15]]);
  const draw=(sides,n)=>{assert.equal(sides,20);return [12,12][n]};
  const out=Links.event(s,e,draw);
  assert.deepEqual(out.lastDispel.results.map(x=>x.ended),[true,false,true]);
  assert.deepEqual(out.lastDispel.rolls,[{sides:20,value:12},{sides:20,value:12}]);
  assert.deepEqual(out.effects,[bane,sibling,s.effects.at(-1)]);
  assert.deepEqual(Conditions.list(out,'guest'),s.units.guest.conditions);
  assert.deepEqual(out.units,s.units);assert.deepEqual(out.casters,s.casters);
  assert.deepEqual(Links.event(cold(s),e,draw),out);assert.deepEqual(s,before);
  const final=change(out,'dispel',{actor:'ally',target:'guest',rank:6,mod:0});
  assert.deepEqual(final.effects,[sibling,s.effects.at(-1)]);
  assert.equal(Focus.current(final,'hero').instance,7);
  graph({before:s,first:out,final});
  assert.throws(()=>Links.event(out,e,never));
});
test('Two independent suppression sources, earlier host flags and simultaneous link expiry',()=>{
  const source=row('regenerate',7);
  const off=change(state(source),'suppress',{source,by:'north',until:6});
  const both=change(off,'suppress',{source,by:'south',until:12});
  assert.throws(()=>change(both,'suppress',{source,by:'north',until:30}));
  const middle=Links.advance(both,6);
  assert.equal(middle.effects[0].suppressed,true);
  assert.throws(()=>change(middle,'restore',{source,by:'north'}));
  const on=change(middle,'restore',{source,by:'south'});
  assert.deepEqual(on.effects,[source]);
  const late=Links.advance(cold(both),18);
  assert.equal(late.units.guest.hp,5);
  assert.deepEqual(late.effects,[source]);
  graph({off,both,middle,on,late});
  const staged=cold(middle);Links.elapse(staged,12);staged.revision++;
  assert.deepEqual(Links.reconcile(middle,staged),{...late,revision:staged.revision});
  for(const suppressed of [true,false]){
    const original={...source,suppressed};
    const hidden=change(state(original),'suppress',{source,by:'zone',until:null});
    assert.deepEqual(change(hidden,'restore',{source,by:'zone'}).effects,[original]);
  }
  const equal=change(state(source),'suppress',{source,by:'zone',until:60});
  const gone=Links.advance(equal,61);
  assert.deepEqual(gone.effects,[]);assert.equal(gone.units.guest.hp,4);
  assert.throws(()=>change(gone,'restore',{source,by:'zone'}));
});
test('Dismissal follows the caster through suppression and leaves unrelated links and conditions intact',()=>{
  const source=row('intellect-fortress',4),other=row('bless',1,'ally');
  const s=state(source,{...source,target:'hero'},other,{...other,target:'ally'});
  const off=change(s,'suppress',{source,by:'west',until:null});
  assert.equal(Focus.current(off,'hero').instance,7);
  assert(!off.effects[1].suppressed);
  assert.throws(()=>change(off,'dismiss',{source,actor:'ally'}));
  const done=change(off,'dismiss',{source,actor:'hero'});
  assert.deepEqual(done.effects,s.effects.slice(2));assert.deepEqual(done.units,s.units);
  assert.equal(Focus.current(done,'hero'),null);assert.equal(Focus.current(done,'ally').instance,7);
  assert.throws(()=>change(done,'dismiss',{source,actor:'hero'}));
});
test('Returning paralysis ends new focus even if a jump also crosses the end of the hold',()=>{
  const hold={...row('hold-person',2,'ally','hero'),condition:'paralyzed',conditionId:'held',until:6};
  const off=change(state(hold),'suppress',{source:hold,by:'zone',until:3});
  off.effects.push(row('bless',1));
  assert.equal(Focus.current(off,'hero').spell,'bless');
  assert.equal(Focus.current(change(off,'restore',{source:hold,by:'zone'}),'hero'),null);
  assert.deepEqual(Links.advance(off,7).effects,[]);
  const immune=cold(off);immune.units.hero.conditionImmunities=['paralyzed'];
  assert.equal(Focus.current(Links.advance(immune,7),'hero').spell,'bless');
  const tied=cold(off);tied.effects[0].until=3;
  assert.equal(Focus.current(Links.advance(tied,7),'hero').spell,'bless');
});
test('Unsupported overlays or inconsistent sources fail before any ordered roll',()=>{
  const source=row('intellect-fortress',4);
  for(const invalid of [row('polymorph',4,'ally'),{...source,rank:undefined},{...source,rank:5}]){
    const s=state(source,invalid),before=structuredClone(s);
    assert.throws(()=>change(s,'dispel',{actor:'hero',target:'guest',rank:3,mod:4}),/Unavailable spell link/);
    assert.throws(()=>change(s,'suppress',{source:invalid,by:'west',until:3}));
    assert.deepEqual(s,before);
  }
  const s=state(source);
  assert.throws(()=>change(s,'suppress',{source,by:'west',until:null,reviewed:false}));
  assert.throws(()=>change(s,'restore',{source,by:'west'}));
});
test('A single Pattern charm governs both movement and actions through suppression and removal',()=>{
  const source={...row('hypnotic-pattern',3,'ally','hero'),condition:'charmed',conditionId:'pattern'};
  const s=state(source,{...source,target:'guest',conditionId:'sibling'});
  const options=(s,id='hero')=>{
    const t=Conditions.traits(s,id);return [t.canAct,t.canMove];
  };
  assert.deepEqual(options(s),[false,false]);
  assert.deepEqual(options(state({...source,spell:'incite-greed'})),[true,true]);
  const off=change(s,'suppress',{source,by:'north',until:6});
  off.units.hero.conditions=[{kind:'charmed',id:'pattern'}];
  assert.deepEqual(options(off),[true,true]);assert.deepEqual(options(off,'guest'),[false,false]);
  off.effects.push(row('bless',1));
  const back=Links.advance(cold(off),6);
  assert.deepEqual(options(back),[false,false]);assert.equal(Focus.current(back,'hero'),null);
  const immune=cold(off);immune.units.hero.conditionImmunities=['charmed'];
  const safe=Links.advance(immune,6);
  assert.deepEqual(options(safe),[true,true]);assert.equal(Focus.current(safe,'hero').spell,'bless');
  const removed=cold(s);Conditions.remove(removed,'hero','pattern');
  assert.deepEqual(options(removed),[true,true]);assert.deepEqual(options(removed,'guest'),[false,false]);
  const done=change(s,'dismiss',{source,actor:'ally'});
  assert.deepEqual(options(done),[true,true]);assert.deepEqual(options(done,'guest'),[true,true]);
});
test('Six third-level influence links use creature dispel, with fresh concentration lost on waking suppression',()=>{
  for(const spell of ['catnap','hypnotic-pattern','fear','enemies-abound','incite-greed','fast-friends']){
    const src=row(spell,3,'ally','hero');
    if(spell==='catnap')Object.assign(src,{condition:'unconscious',conditionId:'nap',concentration:false});
    const s=state(src);
    assert.deepEqual(change(s,'dispel',{actor:'ally',rank:3,target:'hero',mod:0}).effects,[]);
    const off=change(s,'suppress',{source:src,by:'north',until:3});
    off.effects.push(row('bless',1));
    assert.equal(!!Focus.current(Links.advance(off,3),'hero'),spell!=='catnap');
  }
});
test('Personal wards can end without dispelling a distant surface held by their owner',()=>{
  for(const spell of ['wall-of-ice','wall-of-thorns','arcane-gate','blade-barrier','move-earth']){
    const surface={...row(spell,6,'hero','hero'),surface:{place:'other-room'}};
    const water={...row('water-walk',3,'ally','hero'),concentration:false};
    const ward={...row('nondetection',3,'ally','hero'),concentration:false,wardKind:'creature'};
    const s=state(surface,water,ward);
    const dispel={actor:'ally',target:'hero',rank:7,mod:0};
    const out=change(s,'dispel',dispel);
    assert.deepEqual(out.effects,[surface]);assert.equal(Focus.current(out,'hero').spell,spell);
    assert.throws(()=>change(out,'dispel',dispel));
    const off=change(out,'suppress',{source:surface,by:'north',until:6});
    assert.equal(off.effects[0].suppressed,true);
    assert.deepEqual(Links.advance(off,6).effects,[surface]);
    const end=change(off,'dismiss',{source:surface,actor:'hero'});
    assert.deepEqual(end.effects,[]);assert.throws(()=>change(end,'dismiss',{source:surface,actor:'hero'}));
    assert.throws(()=>change(state({...ward,wardKind:'object'}),'dispel',dispel));
    assert.throws(()=>change(state({...ward,wardKind:'place'}),'dispel',dispel));
  }
});
