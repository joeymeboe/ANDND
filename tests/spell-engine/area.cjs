// save-api-r5. Synthetic field with World's Fireball and hand-r3 expectations.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {library}=require('./pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const W=require('../../campaign/spell-world/targets.cjs');
const handler=require('../../campaign/spell-levels/3/fireball.cjs');
const {grid,rail}=require('../spell-world/geometry.cjs');
const timing=require('../../game/spell-timing.js');
const ledger=require('../spell-world/expected-rolls.json');
const shared=ledger.damage.find(row=>row.id==='shared'),[fire]=shared.rolls;
const cold=s=>JSON.parse(JSON.stringify(s));
const p=q=>({q,r:0,z:0});
const target=handler.spec({rank:3}).target;
const seats=['hero','ally'],other=actor=>actor==='hero'?'ally':'hero';
function scene(s,actor){
  const {cells,links}=grid([rail(12),[p(31)]]);
  const entities=Object.entries(s.units).map(([id,u])=>u.kind==='object'?{...u,id,team:'neutral'}:({id,kind:'creature',
    position:u.position,team:seats.includes(id)?'ally':'enemy'}));
  const ids=entities.map(e=>e.id).filter(id=>id!=='third');
  const rays=cells.flatMap(from=>cells.map(to=>({from,to,clear:true,visible:true,
    cover:from.q===6&&to.q===5?s.cover:0})));
  return {...W.field({id:'area',feet:5,revision:s.revision,cells,entities,rays,observers:{[actor]:{cells,ids}}}),links};
}
function start(actor){
  const components={canSpeak:true,freeHands:1,armorProficient:true,focusTypes:[],
    items:[{id:'pouch',type:'components',quantity:1}]};
  const caster=derive(library,{actor,cls:'wizard',level:5,mods:{int:4},learned:['fireball'],prepared:['fireball']});
  const unit=n=>({hp:40,maxHp:40,temp:0,saves:{dex:0},position:p(n),conSave:2});
  const units={[actor]:unit(0),[other(actor)]:unit(1),outside:unit(11)};
  for(const [i,{id,hp,temp,resist=[],vulnerable=[],immune=[]}] of shared.targets.entries()){
    units[id]={hp,maxHp:hp,temp,resist,vulnerable,immune,position:p([5,8,10][i]),saves:{dex:[2,2,1][i]}};
  }
  const s={casters:{[actor]:{...caster,components}},units,clock:0,revision:1,turn:timing.start(actor),
    context:'field',effects:[],cover:2};
  const q={schema:1,actor,revision:s.revision,id:'fireball',rank:3,provider:'class',
    mode:'slot',targets:[],point:p(6),trigger:null};
  return {s,q};
}
function cast(s,q,checks){
  const before=structuredClone(s),engine=create(library,scene,[handler]);
  const quote=engine.quote(s,q);
  assert.deepEqual(engine.quote(s,q),quote);
  assert.deepEqual([quote.kind,quote.seconds,quote.material,quote.pool,quote.replace],
    ['action',0,null,'slot-3',null]);
  assert.deepEqual(s,before);
  const command={kind:'confirm',choice:q,quote,replace:null};
  const expected=[...fire.dice.map(value=>({sides:6,value})),
    ...checks.map(value=>Array.isArray(value)?{sides:value[0],value:value[1]}:{sides:20,value})];
  const journal=segment(library,scene,s,[handler]);
  let draws=0;
  const saved=journal.append(journal.begin(),command,(sides,index)=>{
    assert.equal(index,draws);
    const wanted=expected[draws++];
    assert(wanted,'excess roll');
    assert.equal(sides,wanted.sides);
    return wanted.value;
  });
  assert.equal(draws,expected.length);
  assert.deepEqual(saved.events,[{command,rolls:expected}]);
  const out=saved.state;
  assert.deepEqual(out.last.rolls,expected);
  assert.deepEqual(out.last.choice,q);
  assert.equal(out.revision,s.revision+1);
  assert.deepEqual(out.turn,{...s.turn,actions:0,otherCast:true});
  const paid=structuredClone(s.casters);
  paid[q.actor].pools['slot-3'].remaining--;
  assert.deepEqual(out.casters,paid);
  assert.deepEqual(segment(library,scene,cold(s),[handler]).restore(cold(saved)),out);
  assert.throws(()=>journal.append(saved,command,()=>assert.fail('repeat draw')),/stale/);
  const corrupt=cold(saved);
  corrupt.events[0].rolls[0].value=1;
  assert.throws(()=>journal.restore(corrupt),/segment/);
  assert.deepEqual(s,before);
  return out;
}

for(const actor of seats){
  test(actor+' · observer preview, ordered shared damage and replay',()=>{
    assert.equal(ledger.edition,'2014-world-r3');
    const {s,q}=start(actor),absent=structuredClone(s);
    delete absent.units.third;
    const preview=handler.preview(scene(s,actor),actor,target,q.point);
    assert.deepEqual(preview,handler.preview(scene(absent,actor),actor,target,q.point));
    assert.deepEqual(preview.ids,['second','first']);
    const {result}=handler.bind(scene(s,actor),actor,target,[],q.point);
    assert.deepEqual(result.ids,['second','first','third']);
    assert.deepEqual(result.cover,[2,0,0]);
    assert.deepEqual(result.cells,rail(9,0,0,2));
    const out=cast(s,q,[11,12,1]);
    assert.deepEqual(out.last.events.map(e=>e.id),result.ids);
    for(const [i,t] of shared.targets.entries()){
      const event=out.last.events[i],u=out.units[t.id];
      assert.deepEqual([event.save.dc,event.save.total,event.save.passes],
        [15,[15,14,2][i],t.savedHalf??false]);
      assert.deepEqual(event.part,{sum:fire.sum,type:fire.type,values:fire.dice});
      assert.deepEqual(event.delta.entries,[{type:'fire',raw:27,afterSave:t.afterSave??27,value:t.damage}]);
      assert.deepEqual([event.delta.damage,event.hp,u.hp,u.temp,event.focus],
        [t.damage,t.afterHP,t.afterHP,t.afterTemp,null]);
    }
    for(const id of [actor,other(actor),'outside'])assert.deepEqual(out.units[id],s.units[id]);
  });

  test(actor+' · changed point, movement, cover, forged targets and unavailable resources refuse before drawing',()=>{
    const {s,q}=start(actor),engine=create(library,scene,[handler]);
    const quote=engine.quote(s,q);
    for(const change of [x=>x.units.second.position=p(4),x=>x.cover=0,x=>delete x.units.third,
      x=>x.casters[actor].components.items=[],x=>delete x.units.first.saves.dex,
      (x,c)=>c.point=p(7),(x,c)=>c.point=p(31),(x,c)=>delete c.point,
      (x,c)=>c.targets=['third'],(x,c)=>c.rank=2,(x,c)=>c.condition='poisoned']){
      const [changed,choice]=structuredClone([s,q]);
      change(changed,choice);
      const before=structuredClone(changed);
      let draws=0;
      assert.throws(()=>engine.commit(changed,choice,quote,null,()=>{draws++;return 1}));
      assert.equal(draws,0);
      assert.deepEqual(changed,before);
    }
  });

  function concentrating(spell){
    const {s,q}=start(actor),id=other(actor);
    for(const t of shared.targets)delete s.units[t.id];
    const peer=derive(library,{actor:id,cls:'cleric',level:5,mods:{wis:3},cantrips:['guidance'],
      learned:['bless'],prepared:['bless']});
    s.casters[id]={...peer,components:structuredClone(s.casters[actor].components)};
    s.units[id].position=p(6);
    s.revision=q.revision=2;
    s.effects=[{spell,caster:id,target:id,instance:2,concentration:true,start:0,until:60}];
    return {s,q,id};
  }
  test(actor+' · automatic failure and concentration lost, retained or dropped at zero',()=>{
    // A condition can settle the outcome without supplying a numeric modifier.
    const held=start(actor);
    held.s.units.second.conditions=[{id:'held',kind:'paralyzed'}];
    delete held.s.units.second.saves;
    const [auto,...rolled]=cast(held.s,held.q,[12,1]).last.events;
    assert.deepEqual([auto.id,auto.save.automatic,auto.save.die,auto.delta.damage,auto.hp],
      ['second',true,[],13,31]);
    assert.deepEqual(rolled.map(e=>e.save.total),[14,2]);
    for(const [hp,die,ended] of [[40,10,true],[40,11,false],[12,null,true]]){
      const {s,q,id}=concentrating('guidance');
      Object.assign(s.units[id],{hp,autoFailSaves:['dex']});
      const out=cast(s,q,die===null?[]:[die]);
      const [e]=out.last.events;
      assert.deepEqual([e.id,e.save.passes,e.save.automatic,e.save.die,e.delta.damage,e.hp],
        [id,false,true,[],27,Math.max(0,hp-27)]);
      assert.equal(e.focus.ended,ended);
      assert.deepEqual(out.effects,ended?[]:s.effects);
      if(die===null)assert.deepEqual([e.focus.reason,e.focus.rolls],['incapacitated',[]]);
      else assert.deepEqual([e.focus.dc,e.focus.total],[13,die+2]);
    }
  });
  test(actor+' · score both saves before damage ends Bless, then ignite only the loose object',()=>{
    const {s,q,id}=concentrating('bless');
    s.casters[id].pools['slot-1'].remaining--;
    s.units.outside.position=p(7);
    s.effects.push({...s.effects[0],target:'outside'});
    s.units.scroll={kind:'object',position:p(4),burning:false,flammable:true,wornBy:null,carriedBy:null};
    s.units.packed={...s.units.scroll,carriedBy:id,position:p(6)};
    const out=cast(s,q,[7,[4,1],11,[4,4],8,[4,2]]);
    const [caster,peer,loose]=out.last.events;
    assert.deepEqual([caster.id,caster.save.total,caster.hp,caster.focus.total,caster.focus.ended],
      [id,8,13,12,true]);
    assert.deepEqual([peer.id,peer.save.total,peer.save.passes,peer.hp],['outside',15,true,27]);
    assert.deepEqual(out.effects,[]);
    assert.deepEqual(loose,{id:'scroll',ignited:true});
    assert.equal(out.units.scroll.burning,true);
    assert.equal(out.units.packed.burning,false);
  });
}
