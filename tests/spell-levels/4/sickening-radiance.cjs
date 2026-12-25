'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('../../spell-world/cast.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {fixture,follow,commit,turn,p,cold,none,release}=require('../3/wall-of-sand.cjs');
const {pay,scene}=require('../../spell-world/authority.cjs');
const {open}=require('../../../campaign/spell-world/cast.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const Invisible=require('../../../campaign/spell-levels/4/greater-invisibility.cjs');
const h=require('../../../campaign/spell-levels/4/sickening-radiance.cjs');
const pass=die=>{assert.equal(die,20);return 20};
function fail(die,i){
  assert.equal(die,i?10:20);
  return [1,3,4,5,6][i];
}
const begin=(s,actor,draw)=>h.start(s,follow(s,actor,{kind:'start'}),draw);
const move=(s,actor,to,draw=none,kind='walk')=>h.step(s,follow(s,actor,{kind,to,feet:5}),draw);
for(const actor of ['hero','ally']){
  const {caster,record}=earned(actor,h.id);
  assert.equal(record.cls,'wizard');
  assert.deepEqual(record.ranks,[4,5,6,7]);
  function measured(mode,rank){
    const {state:s,other,geometry,scene,choice}=setup(mode,actor),place=geometry.id;
    s.casters[actor]={...cold(caster),components:{freeHands:1,armorProficient:true,
      canSpeak:true,items:[],focusTypes:[]}};
    geometry.permitted[actor]=[h.id];
    for(const u of Object.values(s.units))Object.assign(u,{place,saves:{con:0},hp:100,maxHp:100});
    // The paired positions have a measured connection in each disposable
    // scene. Do not infer spread to any other cell from sight alone.
    const {cells}=scene(s,actor);
    const links=[actor,other].map(k=>({from:s.units[k].position,to:s.units[k===actor?other:actor].position,
      feet:5,spread:true,walk:true}));
    Object.assign(s,{turnNo:1,areas:{},walls:{},places:{[place]:{authorized:true,cells,links}}});
    const q={...choice,id:h.id,rank,targets:[],decision:'location'};
    s.localChoice={token:q.decision,actor,spell:h.id,rank,place,reviewed:true,stamp:s.sceneStamp,
      revision:s.revision,subjects:[],center:cold(s.units[other].position)};
    return {s,q,other,scene,reader:open(library,()=>geometry,[h])};
  }
  for(const mode of ['room','field','board'])test(actor+' '+mode+' · earned ranks 4–7 and exact replay',()=>{
    for(const rank of record.ranks){
      const {s,q,other,reader,scene}=measured(mode,rank);
      const before=cold(s),ticket=reader.quote(s,q),quote=ticket.approval;
      assert(!JSON.stringify(quote).includes('center'));
      const out=reader.confirm(s,q,ticket,null,none);
      const journal=segment(library,scene,s,[h]);
      const saved=journal.append(journal.begin(),{kind:'confirm',choice:q,quote,replace:null},none);
      assert.deepEqual(journal.restore(cold(saved)),out);
      assert.deepEqual(s,before);
      assert.deepEqual(out.units,s.units);
      assert.deepEqual(out.last.rolls,[]);
      assert.equal(out.turn.actions,0);assert(out.turn.bonus);
      assert.equal(out.casters[actor].pools['slot-'+rank].remaining,s.casters[actor].pools['slot-'+rank].remaining-1);
      assert.deepEqual(out.effects.map(r=>[r.caster,r.target,r.rank,r.start,r.until,r.dc]),[[actor,actor,rank,0,600,17]]);
      assert.equal(Focus.current(out,actor).instance,2);
      assert.throws(()=>reader.confirm(out,q,ticket,null,none));
      const n=turn(out,other);
      const savedRoll=begin(n,other,pass);
      assert.equal(savedRoll.events[0].rolls.length,1);
      assert.equal(savedRoll.world.units[other].hp,100);
      assert.equal(h.traits(savedRoll.world,other).added,0);
      const lost=begin(n,other,fail);
      assert.deepEqual(lost,begin(cold(n),other,fail));
      assert.equal(lost.events[0].delta.damage,18);
      assert.equal(lost.world.units[other].hp,82);
      assert.equal(h.traits(lost.world,other).added,1);
      assert.deepEqual(lost.world.casters,out.casters);
    }
  });
  test(actor+' · sealed host choice, component and point guards precede payment',()=>{
    const {s,q,other,reader}=measured('room',4);
    const ticket=reader.quote(s,q);
    for(const patch of [{reviewed:false},{revision:0},{stamp:'other'},{actor:other},{rank:5},
      {spell:'storm-sphere'},{place:'other'},{subjects:[other]},{center:p(30,0)}]){
      const bad=cold(s);Object.assign(bad.localChoice,patch);
      assert.throws(()=>reader.quote(bad,q));
    }
    for(const patch of [{decision:'forged'},{point:s.localChoice.center},{condition:'exhaustion'},
      {targets:[other]},{rank:3},{rank:8}])assert.throws(()=>reader.quote(s,{...q,...patch}));
    for(const edit of [b=>b.localChoice.center=cold(s.units[actor].position),
      b=>b.casters[actor].components.canSpeak=false,b=>b.casters[actor].components.freeHands=0,
      b=>b.casters[actor].pools['slot-4'].remaining=0,
      b=>b.places.room.links[0].spread=false]){
      const bad=cold(s);edit(bad);
      const before=cold(bad);
      assert.throws(()=>reader.confirm(bad,q,ticket,null,none));
      assert.deepEqual(bad,before);
    }
  });
}
test('Spread follows measured routes around corners and stops at sealed edges, including at range 120',()=>{
  const a={center:p(25,0)},f=fixture(h,'hero',7,a,32,2);
  assert.throws(()=>f.engine.quote(f.s,f.q));
  a.center=p(24,0);f.s.blocked=24;assert.throws(()=>f.engine.quote(f.s,f.q));delete f.s.blocked;
  for(const edge of f.s.places.room.links){
    const sum=edge.from.q+edge.to.q;
    if(sum===49&&!edge.from.r&&!edge.to.r||sum===41)edge.spread=false;
  }
  const {next}=commit(f);
  for(const q of [21,24,25,28])assert(h.contains(next,'room',p(q,0)));
  for(const q of [20,29])assert(!h.contains(next,'room',p(q,0)));
  assert(!h.contains(next,'hall',p(24,0)));
  assert(!h.contains(release(next,'hero'),'room',p(24,0)));
});
test('First entry, forced motion, start, saved contact and stale contacts use host turn receipts',()=>{
  const f=fixture(h,'hero',4,{center:p(8,0)}),{other}=f;
  const {next}=commit(f),s=turn(next,other);
  assert(!h.contains(s,'room',p(1,0)));
  assert(h.contains(s,'room',p(2,0)));
  assert.throws(()=>begin(s,other,none));
  assert.throws(()=>h.step(s,follow(s,other,{kind:'walk',to:p(2,0),instance:3}),fail));
  const first=move(s,other,p(2,0),fail);
  assert.deepEqual(first.events[0].rolls.map(x=>x.value),[1,3,4,5,6]);
  assert.equal(first.world.units[other].remaining,25);
  assert.throws(()=>begin(first.world,other,none));
  const left=move(first.world,other,p(1,0)).world;
  assert.equal(h.traits(left,other).dimFeet,5);
  const returned=move(left,other,p(2,0));
  assert.deepEqual(returned.events,[]);
  assert.deepEqual(move(returned.world,other,p(3,0)).events,[]);
  const fresh=turn(returned.world,other);
  const more=begin(fresh,other,fail).world;
  assert.equal(h.traits(more,other).added,2);
  assert.throws(()=>begin(more,other,none));
  for(const patch of [{revision:fresh.revision-1},{turn:0},{stamp:'old'},{reviewed:false},
    {actor:'watcher'},{kind:'end'},{instance:3}]){
    assert.throws(()=>h.start(fresh,follow(fresh,other,{kind:'start',...patch}),none));
  }
  const saved=move(s,other,p(2,0),pass).world;
  assert.equal(h.traits(saved,other).dimFeet,0);
  const back=move(saved,other,p(1,0)).world;
  assert.deepEqual(move(back,other,p(2,0)).events,[]);
  const forced=move(turn(back,'hero'),other,p(2,0),fail,'forced');
  assert.equal(forced.world.units[other].hp,82);
  assert.equal(forced.world.units[other].remaining,back.units[other].remaining);
});
test('Source cleanup preserves ordinary exhaustion and the underlying invisibility source',()=>{
  const f=fixture(h,'hero',5,{center:p(8,0)}),{other}=f;
  const {next}=commit(f),s=turn(next,other);
  s.units[other].exhaustion=1;
  s.units[other].resist=['radiant'];
  s.effects.push({spell:'greater-invisibility',target:other,caster:other,instance:3,rank:4,
    start:s.clock,until:s.clock+60,concentration:true,condition:'invisible',conditionId:'veil'});
  assert(Invisible.invisible(s,other));
  s.attackModifiers={hero:{[other]:Invisible.modifiers(s,'hero',other)}};
  assert.equal(s.attackModifiers.hero[other].disadvantage,1);
  const result=move(s,other,p(2,0),(d,i)=>i===5?pass(d):fail(d,i));
  const n=result.world;
  assert.equal(n.units[other].hp,91);
  assert.deepEqual(h.traits(n,other),{exhaustion:2,added:1,dimFeet:5,preventsInvisibility:true});
  assert(!Invisible.invisible(n,other));
  assert.equal(n.attackModifiers.hero[other].disadvantage,0);
  assert.equal(Focus.current(n,other).spell,'greater-invisibility');
  const source={spell:h.id,caster:'hero',target:'hero',instance:2,rank:5};
  const mask=Links.event(n,{kind:'suppress',reviewed:true,revision:n.revision,source,by:'zone',until:n.clock+6},none);
  for(const gone of [mask,release(n,'hero')]){
    assert(Invisible.invisible(gone,other));
    assert(!gone.attackModifiers.hero[other]);
    assert.deepEqual(h.traits(gone,other),{exhaustion:1,added:0,dimFeet:0,preventsInvisibility:false});
  }
  assert.equal(h.traits(Links.advance(mask,6),other).added,1);
  const last=Links.advance(n,599),end=Links.advance(last,1);
  assert.equal(h.traits(last,other).exhaustion,2);
  assert.equal(h.traits(end,other).exhaustion,1);
  assert.equal(end.units[other].exhaustion,1);
  assert.equal(end.units[other].hp,91);
  assert(!h.preventsInvisibility(end,other));
  assert.throws(()=>Links.eligible(n,{kind:'dispel',actor:other,target:'hero',reviewed:true,revision:n.revision,rank:7,mod:5}));
});
test('Damage immunity, exhaustion immunity, sixth level and own failed focus remain independent',()=>{
  const f=fixture(h,'hero',6,{center:p(1,0)}),{other}=f;
  const {next}=commit(f),s=turn(next,other);
  s.units[other].conditionImmunities=['exhaustion'];
  const immune=begin(s,other,fail).world;
  assert.equal(immune.units[other].hp,82);
  assert.deepEqual(h.traits(immune,other),{exhaustion:0,added:0,dimFeet:5,preventsInvisibility:true});
  s.units[other].conditionImmunities=[];
  s.units[other].immune=['radiant'];
  const radiant=begin(s,other,fail).world;
  assert.equal(radiant.units[other].hp,100);
  assert.equal(h.traits(radiant,other).added,1);
  s.units[other].exhaustion=5;
  const fatal=begin(s,other,(d,i)=>i<2?1:fail(d,i-1));
  assert.equal(fatal.events[0].save.die.length,2);
  assert(fatal.world.units[other].dead);
  assert(release(fatal.world,'hero').units[other].dead);
  const lost=begin(turn(radiant,'hero'),'hero',(d,i)=>i===5?1:fail(d,i));
  assert(lost.events[0].focus.ended);
  assert.deepEqual(lost.world.effects,[]);
  assert.equal(h.traits(lost.world,other).added,0);
  assert.equal(lost.world.units.hero.hp,82);
});
test('Counterspell cancels a paid cast without creating a field, pass installs the original field',()=>{
  const f=fixture(h,'hero',4,{center:p(3,0)},12,2,true);
  const {reader,rec,next}=pay(f);
  assert(next.interrupt&&!next.effects.length);
  for(const kind of ['counter','pass']){
    const command=f.engine.offers(next).find(c=>c.kind===kind);
    const saved=reader.append(cold(rec),{kind:'respond',command},pass);
    const out=reader.restore(cold(saved));
    assert.deepEqual(out.casters.hero,next.casters.hero);
    assert.equal(h.contains(out,'room',p(3,0)),kind==='pass');
  }
});
test('Direct token survives a pass only with the original location and approval',()=>{
  const {s,q}=fixture(h,'hero',4,{},12,2,true);
  s.localChoice={token:q.decision,actor:q.actor,reviewed:true,place:'room',spell:q.id,
    rank:q.rank,stamp:s.sceneStamp,revision:s.revision,subjects:[],center:p(3,0)};
  const engine=create(library,scene,[h,counter]);
  const next=engine.commit(s,q,engine.quote(s,q),null,none);
  const answer=engine.offers(next).find(c=>c.kind==='pass');
  for(const patch of [{revision:next.revision},{center:p(4,0)}]){
    const bad=cold(next);Object.assign(bad.localChoice,patch);
    assert.throws(()=>engine.respond(bad,answer,none));
  }
  const out=engine.respond(cold(next),answer,none);
  assert.deepEqual(out.effects[0].surface.center,p(3,0));
  assert.deepEqual(out.casters,next.casters);
});
