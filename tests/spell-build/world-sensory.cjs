'use strict';
// Only disposable, earned actors. Named cases allow narrow boundary checks.
const assert=require('node:assert/strict');
const {room,cell,piece,scene}=require('./world-fixture.cjs');
const W=require('../../campaign/spell-build/integration/world-sensory.cjs');
const Timing=require('../../game/spell-timing.js');
function event(n,actor='hero'){
  return {actor,caster:'hero',stamp:n.sceneStamp,place:'room',reviewed:true,
    revision:n.revision,instance:n.effects[0].instance};
}
const illusion={mode:'image',at:cell(1),cue:'Painted shade',harmless:true,
  appearanceReviewed:true,form:'object',feet:[3,4,2]};
const ref={object:'fixture',objectInstance:'first',accessible:true};
const cases={
  lights(){
    const f=room(W,'dancing-lights',0,[],{mode:'separate',points:[cell(2),cell(6)]});
    const n=f.cast([],x=>x.offer.points[1]=cell(8));
    assert.equal(W.illumination(n,'room',cell(8),'none'),'dim');
    const step={...event(n),mode:'separate',pathReviewed:true,points:[cell(4),cell(7)]};
    const moved=W.move(n,step,scene(n,'hero'));
    assert(!moved.turn.bonus&&!moved.turn.actions);
    assert.equal(W.illumination(moved,'room',cell(0),'none'),'none');
    assert.throws(()=>W.move(moved,{...step,revision:moved.revision},scene(moved,'hero')));
  },
  cues(){
    const {cast}=room(W,'druidcraft',0,[],{mode:'forecast',cue:'Rain',weatherReviewed:true,hours:24,location:'room'});
    const n=cast();
    const viewer={instance:n.revision,caster:'hero',actor:'ally',stamp:n.sceneStamp,
      reviewed:true,revision:n.revision,place:'room',permitted:{look:true}};
    assert.deepEqual(W.cue(n,viewer),{look:'Rain'});
    assert.equal(W.cue(n,{...viewer,permitted:{sound:true}}),null);
    assert.throws(()=>W.cue({...n,revision:3},{...viewer,revision:3}));
    const lights=room(W,'dancing-lights',0,[],{mode:'separate',points:[cell(2),cell(4)],
      forms:['torch','orb']}).cast();
    assert.deepEqual(W.view(lights,{...event(lights,'ally'),visibleLights:[1],permitted:{look:true}}),
      {lights:['orb']});
  },
  druidcraft(){
    const f=room(W,'druidcraft',0,[],{...ref,mode:'flame',ignite:true,fuelReviewed:true});
    f.s.units.fixture=piece(2,{instance:'first',type:'candle',normalFlame:true});
    const n=f.cast([],x=>x.units.fixture.instance='replacement');
    assert(n.units.fixture.burning&&n.units.fixture.flameSerial);
    assert(!n.effects.length);
  },
  minor(){
    const n=room(W,'minor-illusion',0,[],illusion).cast();
    assert.equal(W.view(n,event(n,'ally')),null);
    const m=W.interact(n,{...event(n,'ally'),witnessed:true,physical:true});
    const seen=k=>W.view(m,{...event(m,k),permitted:{look:true}});
    assert.deepEqual(seen('ally'),{look:illusion.cue,faint:true,transparent:true});
    assert.deepEqual(seen('watcher'),{look:illusion.cue});
    m.turn=Timing.next(m.turn,'hero');
    assert(!W.dismiss(m,event(m)).effects.length);
  },
  prestidigitation(){
    const f=room(W,'prestidigitation',0,[],{mode:'trinket-or-image',palmSized:true,
      form:'image',harmless:true,nextTurn:4,cue:'Tiny sun'});
    const n=f.cast();
    n.turnNo=4;
    assert(!W.expireTurn(n,{...event(n),kind:'end',turn:4}).effects.length);
    f.s.effects=Array.from({length:3},(_,i)=>({...n.effects[0],instance:i+2}));
    assert.throws(f.quote);
  },
  thaumaturgy(){
    const f=room(W,'thaumaturgy',0,[],{mode:'door-or-window',...ref,swingReviewed:true});
    f.s.units.fixture=piece(1,{instance:'first',closable:true,type:'door',closed:true,locked:false,fasteners:[]});
    const n=f.cast([],x=>x.units.fixture.locked=true);
    assert(!n.units.fixture.closed);
    assert.deepEqual(n.units.hero.position,cell(0));
  },
  silent(){
    const n=room(W,'silent-image',1,[],illusion).cast();
    n.turn=Timing.next(n.turn,'hero');
    const moved=W.move(n,{...event(n),...illusion,pathReviewed:true,naturalMovement:true,at:cell(7)},scene(n,'hero'));
    assert.deepEqual(moved.effects[0].at,cell(7));
    assert.equal(moved.turn.actions,0);
    moved.turn=Timing.next(moved.turn,'ally');
    moved.units.ally.investigation=5;
    const observed=W.inspect(moved,{...event(moved,'ally'),perceived:true},()=>20);
    assert.deepEqual(observed.effects[0].aware,['ally']);
  },
  alarm(){
    const f=room(W,'alarm',1,[],{mode:'mental',exclusions:['ally'],at:cell(4),
      cells:[cell(4)],footprintReviewed:true},{context:'field',mode:'ritual'});
    assert.equal(f.quote().seconds,660);
    const n=f.cast();
    assert.equal(n.effects[0].start,760);
    n.units.hero.sleeping=true;
    const [arrival]=W.due(n,'watcher',cell(5),cell(4));
    n.units.watcher.position=cell(4);
    const entry={...event(n,'watcher'),...arrival,from:cell(5),kind:'enter',contactReviewed:true};
    const {world,alert}=W.trigger(n,entry);
    assert.deepEqual(alert,{kind:'mental',recipient:'hero'});
    assert(!world.units.hero.sleeping);
    assert.throws(()=>W.trigger(world,{...entry,revision:world.revision}));
    world.units.ally.position=cell(3);
    assert.equal(W.trigger(world,{...event(world,'ally'),serial:2,kind:'touch',at:cell(4),contactReviewed:true}).alert,null);
  }
};
const selected=process.argv.slice(2);
for(const key of selected.length?selected:Object.keys(cases)){
  cases[key]();
  console.log('PASS world sensory '+key);
}
