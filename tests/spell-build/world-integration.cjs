'use strict';
// Only the assigned family. New contracts and interactions, not a second
// pass over the separate sensory, object and terrain behavior fixtures.
const assert=require('node:assert/strict');
const {room,scene,lookup,library,cell,piece}=require('./world-fixture.cjs');
const W=require('../../campaign/spell-build/integration/world.cjs');
const {bind}=require('../../campaign/spell-build/bind.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const timing=require('../../game/spell-timing.js');
const copy=x=>JSON.parse(JSON.stringify(x));
const none=()=>assert.fail('unplanned die');
const cases={
  interval(){
    const {admit}=require('../../campaign/spell-build/admission.cjs');
    const {s,q}=room(W,'mending',0,['pot'],{},{context:'field'});
    s.units.pot=piece(1,{instance:'pot-1',repairable:true,damageSites:[
      {id:'seam',kind:'break',partsPresent:true,inches:[3,1,2]}]});
    const cells=s.places.room.cells;
    const g={mode:'field',actor:'hero',id:'room',feet:5,stamp:'room',cells,links:s.places.room.links,
      permitted:{hero:['mending']},observers:{hero:{ids:['hero','pot'],cells}},
      rays:cells.map(to=>({from:cell(0),to,clear:true,visible:true,cover:0}))};
    const host=admit(library,()=>g,[{id:'mending',offers:()=>[{target:'Pot',targets:['pot'],
      measurement:{needs:['touch','objects','field'],spec:{kind:'object',range:5,sight:false}},
      proof:{complete:true,touch:true,accessible:true,object:'pot-1',site:'seam'}}]}]);
    const engine=create(library,(state,k)=>W.scene(state,k,g),host.handlers);
    const intent={...q,decision:host.plans(s)[0].decision},ticket=engine.quote(s,intent);
    const n=engine.commit(s,intent,ticket,ticket.replace,none);
    const half=engine.progress(n,n.revision,30,false,none);
    assert.equal(half.pending.remaining,30);
    assert.deepEqual(host.plans(half),[]);
    const done=engine.progress(copy(half),half.revision,30,false,none);
    assert(!done.pending&&!done.units.pot.damageSites.length);
    assert.equal(done.clock,s.clock+60);
  },
  last(){
    const {admit}=require('../../campaign/spell-build/admission.cjs');
    const {s,q}=room(W,'jump',1,['ally'],{touch:true});
    const profile=s.casters.hero;
    const grant=profile.grants.find(row=>row.id===q.id&&row.rank===q.rank&&row.mode===q.mode);
    profile.pools[grant.pool].remaining=1;
    const cells=s.places.room.cells;
    const g={mode:'room',id:'room',feet:5,stamp:'room',cells,links:s.places.room.links,
      permitted:{hero:['jump']},observers:{hero:{ids:['hero','ally'],cells}},
      rays:cells.map(to=>({from:cell(0),to,clear:true,visible:true,cover:0}))};
    const host=admit(library,()=>g,[{id:'jump',offers:(state,actor,rank)=>rank===1?[{
      target:'Ally',targets:['ally'],measurement:{needs:['touch'],spec:{kind:'creature',range:5,sight:false}},
      proof:{complete:true,touch:true}}]:[]}]);
    const engine=create(library,(state,k)=>W.scene(state,k,g),host.handlers);
    const intent={...q,decision:host.plans(s)[0].decision},ticket=engine.quote(s,intent);
    const paid=engine.commit(s,intent,ticket,ticket.replace,none);
    assert.equal(paid.casters.hero.pools[grant.pool].remaining,0);
    assert.equal(paid.effects[0].jumpFactor,3);
    assert.deepEqual(host.plans(paid),[]);
  },
  admission(){
    const {admit}=require('../../campaign/spell-build/admission.cjs');
    const {s,q}=room(W,'jump',1,['ally'],{touch:true});
    const cells=s.places.room.cells;
    const g={mode:'room',id:'room',feet:5,stamp:'room',cells,links:s.places.room.links,
      permitted:{hero:['jump']},observers:{hero:{ids:['hero','ally'],cells}},
      isGround:p=>p.q===1,rays:cells.map(to=>({from:cell(0),to,clear:true,visible:true,cover:0}))};
    const base={actor:'hero',id:'jump',stamp:'room',revision:s.revision};
    const ground={...base,needs:['ground'],point:cell(1)};
    assert(W.sceneCapabilities(s,g,ground).ready);
    assert(!W.sceneCapabilities(s,g,{...ground,point:cell(2)}).ready);
    const frame=W.scene(s,'hero',g);
    assert(frame.isGround(cell(1))&&!frame.isGround(cell(2)));
    const request={...base,needs:['touch'],targets:['ally'],spec:{kind:'creature',range:5,sight:false}};
    const host=admit(library,()=>g,[{id:'jump',offers(state,actor,rank,map){
      return rank===1&&W.sceneCapabilities(state,map,request).ready?
        [{target:'Ally',targets:['ally'],proof:{complete:true,touch:true}}]:[];
    }}]);
    const engine=create(library,(state,k)=>W.scene(state,k,g),host.handlers);
    const [plan]=host.plans(s);
    assert.equal(plan.target,'Ally');
    assert(!Object.hasOwn(plan,'proof'));
    const intent={...q,decision:plan.decision},ticket=engine.quote(s,intent);
    const n=engine.commit(s,intent,ticket,ticket.replace,none);
    assert.equal(n.effects[0].jumpFactor,3);
    assert.equal(n.effects[0].target,'ally');
    const hidden=copy(s);
    hidden.units.ally.hidden=true;
    assert.deepEqual(host.plans(hidden),[]);
    assert.throws(()=>engine.commit(hidden,intent,ticket,ticket.replace,none));
  },
  lock(){
    const f=room(W,'mage-hand',0,[],{center:cell(2),clearance:true});
    f.s.units.door=piece(2,{instance:'door-1',destroyed:false,locked:true,closable:true,closed:true,fasteners:[]});
    const n=f.cast();
    n.turn=timing.next(n.turn,'hero');n.turnNo++;n.revision++;
    const e={actor:'hero',stamp:'room',revision:n.revision,instance:n.effects[0].instance,decision:'pick'};
    Object.assign(n.offer,{instance:e.instance,mode:'open',contactFree:true,accessible:true,
      path:[],item:'door',serial:'door-1',unlocked:true});
    assert.throws(()=>W.hand(n,e,lookup,scene(n,'hero')));
    assert(n.units.door.closed&&n.turn.actions===1);
    n.units.door.locked=false;
    const opened=W.hand(n,e,lookup,scene(n,'hero'));
    assert(!opened.units.door.closed&&opened.turn.actions===0);
  },
  field(){
    // A pilot field uses the shared motion reader, even alongside an Alarm
    // whose caster is no longer in the room. Only mental alerts need range.
    const a=room(W,'alarm',1,[],{mode:'audible',exclusions:[],at:cell(2),cells:[cell(2)],
      footprintReviewed:true},{context:'field'}).cast();
    const pilot=require('../../campaign/spell-build/pilot/world.cjs');
    const f=room(pilot,'create-bonfire',0,[],{center:cell(2),objectsReviewed:true,ground:true});
    f.s.clock=a.clock;
    const n=f.cast();
    n.turn=timing.next(n.turn,'ally');n.turnNo=2;n.revision=4;
    n.units.watcher.place='hall';
    n.effects.push({...a.effects[0],instance:1,caster:'watcher',target:'watcher'});
    const e={actor:'ally',reviewed:true,kind:'walk',revision:4,stamp:'room',turn:2,to:cell(2)};
    const mental=copy(n);
    mental.effects[1].mode='mental';
    assert.throws(()=>W.step(mental,e,none,scene));
    const die=(d,i)=>i?3:1;
    const {world,events}=W.step(n,e,die,scene,{alarmRange:()=>assert.fail('audible alarm')});
    assert.equal(world.units.ally.remaining,10);
    assert.equal(world.units.ally.hp,41);
    assert.equal(world.motion.turn,2);
    assert.equal(events.filter(x=>x.reason==='alarm').length,1);
    const [due]=W.due(world,'ally');
    assert.equal(due.spell,'create-bonfire');
    const ended=W.end(world,{...e,...due,revision:world.revision,kind:'end'},die,scene);
    assert.equal(ended.world.units.ally.hp,32);
    assert.deepEqual(W.due(ended.world,'ally'),[]);
  },
  links(){
    const Links=require('../../campaign/spell-engine/links.cjs');
    const Conditions=require('../../campaign/spell-engine/conditions.cjs');
    const f=room(W,'entangle',1,[],{ground:true,center:cell(1)});
    const n=f.cast([20,1]);
    const dispel={actor:'hero',target:'ally',rank:3,revision:n.revision,kind:'dispel',mod:3,reviewed:true};
    assert.equal(Links.eligible(n,dispel)[0].source.spell,'entangle');
    assert.throws(()=>Links.eligible(n,{...dispel,target:'hero'}));
    assert.equal(Conditions.traits(n,'ally').canMove,false);
    const suppressed=copy(n);
    suppressed.effects.find(r=>r.surface).suppressed=true;
    assert(Conditions.traits(suppressed,'ally').canMove);
    // Loss of the surface alone must detach the affected creature too.
    const lost=copy(n);
    lost.revision++;
    lost.effects=lost.effects.filter(r=>!r.surface);
    const out=Links.reconcile(n,lost);
    assert(!out.effects.length&&!out.units.ally.conditions.length);
    assert(Conditions.traits(out,'ally').canMove);
  },
  tether(){
    const f=room(W,'tensers-floating-disk',1,[],{center:cell(0),clearance:true,ground:true,unoccupied:true});
    f.s.units.hero.position=cell(4);
    f.s.units.ally.position=cell(3);
    f.s.units.watcher.position=cell(8);
    const n=f.cast();
    const e={reviewed:true,stamp:'room',actor:'hero',turn:1,revision:n.revision,kind:'walk',to:cell(5)};
    const before=structuredClone(n);
    assert.throws(()=>W.step(n,e,none,scene));
    assert.deepEqual(n,before);
    let reviews=0;
    const {world}=W.step(n,e,none,scene,{reviewTether(a,b,r){
      reviews++;
      return {reviewed:true,actor:r.caster,instance:r.instance,revision:a.revision,stamp:a.sceneStamp,
        contactFree:true,clearance:true,blocked:false,path:[cell(1)]};
    }});
    assert.equal(reviews,1);
    assert.deepEqual(world.effects[0].position,cell(1));
    assert.equal(world.units.hero.remaining,10);
    assert.deepEqual(n,before);
  },
  cue(){
    const f=room(W,'gust',0,[],{mode:'sensory',at:cell(2),cue:'A rustle.',channel:'sound',
      sensoryReviewed:true,harmless:true});
    const n=f.cast();
    const e={actor:'ally',caster:'hero',revision:n.revision,instance:n.revision,stamp:'room',
      place:'room',reviewed:true,permitted:{sound:true}};
    assert.deepEqual(W.cue(n,e),{sound:'A rustle.'});
    assert.equal(W.cue(n,{...e,permitted:{look:true}}),null);
    assert.throws(()=>W.cue({...n,revision:3},{...e,revision:3}));
  },
  registry(){
    const ids=W.definitions.map(x=>x.id);
    assert.equal(ids.length,18);
    const handlers=bind(library,ids,new Map(ids.map(id=>[id,{lookup}])));
    assert.equal(handlers.length,18);
    create(library,scene,handlers);
    const d=W.definitions.find(d=>d.id==='jump');
    assert.throws(()=>W.build({...d,factor:4},lookup));
    let read=false;
    assert.throws(()=>W.build({...d,get id(){read=true;return 'jump'}},lookup));
    assert(!read);
  },
  gust(){
    const motion={mode:'push-creature',contactFree:true,orderReviewed:true,pathsReviewed:true,path:[cell(2)]};
    const f=room(W,'gust',0,['ally'],motion);
    const n=f.cast([1],s=>s.units.ally.size='large');
    assert.deepEqual(n.units.ally.position,cell(2));
    assert.equal(n.units.ally.remaining,15);
    assert.deepEqual(f.cast([20]).units.ally.position,cell(1));
    const item=room(W,'gust',0,['bag'],{...motion,mode:'push-object',objectInstance:'bag-1',path:[cell(3),cell(4)]});
    item.s.units.bag=piece(2,{weightLb:5,airborne:false,destroyed:false,instance:'bag-1'});
    const pushed=item.cast([],s=>s.units.bag.weightLb=6);
    assert.deepEqual(pushed.units.bag.position,cell(4));
    assert.deepEqual(pushed.units.watcher,item.s.units.watcher);
    const cue=room(W,'gust',0,[],{mode:'sensory',at:cell(2),cue:'A rustle.',channel:'sound',
      sensoryReviewed:true,harmless:true});
    assert.equal(cue.cast([],s=>s.blocked=2).last.local.report.sensory.sound,'A rustle.');
  },
  jump(){
    const f=room(W,'jump',7,['ally'],{touch:true});
    const n=f.cast([],s=>s.units.ally.position=cell(2));
    assert.equal(n.effects[0].until-n.clock,60);
    assert.deepEqual(W.jumpReach(n,'ally',9),{long:13,high:3});
    assert.deepEqual(W.jumpReach(n,'ally',9,10),{long:27,high:6});
    const proof={strength:9,span:5,feet:10};
    assert(W.fitsGap(n,'ally',proof));
    assert(!W.fitsGap(n,'ally',{...proof,feet:20}));
    assert.equal(n.units.ally.remaining,15);
    n.effects[0].suppressed=true;
    assert(!W.fitsGap(n,'ally',proof));
    delete n.effects[0].suppressed;
    n.clock+=60;
    assert(!W.fitsGap(n,'ally',proof));
  },
  scene(){
    const {s}=room(W,'gust',0);
    const cells=s.places.room.cells;
    const g={mode:'room',id:'room',feet:5,stamp:'room',cells,links:s.places.room.links,
      permitted:{hero:['gust']},observers:{hero:{ids:['hero','ally'],cells}},
      trace:(a,b)=>cells.slice(a.q,b.q+1),
      rays:cells.map(to=>({from:cell(0),to,clear:true,visible:true,cover:0}))};
    const q={id:'gust',actor:'hero',stamp:'room',revision:s.revision,needs:['sight','measured-rays'],
      spec:{kind:'creature',range:30,sight:true},targets:['ally']};
    assert.deepEqual(W.sceneCapabilities(s,g,q),{ready:true,missing:[]});
    for(const override of [{id:'unknown'},{revision:2},{targets:['watcher']},{needs:['unmeasured']}])
      assert(!W.sceneCapabilities(s,g,{...q,...override}).ready);
    const route={actor:'hero',id:'gust',revision:1,stamp:'room',needs:['path','landing'],to:cell(1)};
    assert(!W.sceneCapabilities(s,g,route).ready);
    s.units.ally.position=cell(3);
    assert(W.sceneCapabilities(s,g,route).ready);
    s.effects=[{spell:'fog-cloud',start:0,until:200,concentration:true,caster:'hero',
      target:'hero',instance:1,surface:{place:'room',cells:[cell(2)]}}];
    const hidden=W.sceneCapabilities(s,g,q);
    assert.deepEqual(hidden,{ready:false,missing:['selection']});
    const ray=W.scene(s,'hero',g).ray(cell(0),cell(3),'ally');
    assert(ray.clear&&!ray.visible);
    delete g.trace;
    assert(!W.sceneCapabilities(s,g,q).ready);
  },
  turns(){
    // Adjacent room movement through overlapping independent sources.
    // Only a single movement debit, journal event and roll for the entry.
    const a=room(W,'alarm',1,[],{mode:'audible',exclusions:[],at:cell(2),cells:[cell(2)],
      footprintReviewed:true},{context:'field'});
    const n=a.cast();
    const g=room(W,'grease',1,[],{ground:true,center:cell(2)});
    g.s.clock=n.clock;
    const base=g.cast();
    base.effects.push(n.effects[0]);
    base.clock=n.clock;
    base.turn=timing.next(base.turn,'ally');base.turnNo=2;base.revision=4;
    const event={reviewed:true,stamp:'room',actor:'ally',turn:2,revision:4,kind:'walk',to:cell(2)};
    const reader=segment(library,scene,base,[],{execute(s,e,draw){
      const {world,events}=e.kind==='walk'?W.step(s,e,draw,scene):W.end(s,e,draw,scene);
      world.lastRoomEvents=events;
      return world;
    }});
    const moved=reader.append(reader.begin(),event,()=>20);
    const s=reader.restore(copy(moved));
    assert.equal(s.revision,5);
    assert.equal(s.units.ally.remaining,5);
    assert.equal(moved.events[0].rolls.length,1);
    assert.equal(s.lastRoomEvents.find(r=>r.reason==='alarm').alert.feet,60);
    assert.equal(s.effects.find(r=>r.spell==='alarm').serial,1);
    assert.throws(()=>W.step(s,event,none,scene));
    const [due]=W.due(s,'ally');
    assert.equal(due.spell,'grease');
    const end={...event,...due,kind:'end',revision:5};
    const done=reader.append(copy(moved),end,()=>1);
    const fresh=reader.restore(copy(done));
    assert.deepEqual(fresh,done.state);
    assert(fresh.units.ally.conditions.some(r=>r.kind==='prone'));
    assert.deepEqual(W.due(fresh,'ally'),[]);
    assert.throws(()=>W.end(fresh,{...end,revision:fresh.revision},none,scene));
  }
};
const selected=process.argv.slice(2);
for(const key of selected.length?selected:Object.keys(cases)){
  cases[key]();
  console.log('PASS world integration '+key);
}
