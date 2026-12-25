// One paid room sequence through the real host handlers. The intervening
// area roll is host supplied and shared, independent of either caster.
'use strict';
const assert=require('node:assert/strict');
const {handlers,scene,fixture}=require('../dm-spell-local.cjs');
const {library,pilot}=require('./pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const Time=require('../../game/spell-timing.js');
const F=require('../../campaign/spell-focus.cjs');
const L=require('../../campaign/spell-engine/links.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const A=require('../../campaign/spell-engine/attacks.cjs');
const Save=require('../../campaign/spell-engine/saves.cjs');
const Controlled=require('../../campaign/spell-engine/controlled.cjs');
const {blocked}=require('../../campaign/spell-world/space.cjs');
const {p}=require('../spell-world/geometry.cjs');
const cold=s=>JSON.parse(JSON.stringify(s));
const never=()=>assert.fail('unexpected roll');
const engine=create(library,scene,handlers);
const rows=[];
function cast(s,q){
  const quote=engine.quote(s,q);
  const after=engine.commit(s,q,quote,null,never);
  assert.equal(after.turn.actions,0);
  assert.equal(after.casters[q.actor].pools[quote.pool].remaining,s.casters[q.actor].pools[quote.pool].remaining-1);
  assert.throws(()=>engine.commit(after,q,quote,null,never));
  return after;
}
function setup(id,actor,rank){
  return fixture(handlers.find(h=>h.id===id),actor,rank,'room','willing');
}
function snapshot(s,actor,other){
  return {seconds:s.clock,hp:[s.units[actor].hp,s.units[other].hp],
    squares:[s.units[actor].position,s.units[other].position],canMove:C.traits(s,other).canMove,
    focus:[actor,other].map(id=>F.current(s,id)?.spell??null),
    wall:blocked(s,'room',p(2,0),p(3,0)),form:!!s.transforms?.[actor],
    links:s.effects.map(e=>[e.spell,e.caster,e.target,e.until]),controls:Object.keys(s.controlled?.actors??{})};
}
function run(actor,reload){
  const {state:s,other,q}=setup('wall-of-force',actor,5);
  const form=setup('polymorph',other,4);
  s.casters[other]=form.state.casters[other];
  s.units[other].saves.dex=0;
  form.state.offer.authority.beasts.sample.saves.dex=0;
  // The existing trap has twelve seconds left. A restraint without
  // its current surface is orphaned and must not affect either roll.
  const trap={spell:'snare',caster:'host',rank:1,instance:1,concentration:false,start:0,until:12};
  s.effects.push({...trap,target:'host',dc:15,surface:{place:'room',center:p(0,0),
    cells:[p(0,0),p(1,0)],created:0,end:{},seen:['host'],caught:other}},
    {...trap,target:other,condition:'restrained',conditionId:'snare-1-'+other,inverted:true,heightFeet:3});
  const step=next=>reload?cold(next):next;
  const a=step(cast(s,q));
  a.turn=Time.next(a.turn,other);a.offer=form.state.offer;a.revision++;
  const b=step(cast(a,{...form.q,revision:a.revision}));
  const before=snapshot(b,actor,other);
  assert.deepEqual(before.hp,[14,30]);
  assert.deepEqual(before.focus,['wall-of-force','polymorph']);
  assert(before.wall&&before.form&&!before.canMove);
  const paid=cold(b.casters),exposure=step(structuredClone(b)),rolls=[];
  const tape=[[6,2],[6,3],[20,1],[20,2],[20,19],[20,17],[20,18]];
  const events=Save.apply(exposure,{actor:'host',id:'area'},
    {save:{ability:'dex',half:true},dc:15,damage:{type:'cold',count:2,sides:6}},
    {ids:[actor,other],cover:[0,0]},d=>{
      const [sides,value]=tape[rolls.length];assert.equal(d,sides);rolls.push([d,value]);return value;
    });
  assert.deepEqual(rolls,tape);assert.deepEqual(events.map(e=>e.delta.damage),[5,5]);
  assert.deepEqual(events[1].save.die,[2,19]);assert.equal(events[1].save.kept,2);
  exposure.revision++;
  const hit=step(L.reconcile(b,exposure));
  const taken=snapshot(hit,actor,other);
  assert.deepEqual(taken.hp,[9,25]);assert.deepEqual(taken.focus,before.focus);
  const release=(state,owner)=>step(F.resolve(state,{actor:owner,revision:state.revision,
    instance:F.current(state,owner).instance,reason:'release'},never));
  const results=[];
  for(const order of [[actor,other],[other,actor]]){
    const one=release(hit,order[0]),middle=snapshot(one,actor,other);
    assert.equal(middle.wall,order[0]!==actor);assert.equal(middle.form,order[0]===actor);
    const both=release(one,order[1]);
    // The shared, reviewed dismissal and focus release must reach the
    // same playable state even when the wall's caster has changed form.
    const dismiss=(s,actor,source=s.effects.find(e=>e.caster===actor&&e.concentration))=>
      step(L.event(s,{kind:'dismiss',reviewed:true,revision:s.revision,actor,source},never));
    const first=dismiss(hit,order[0]);
    assert.deepEqual(snapshot(first,actor,other),middle);
    assert.throws(()=>dismiss(first,order[0],hit.effects.find(e=>e.caster===order[0])));
    const second=dismiss(first,order[1]);
    assert.deepEqual(snapshot(second,actor,other),snapshot(both,actor,other));
    assert.deepEqual(second.casters,paid);assert.deepEqual(second.units,both.units);
    assert.deepEqual(second.walls,{});assert(!second.transforms&&!second.controlled);
    const done=L.advance(both,12);
    assert.deepEqual(done.casters,paid);
    assert.deepEqual(done.units[actor],s.units[actor]);
    assert.deepEqual(done.walls,{});
    assert(!done.transforms&&!done.animations&&!done.controlled);
    const end=snapshot(done,actor,other);
    assert.deepEqual(end.focus,[null,null]);assert.deepEqual(end.hp,[30,25]);
    assert(end.canMove&&!end.wall&&!end.form&&!end.links.length);
    assert.deepEqual(end.squares,before.squares);results.push({order,middle,end});
  }
  assert.deepEqual(results[0].end,results[1].end);
  const wall=hit.effects.find(e=>e.spell==='wall-of-force');
  const dispel=s=>L.event(s,{kind:'dispel',reviewed:true,revision:s.revision,actor:other,
    target:actor,rank:4,mod:0},never);
  const reverted=dispel(hit);
  assert(!reverted.transforms);assert.deepEqual(reverted.walls,hit.walls);
  assert.deepEqual(reverted.lastDispel.results.map(r=>r.source.spell),['polymorph']);
  assert.throws(()=>dispel(reverted)); // no dispellable spell on this recipient
  assert.throws(()=>dispel({...hit,walls:{}}));
  assert.throws(()=>L.event(hit,{kind:'suppress',reviewed:true,revision:hit.revision,
    source:wall,by:'mask',until:6},never));
  const jumped=L.advance(hit,3600);
  const at600=step(L.advance(hit,600));
  assert(!Object.keys(at600.walls).length&&at600.transforms[actor]);
  const split=L.advance(at600,3000);
  assert.deepEqual({...split,revision:jumped.revision},jumped);
  assert.deepEqual(snapshot(jumped,actor,other),{...results[0].end,seconds:3600});
  return {actor,before,taken,rolls,results};
}
for(const actor of ['hero','ally']){
  const mixed=run(actor,false);
  assert.deepEqual(run(actor,true),mixed);rows.push(mixed);

  const {state,q}=setup('animate-objects',actor,5);
  const paid=cast(state,q);
  assert.deepEqual(Object.keys(paid.controlled.actors),q.targets);
  const round=Controlled.event(paid,{kind:'round',reviewed:true,revision:paid.revision,round:1,order:q.targets});
  const target=q.targets[0],source=round.controlled.actors[target];
  const queued=Controlled.event(round,{kind:'offer',reviewed:true,revision:round.revision,target,...source});
  assert(queued.controlled.prompt);
  const expired=L.advance(cold(queued),60);
  assert(!expired.controlled&&!expired.animations&&!expired.effects.length);
  assert.deepEqual(expired.units,state.units);assert.deepEqual(expired.casters,paid.casters);

  const ritual=pilot(actor),s=ritual.state,other=ritual.other;
  s.context='field';s.turn=Time.start(other);
  const hold={spell:'hold-person',caster:actor,target:other,instance:1,rank:2,condition:'paralyzed',
    concentration:true,conditionId:'held',start:0,until:60};
  s.effects.push(hold);
  const masked=L.event(s,{reviewed:true,revision:s.revision,kind:'suppress',source:hold,by:'zone',until:6},never);
  const req={...ritual.choice,actor:other,revision:masked.revision,id:'detect-magic',targets:[],rank:1,mode:'ritual'};
  const start=ritual.engine.commit(masked,req,ritual.engine.quote(masked,req),null,never);
  const stopped=ritual.engine.progress(cold(start),start.revision,6,false,never);
  assert.equal(stopped.pending,null);assert(C.traits(stopped,other).paralyzed);
  assert.deepEqual(stopped.casters,s.casters);
  assert.throws(()=>ritual.engine.progress(stopped,stopped.revision,600,false,never));

  const charmed=pilot(actor),guest=charmed.other;
  const charm={spell:'charm-monster',target:guest,caster:actor,rank:4,instance:2,
    condition:'charmed',conditionId:'linked',start:0,until:3600};
  charmed.state.effects.push(charm);
  const check=x=>A.validate(x,{actor:guest,id:'fire-bolt'},{ids:[actor],cover:[0]});
  assert.throws(()=>check(charmed.state));
  const pause=L.event(charmed.state,{reviewed:true,revision:1,kind:'suppress',source:charm,by:'zone',until:6},never);
  check(pause);assert.throws(()=>check(L.advance(pause,6)));
}
console.log(JSON.stringify(rows,null,2));
