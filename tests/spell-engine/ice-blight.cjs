// ice-r5. Disposable reader only. Terrain cleanup and noncreature plants
// belong to the level and world owners, outside these save checks.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {pilot,scene,library}=require('./pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {handlers}=require('../../campaign/spell-engine/handlers.cjs');
const ice=require('../../campaign/spell-levels/4/ice-storm.cjs');
const blight=require('../../campaign/spell-levels/4/blight.cjs');
const rules=[ice,blight],point={q:6,r:0};
const cold=s=>JSON.parse(JSON.stringify(s));
const frame=s=>({...scene(s),id:'test',revision:s.revision,isGround:()=>true});
const engine=create(library,frame,rules);
const dice=(sides,values)=>values.map(value=>({sides,value}));
function fixture(actor,spell,rank){
  const {state:s,other,choice}=pilot(actor),book=rules.map(r=>r.id);
  s.casters[actor]={...derive(library,{actor,level:13,cls:'wizard',mods:{int:4},learned:book,prepared:book}),
    components:{freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],
      items:[{id:'bag',owner:actor,type:'components',quantity:1}]}};
  for(const unit of Object.values(s.units))Object.assign(unit,{hp:160,maxHp:160,temp:0,saves:{dex:2,con:2}});
  s.units.guardian.position={...point};
  const q={...choice,rank,id:spell.id,...(spell===ice?{targets:[],point:{...point}}:{targets:['guardian']})};
  return {s,q,other,u:s.units.guardian};
}
function refuse(s,q,quote){
  const before=structuredClone(s);
  let n=0;
  assert.throws(()=>engine.commit(s,q,quote,null,()=>{n++;return 1}));
  assert.equal(n,0);
  assert.deepEqual(s,before);
}
function cast({s,q},tape){
  const before=structuredClone(s),quote=engine.quote(s,q);
  const plan=engine.plan(s,q);
  assert.deepEqual(plan.approval,quote);
  assert.equal(plan.parameters.dc,17);
  assert.equal(quote.material,null);
  const log=segment(library,frame,s,rules);
  let n=0;
  const saved=log.append(log.begin(),{kind:'confirm',choice:q,quote,replace:null},(sides,index)=>{
    assert.equal(index,n++);
    assert.equal(sides,tape[index].sides);
    return tape[index].value;
  });
  const out=saved.state,paid=structuredClone(s.casters);
  paid[q.actor].pools['slot-'+q.rank].remaining--;
  assert.equal(n,tape.length);
  assert.deepEqual(out.casters,paid);
  assert.equal(out.turn.actions,0);
  assert.deepEqual(out.last.rolls,tape);
  assert.deepEqual(log.restore(cold(saved)),out);
  refuse(out,q,quote);
  assert.deepEqual(s,before);
  return out;
}
for(const actor of ['hero','ally']){
  test(actor+' · Ice Storm ranks 4–7 share both packets and use one save per creature',()=>{
    for(const [rank,hail,defended] of [[4,10,2],[5,15,3],[6,20,5],[7,25,6]]){
      const f=fixture(actor,ice,rank),a=f.s.units[f.other];
      a.temp=3;a.resist=['cold'];
      f.u.resist=['bludgeoning'];f.u.vulnerable=['cold'];
      const values=Array(rank-2).fill(5),coldDice=[4,3,2,2];
      const out=cast(f,[...dice(8,values),...dice(6,coldDice),...dice(20,[14,15])]);
      const [hit,saved]=out.last.events;
      assert.deepEqual(out.last.events.map(e=>[e.id,e.save.total,e.save.passes]),
        [[f.other,16,false],['guardian',17,true]]);
      assert.deepEqual(hit.parts,[{type:'bludgeoning',values,sum:hail},{type:'cold',values:coldDice,sum:11}]);
      assert.deepEqual(saved.parts,hit.parts);
      assert.deepEqual(hit.delta.entries.map(e=>e.value),[hail,5]);
      assert.deepEqual(saved.delta.entries.map(e=>e.value),[defended,10]);
      assert.equal(out.units[f.other].hp,160-hail-5+3);
      assert.equal(out.units[f.other].temp,0);
      assert.equal(out.units.guardian.hp,160-defended-10);
      assert.deepEqual(out.units[actor],f.s.units[actor]);
    }
  });
  test(actor+' · Blight rolls ordinary damage once and maximizes against a plant before halving',()=>{
    for(const rank of [4,5,6,7])for(const passes of [false,true]){
      const count=rank+4,die=passes?15:14,values=Array(count).fill(3);
      const ordinary=cast(fixture(actor,blight,rank),[...dice(8,values),...dice(20,[die])]);
      const [event]=ordinary.last.events;
      assert.equal(event.save.passes,passes);
      assert.deepEqual(event.part,{type:'necrotic',values,sum:3*count});
      assert.equal(ordinary.units.guardian.hp,160-Math.floor(3*count/(passes?2:1)));
      const f=fixture(actor,blight,rank);
      f.u.type='plant';
      const out=cast(f,dice(20,[19,die])),[plant]=out.last.events;
      assert.equal(plant.save.kept,die);
      assert.equal(plant.save.passes,passes);
      assert.deepEqual(plant.part,{type:'necrotic',values:[],sum:8*count,maximum:true});
      assert.equal(out.units.guardian.hp,160-count*(passes?4:8));
    }
  });
  test(actor+' · plant disadvantage cancels advantage, immunity skips all dice but spends the slot',()=>{
    const f=fixture(actor,blight,7);
    f.u.type='plant';f.u.saveModifiers={con:{advantage:2}};f.u.resist=['necrotic'];
    const out=cast(f,dice(20,[15]));
    assert.equal(out.units.guardian.hp,138); // 88, saved for 44, resisted for 22.
    assert.equal(out.last.events[0].save.passes,true);
    for(const type of ['undead','construct']){
      const immune=fixture(actor,blight,4);
      immune.u.type=type;
      delete immune.u.saves;
      const result=cast(immune,[]);
      assert.deepEqual(result.last.events,[{id:'guardian',immune:true}]);
      assert.deepEqual(result.units,immune.s.units);
    }
  });
  test(actor+' · hidden, invalid, noncreature and changed targets fail before payment',()=>{
    const {s,q,u,other}=fixture(actor,blight,4),quote=engine.quote(s,q);
    assert.throws(()=>engine.quote(s,{...q,targets:[other,'guardian']}));
    for(const patch of [{kind:'object',type:'plant'},{type:'unknown'},{type:undefined},
      {saves:{}},{dead:true},{hidden:true},{position:{q:7,r:0}}]){
      const bad=structuredClone(s);
      Object.assign(bad.units.guardian,patch);
      assert.throws(()=>engine.quote(bad,q));
      refuse(bad,q,quote);
    }
    u.type='plant';
    assert.notEqual(engine.quote(s,q).binding,quote.binding);
    refuse(s,q,quote);
    const storm=fixture(actor,ice,5);
    assert.throws(()=>engine.quote(storm.s,{...storm.q,boost:'cold'}));
    const earlier=engine.quote(storm.s,storm.q);
    storm.s.units[other].position.q=1;
    refuse(storm.s,storm.q,earlier);
  });
}
test('rank, dice, save, area and target descriptors cannot replace the reviewed formulas',()=>{
  function invalid(rule,change){
    const spec=rule.spec({rank:4});
    change(spec);
    const resolve=handlers(library,[{...rule,spec:()=>spec}]);
    assert.throws(()=>resolve(library.lookup(rule.id),{rank:4,dc:17},{characterLevel:13}));
  }
  for(const change of [s=>s.damage.reverse(),s=>s.damage.pop(),s=>s.damage[0].count++,
    s=>s.damage[1].count++,s=>s.damage[0].sides=6,s=>s.damage[1].flat=1,
    s=>s.target.area.height=30,s=>s.save.half=false,s=>s.save.ability='con'])invalid(ice,change);
  for(const change of [s=>s.damage.count++,s=>s.damage.sides=6,s=>s.damage.flat=1,
    s=>s.target.max=2,s=>s.target.sight=false,s=>s.save.ability='dex',s=>s.save.half=false])invalid(blight,change);
});
