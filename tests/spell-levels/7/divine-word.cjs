'use strict';
// One earned, recorded bonus cast. The selected creatures include one
// unheard target, a successful save and each distinct failed-save outcome.
const assert=require('node:assert/strict');
const {fixture,none}=require('../../spell-world/authority.cjs');
const {p,cold}=require('../../spell-world/travel.cjs');
const h=require('../../../campaign/spell-levels/7/divine-word.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const Conditions=require('../../../campaign/spell-engine/conditions.cjs');
const {current}=require('../../../campaign/spell-focus.cjs');
const {s,q,other,engine,journal}=fixture('hero',h.id,7,{build:()=>h});
assert.equal(s.casters.hero.cls,'cleric');
s.places.hall.plane='remote';
s.places.room.cells.push(p(1,1),p(2,1));
const creature=(hp,position)=>({...cold(s.units[other]),position,hp,maxHp:80,saves:{cha:0}});
Object.assign(s.units,{
  [other]:creature(30,p(1,0)),ear:creature(50,p(2,0)),eye:creature(40,p(3,0)),
  warded:creature(19,p(4,0)),doomed:creature(20,p(5,0)),saved:creature(20,p(6,0)),
  watcher:{...creature(75,p(1,1)),type:'fiend',nativePlane:'remote',
    nativeAnchor:{reviewed:true,place:'hall',position:p(2,0)}},
  quiet:{...creature(10,p(2,1)),canHear:false}
});
s.effects.push({spell:'guidance',instance:1,caster:other,target:other,rank:0,concentration:true,start:100,until:160},
  {spell:'death-ward',instance:1,caster:'hero',target:'warded',rank:4,concentration:false,start:100,until:28900});
q.targets=[other,'ear','eye','warded','doomed','saved','watcher','quiet'];
s.localChoice={token:q.decision,stamp:s.sceneStamp,reviewed:true,actor:q.actor,rank:7,revision:s.revision,
  spell:h.id,contactFree:true,place:'room',subjects:[...q.targets],hearing:Object.fromEntries(q.targets.map(k=>[k,k!=='quiet']))};
const before=cold(s),quote=engine.quote(s,q);
assert.doesNotMatch(JSON.stringify(quote),/remote|hall|hearing|native|fiend|plane|stunned/i);
const stale=cold(s);
delete stale.units.watcher.nativeAnchor;
assert.throws(()=>engine.quote(stale,q));
const changed=cold(s);
changed.units.doomed.hp=21;
assert.throws(()=>engine.commit(changed,q,quote,null,none));
const reader=journal(),tape=[1,2,3,4,5,20,6];
const rec=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},(d,i)=>{
  assert.equal(d,20);return tape[i];
});
const out=reader.restore(cold(rec));
assert.deepEqual(out,rec.state);
assert.deepEqual(s,before);
assert.equal(out.turn.bonus,false);
assert.equal(out.turn.actions,s.turn.actions);
assert.equal(out.casters.hero.pools['slot-7'].remaining,s.casters.hero.pools['slot-7'].remaining-1);
assert.deepEqual(out.last.rolls,tape.map(value=>({sides:20,value})));
assert.equal(out.last.events.at(-1).heard,false);
assert.equal(out.last.events[5].save.passes,true);
assert.deepEqual(out.units.saved,s.units.saved);
assert.deepEqual(out.units.quiet,s.units.quiet);
assert.deepEqual(out.units.warded,s.units.warded);
assert(!out.effects.some(e=>e.spell==='death-ward'));
assert(out.units.doomed.dead&&out.units.doomed.hp===0);
const kinds=(n,k)=>Conditions.list(n,k).map(c=>c.kind);
assert.deepEqual(kinds(out,other),['deafened','blinded','stunned']);
assert(!Conditions.traits(out,other).canAct);
assert.equal(current(out,other),null);
assert.deepEqual(kinds(out,'eye'),['deafened','blinded']);
assert(Conditions.traits(out,'eye').blinded);
assert.deepEqual(kinds(out,'ear'),['deafened']);
assert.equal(out.units.watcher.place,'hall');
assert.deepEqual(out.units.watcher.position,p(2,0));
assert(!h.permits(out,'watcher','one'));
const illicit=cold(out);
illicit.revision++;
illicit.units.watcher=cold(s.units.watcher);
assert.throws(()=>Links.reconcile(out,illicit));
const minute=Links.advance(out,60),ten=Links.advance(minute,540),hour=Links.advance(ten,3000);
assert.deepEqual(kinds(minute,'ear'),[]);
assert.equal(kinds(minute,'eye').length,2);
assert.deepEqual(kinds(ten,'eye'),[]);
assert.equal(kinds(ten,other).length,3);
assert.deepEqual(kinds(hour,other),[]);
const penultimate=Links.advance(hour,82799);
assert(!h.permits(penultimate,'watcher','one'));
const day=Links.advance(penultimate,1);
assert(h.permits(day,'watcher','one'));
assert.equal(day.units.watcher.place,'hall');
console.log('Divine Word · Cleric bonus cast and replay, 7 saves, 1 unheard, timed conditions, Death Ward, instant death and 24-hour return bar');
