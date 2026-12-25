// Public, synthetic 13th-level clerics. No campaign entitlement or app change.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const library=require('./spell-source-join.cjs');
const P=require('../campaign/spell-access.cjs'),T=require('../game/spell-timing.js');
const S=require('../campaign/spell-support.cjs');
const {quote,commit,progress}=require('../campaign/spell-decision.cjs').create(library,scene);
const seats=['hero','ally'];
const cold=s=>JSON.parse(JSON.stringify(s));
const die=()=>4;
function scene(s){
  const entities=seats.map(id=>({id,kind:'creature',team:'ally',position:s.units[id].position}));
  return {entities,cells:entities.map(u=>u.position),known:()=>true,knownPoint:()=>true,
    ray:()=>({visible:true,clear:true,cover:0})};
}
function start(actor='hero'){
  const learned=library.entries.filter(r=>r.level&&r.classes.includes('cleric')).map(r=>r.id);
  const prepared=['bless','shield-of-faith','cure-wounds','healing-word','lesser-restoration',
    'mass-healing-word','death-ward','greater-restoration','heal','regenerate'];
  const s={clock:0,revision:1,context:'field',units:{},casters:{},effects:[],turn:T.start(actor)};
  for(const id of seats){
    const p=P.derive(library,{actor:id,cls:'cleric',mods:{wis:4},level:13,learned,prepared,
      cantrips:['guidance','resistance']});
    p.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:['symbol'],items:[
      {id:'focus',type:'symbol',held:true,quantity:1},{id:'dust',type:'diamond-dust',quantity:1,copper:10000}]};
    s.casters[id]=p;
    s.units[id]={hp:2,maxHp:100,conditions:[],willing:true,type:'humanoid',position:{q:seats.indexOf(id),r:0}};
  }
  return s;
}
function choice(s,id,extra={}){
  const actor=s.turn.active,rank=library.lookup(id).level;
  return {schema:1,actor,id,rank,mode:rank?'slot':'cantrip',provider:'class',targets:['ally'],revision:s.revision,trigger:null,...extra};
}
function cast(s,id,extra={}){
  const q=choice(s,id,extra),before=cold(s),a=quote(s,q);
  assert.deepEqual(quote(s,q),a);
  assert.deepEqual(before,s);
  const next=commit(s,q,cold(a),a.replace,die);
  assert.deepEqual(before,s);
  assert.throws(()=>commit(next,q,a,a.replace,die));
  return cold(next);
}
test('the actual level-one creator supplies a legal choice without any new entitlement',()=>{
  const C=require('../campaign/game-runtime.cjs').Characters;
  const s=start();
  const a=C.creator2.review(C.creator2.defaults('cleric'),'hero').actor;
  s.casters.hero={...P.fromSheet(library,C,a),components:s.casters.hero.components};
  assert.throws(()=>quote(s,choice(s,'regenerate')));
  const next=cast(s,'bless');
  assert.equal(next.casters.hero.pools['slot-1'].remaining,1);
  assert.equal(a.slots[0],2);
});
for(const seat of seats)test(seat+' · cantrip through seventh, retry after lost reply, interruption and expiry',()=>{
  const begin=()=>start(seat);
  const s=cast(begin(),'guidance');
  assert.deepEqual(S.benefits(s,'ally','check'),['guidance']);
  s.turn=T.next(s.turn,seat);
  const q=choice(s,'bless',{targets:seats}),offer=quote(s,q);
  assert.equal(offer.ending,'guidance');
  const before=cold(s);
  assert.throws(()=>commit(s,q,offer,null,die));
  assert.deepEqual(before,s);
  const next=commit(s,q,offer,offer.replace,die);
  assert.deepEqual(S.benefits(next,'ally','save'),['bless']);
  assert.deepEqual(S.benefits(next,'hero','attack'),['bless']);
  assert.equal(next.effects.length,2);
  assert.deepEqual(cold(next),next);
  next.turn=T.next(next.turn,seat==='hero'?'ally':'hero');
  const both=cast(next,'shield-of-faith');
  assert.deepEqual(S.benefits(both,'ally','ac'),['shield-of-faith']);
  assert.equal(both.effects.length,3);
  S.advance(both,60);
  assert.deepEqual(both.effects.map(e=>e.spell),['shield-of-faith']);
  const impaired=begin(),condition={id:'ill',kind:'disease'};
  impaired.units.ally.conditions=[condition,{id:'blind',kind:'blinded'}];
  assert.deepEqual(cast(impaired,'lesser-restoration',{condition:'blind'}).units.ally.conditions,[condition]);
  const mass=cast(begin(),'mass-healing-word',{targets:seats});
  assert.equal(mass.units.hero.hp,10);assert.equal(mass.units.ally.hp,10);
  assert.equal(mass.last.rolls.length,1);assert.equal(mass.turn.bonus,false);
  const ward=cast(begin(),'death-ward');
  assert(S.preventDeath(ward,'ally','zero-from-damage'));assert.equal(ward.units.ally.hp,1);
  assert(!S.preventDeath(ward,'ally','instant-without-damage'));
  const tired=begin();tired.units.ally.exhaustion=3;
  const reduced=cast(tired,'greater-restoration',{condition:'exhaustion'});
  assert.equal(reduced.units.ally.exhaustion,2);
  assert.equal(reduced.casters[seat].components.items[1].quantity,0);
  assert.equal(reduced.casters[seat].pools['slot-5'].remaining,1);
  const healed=cast(impaired,'heal',{rank:7});
  assert.equal(healed.units.ally.hp,82);assert.deepEqual(healed.units.ally.conditions,[]);
  assert.equal(cast(begin(),'heal').units.ally.hp,72);
  const first=begin();first.units.ally.missingLimbs=['left'];
  const regen=cast(first,'regenerate');
  assert.equal(regen.pending.remaining,60);assert.equal(regen.casters[seat].pools['slot-7'].remaining,1);
  const halfway=cold(progress(regen,regen.revision,30,false,die));
  assert.throws(()=>progress(halfway,regen.revision,30,false,die));
  const interrupted=progress(halfway,halfway.revision,0,true,die);
  assert.equal(interrupted.casters[seat].pools['slot-7'].remaining,1);
  assert.equal(interrupted.units.ally.hp,2);
  const done=progress(halfway,halfway.revision,30,false,die);
  const uninterrupted=progress(regen,regen.revision,60,false,die);
  assert.equal(done.casters[seat].pools['slot-7'].remaining,0);
  assert.equal(done.units.ally.hp,33);
  assert.deepEqual(done.units,uninterrupted.units);
  assert.deepEqual(done.casters,uninterrupted.casters);
  S.advance(done,120);
  assert.equal(done.units.ally.hp,53);assert.deepEqual(done.units.ally.missingLimbs,[]);
  S.advance(done,3480);assert.equal(done.units.ally.hp,100);assert.equal(done.effects.length,0);
});
test('reject altered request, stale target, missing component, occupied action and invalid rolls without debits',()=>{
  const s=start(),q=choice(s,'cure-wounds',{rank:7}),a=quote(s,q);
  assert.deepEqual(a.healing,{min:11,max:60});
  for(const patch of [{schema:2},{actor:'ally'},{revision:0},{trigger:9},{cost:0},{rank:8},{id:'heal'},{targets:['hidden']},{targets:['ally','ally']}]){
    assert.throws(()=>commit(s,{...q,...patch},a,null,die));
  }
  const before=cold(s);
  assert.throws(()=>commit(s,q,a,null,()=>9));assert.deepEqual(s,before);
  const out=cold(s);out.units.ally.position.q=2;assert.throws(()=>commit(out,q,a,null,die));
  const silent=cold(s);silent.casters.hero.components.canSpeak=false;
  assert.throws(()=>commit(silent,q,a,null,die));
  const result=commit(s,q,a,null,die);
  assert.equal(result.units.ally.hp,34);assert.equal(result.last.rolls.length,7);
  assert.throws(()=>quote(result,choice(result,'guidance')));
  assert.equal(cast(s,'healing-word').units.ally.hp,10);
  assert.deepEqual(S.benefits(cast(s,'resistance'),'ally','save'),['resistance']);
});
test('a reaction grant requires an exact outstanding host offer',()=>{
  const {authorize}=require('../campaign/spell-decision.cjs');
  const s=start();
  s.casters.ally=P.derive(library,{actor:'ally',cls:'wizard',level:1,mods:{int:3},
    learned:['shield','feather-fall'],prepared:['shield','feather-fall']});
  const q=choice(s,'shield',{actor:'ally',trigger:7,targets:[]});
  assert.throws(()=>authorize(s,q,library));
  s.turn=T.trigger(s.turn,'ally',7,1);
  s.offeredReactions=['shield'];
  const before=cold(s);
  assert.equal(authorize(s,q,library).grant.pool,'slot-1');
  assert.throws(()=>authorize(s,{...q,id:'feather-fall'},library));
  assert.throws(()=>authorize(s,{...q,trigger:6},library));
  assert.deepEqual(s,before);
});
test('new spell segments survive real journal close, lost response and duplicate operation without reroll',()=>{
  const {segment}=require('../campaign/spell-replay.cjs');
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-segment-'));
  const {open}=require('../campaign/session-journal40.cjs');
  const play='b'.repeat(32);
  let db;
  try{
    db=open(dir);
    const initial=start(),engine=segment(library,scene,initial);
    let record=db.create(play,engine.begin());
    const q=choice(initial,'regenerate'),offer=quote(initial,q);
    let draws=0;
    const roll=()=>{draws++;return 4};
    for(const command of [{kind:'confirm',choice:q,quote:offer,replace:null},
      {kind:'elapsed',revision:2,seconds:30,interrupt:false},
      {kind:'elapsed',revision:3,seconds:30,interrupt:false}]){
      const next=engine.append(record.snapshot,command,roll);
      const token=String(record.revision+1).repeat(32);
      db.commit(play,record.revision,token,next);
      db.close();db=open(dir);
      const after=db.read(play);
      assert.deepEqual(engine.restore(after.snapshot),next.state);
      assert.deepEqual(db.commit(play,record.revision,token,next),after);
      assert.throws(()=>engine.append(after.snapshot,command,roll));
      record=after;
    }
    assert.equal(draws,4);
    assert.equal(record.snapshot.state.casters.hero.pools['slot-7'].remaining,0);
    for(const change of [x=>x.edition='old',x=>x.events[2].rolls[0].value++,x=>x.events[1].command.seconds++,
      x=>x.state.effects[0].caster='ally',x=>x.events.pop(),x=>x.state.casters.hero.pools['slot-7'].remaining++]){
      const bad=cold(record.snapshot);change(bad);assert.throws(()=>engine.restore(bad));
    }
    assert.deepEqual(db.read(play),record);
  }finally{db?.close();fs.rmSync(dir,{recursive:true,force:true})}
});
test('book ritual, paid cast, interrupted clock, no unearned knowledge',()=>{
  const s=start(),p=s.casters.hero;
  const input={actor:'hero',level:1,cls:'wizard',mods:{int:3},learned:['detect-magic'],rituals:['detect-magic']};
  s.casters.hero={...P.derive(library,input),components:p.components};
  const ritual=choice(s,'detect-magic',{mode:'ritual',targets:[]});
  assert.throws(()=>quote(s,ritual));
  s.casters.hero.components.items.push({id:'book',type:'book',quantity:1});
  assert.throws(()=>quote(s,{...ritual,mode:'slot'}));
  const offer=quote(s,ritual);
  assert.equal(offer.seconds,606);assert.equal(offer.pool,null);
  const pending=commit(s,ritual,offer,null,die);
  const stopped=progress(pending,pending.revision,300,true,die);
  assert.equal(stopped.effects.length,0);
  const completed=progress(cold(pending),pending.revision,606,false,die);
  assert.equal(completed.clock,606);
  assert.equal(completed.casters.hero.pools['slot-1'].remaining,2);
  const hidden={id:'unseen',actor:'hero',visible:false,permitted:true,feet:20,school:'illusion'};
  const publicFact={...hidden,visible:true,id:'sign'};
  assert.deepEqual(S.detect(completed,'hero',[hidden]),{present:true,auras:[]});
  assert.deepEqual(S.detect(completed,'hero',[publicFact,{...publicFact,feet:35},{...publicFact,permitted:false}]),
    {present:true,auras:[{id:'sign',school:'illusion'}]});
  assert.throws(()=>S.detect(completed,'ally',[hidden]));
  S.advance(completed,600);
  assert.throws(()=>S.detect(completed,'hero',[hidden]));
  s.casters.hero={...P.derive(library,{...input,prepared:['detect-magic']}),components:p.components};
  const paid=cast(s,'detect-magic',{targets:[]});
  assert.equal(paid.casters.hero.pools['slot-1'].remaining,1);
  assert.equal(paid.effects[0].target,'hero');
});
test('each damage source checks one owner, with the same dice on replay',()=>{
  const F=require('../campaign/spell-focus.cjs'),{segment}=require('../campaign/spell-replay.cjs');
  const a=cast(start(),'bless',{targets:seats});
  a.turn=T.next(a.turn,'ally');
  const b=cast(a,'shield-of-faith');
  b.units.hero.conSave=2;
  const owner=F.current(b,'hero'),ally=F.current(b,'ally');
  const hit=(revision,damage)=>({kind:'focus',actor:'hero',revision,instance:owner.instance,reason:'damage',damage});
  const e=segment(library,scene,b),tape=[6,2,10,3,9,3];
  let record=e.begin();
  for(const [damage,dc,total,ended] of [[6,10,10,false],[31,15,15,false],[30,15,14,true]]){
    const prior=record.state;
    record=e.append(record,hit(prior.revision,damage),()=>tape.shift());
    const {lastFocus:l}=e.restore(cold(record));
    assert.deepEqual([l.dc,l.total,l.ended,l.rolls.length],[dc,total,ended,2]);
    assert.deepEqual(F.current(record.state,'ally'),ally);
    assert.throws(()=>F.resolve(record.state,hit(prior.revision,damage),die));
  }
  assert.equal(tape.length,0);
  assert.equal(F.current(record.state,'hero'),null);
  assert.deepEqual(record.state.effects.map(x=>x.spell),['shield-of-faith']);
  const event={revision:b.revision,actor:'hero',instance:owner.instance,reason:'release'};
  assert.throws(()=>F.resolve(b,{...event,instance:ally.instance},die));
  assert.throws(()=>F.resolve(b,{...event,reason:'incapacitated'},die));
  assert.throws(()=>F.resolve(b,hit(b.revision,0),die));
  assert.throws(()=>F.resolve(b,hit(b.revision,2),()=>21));
  assert.deepEqual(F.current(F.resolve(b,event),'ally'),ally);
  assert.equal(F.current(F.resolve(b,event),'hero'),null);
  const unconscious=cold(b);unconscious.units.hero.hp=0;
  const dropped=F.resolve(unconscious,{...event,reason:'incapacitated'});
  assert.equal(F.current(dropped,'hero'),null);
  assert.equal(dropped.lastFocus.rolls.length,0);
  assert.deepEqual(F.current(dropped,'ally'),ally);
  const awake=cold(b);awake.units.ally.incapacitated=true;
  assert.throws(()=>quote(awake,choice(awake,'healing-word')));
});
test('using Resistance ends its source and a failed save interrupts a long cast without payment',()=>{
  const F=require('../campaign/spell-focus.cjs');
  const s=cast(start('ally'),'resistance',{targets:['hero']});
  s.turn=T.next(s.turn,'hero');
  const ongoing=cast(s,'regenerate');
  ongoing.units.hero.conSave=1;
  const live=F.current(ongoing,'hero');
  assert.equal(live.pending,true);
  const hit={actor:'hero',revision:ongoing.revision,instance:live.instance,reason:'damage',damage:6,spendResistance:true};
  const safe=F.resolve(ongoing,hit,sides=>sides===20?5:4);
  assert.equal(safe.lastFocus.total,10);
  assert.deepEqual(F.current(safe,'hero'),live);
  assert.equal(F.current(safe,'ally'),null);
  assert.throws(()=>F.resolve(safe,{...hit,revision:safe.revision},die));
  const fail=F.resolve(safe,{...hit,revision:safe.revision,spendResistance:false},die);
  assert.equal(fail.pending,null);
  assert.equal(fail.casters.hero.pools['slot-7'].remaining,1);
  assert.throws(()=>progress(fail,fail.revision,60,false,die));
});
test('prepared ritual stays independent of paid access and restarts from the beginning',()=>{
  const s=start('ally');
  const book={actor:'ally',level:1,cls:'cleric',mods:{wis:3},learned:['detect-magic'],rituals:['detect-magic']};
  assert.throws(()=>P.derive(library,book));
  s.casters.ally={...P.derive(library,{...book,prepared:['detect-magic']}),components:s.casters.ally.components};
  const ritual={mode:'ritual',targets:[]};
  const a=cast(s,'detect-magic',ritual);
  assert.equal(a.turn.actions,0);
  const b=progress(a,a.revision,300,true,die);
  assert.equal(b.pending,null);
  assert.equal(b.clock,300);
  b.turn=T.next(b.turn,'ally');
  const c=cast(b,'detect-magic',ritual);
  assert.equal(c.pending.remaining,606);
  const end=progress(c,c.revision,606,false,die);
  assert.equal(end.clock,906);
  assert.equal(end.turn.actions,1);
  assert.equal(end.casters.ally.pools['slot-1'].remaining,2);
  assert.equal(end.effects[0].start,906);
  const paid=cast(s,'detect-magic',{targets:[]});
  assert.equal(paid.turn.actions,0);
  assert.equal(paid.casters.ally.pools['slot-1'].remaining,1);
});
