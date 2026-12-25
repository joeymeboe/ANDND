'use strict';
const test=require('node:test');
const {assert,setup,point:p,view,cold}=require('../../dm-spell-instant.cjs');
const {setup:measured}=require('../../spell-world/cast.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {step}=require('../../../campaign/spell-world/movement.cjs');
const {options}=require('../../../campaign/spell-options.cjs');
const {current}=require('../../../campaign/spell-focus.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const Timing=require('../../../game/spell-timing.js');
const storm=require('../../../campaign/spell-levels/4/storm-sphere.cjs');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const no=()=>assert.fail('unexpected roll');
const rail=s=>({...view(s),id:'room'});
const six=n=>Array.from({length:n},()=>[6,3]);
const d=n=>[20,n];
function tape(dice,run){
  let count=0;
  const out=run((sides,i)=>{
    assert.equal(i,count++);
    assert.equal(sides,dice[i][0]);
    return dice[i][1];
  });
  assert.equal(count,dice.length);
  return out;
}
function fixture(actor,rank=4,mode){
  // setup reconstructs the earned Wizard profile and the actor's approval.
  const f=setup(storm,actor,rank,mode),{q,other}=f;
  let s=f.s,scene=rail;
  if(mode){
    const room=measured(mode,actor);
    scene=state=>room.scene(state,actor);s=room.state;
    s.casters[actor]=f.s.casters[actor];
    s.localChoice={...f.s.localChoice,stamp:s.sceneStamp};
    for(const u of Object.values(s.units))u.place=room.geometry.id;
  }
  for(const u of Object.values(s.units))Object.assign(u,{hp:120,maxHp:120,saves:{str:2}});
  s.turn=Timing.start(actor,[actor,other,'guardian']);s.turnSerial=s.turnNo=2;
  s.localChoice.origin=cold(s.units.guardian.position);
  q.targets=[];q.decision=s.localChoice.token;
  const engine=create(library,scene,[storm]);
  function cast(saves=mode?[15,15,14]:[15,14]){
    const before=cold(s),journal=segment(library,scene,s,[storm]);
    const quote=engine.quote(s,q);
    const label=options({library,plans:()=>[]}).present(s,engine.plan(s,q),'Storm center');
    assert.match(label,/Concentration up to 1 min/);
    assert(!label.includes(q.decision));
    assert(!/guardian|origin|aura|cover|positions/.test(label+JSON.stringify(quote)));
    const cmd={kind:'confirm',choice:q,quote,replace:null};
    const saved=tape([...six(rank-2),...saves.map(d)],draw=>journal.append(journal.begin(),cmd,draw));
    const out=journal.restore(cold(saved)),paid=cold(s.casters);
    paid[actor].pools['slot-'+rank].remaining--;
    assert.deepEqual(out.casters,paid);
    assert.deepEqual(out,saved.state);
    assert.deepEqual(out.last.rolls,saved.events[0].rolls);
    assert.equal(out.turn.actions,0);
    assert(out.turn.bonus);
    assert.deepEqual(s,before);
    return out;
  }
  return {s,q,engine,other,cast,scene};
}
function command(s,kind='bolt'){
  return {actor:s.turn.active,revision:s.revision,instance:2,turn:s.turnNo,stamp:s.sceneStamp,
    reviewed:true,kind,...(kind==='bolt'?{target:'guardian'}:{})};
}
function turn(s,actor){
  return {...cold(s),revision:s.revision+1,turn:Timing.next(s.turn,actor),
    turnSerial:s.turnSerial+1,turnNo:s.turnNo+1};
}
for(const actor of ['hero','ally']){
  for(const mode of ['board','room','field'])for(const rank of [4,5,6,7])
    test(actor+' '+mode+' rank '+rank+' · cold paid area, bonus bolt and end of turn',()=>{
      const {cast,scene}=fixture(actor,rank,mode),out=cast();
      const link=out.effects[0];
      assert.deepEqual(current(out,actor),{spell:storm.id,instance:2,pending:false});
      assert.equal(link.caster,actor);
      assert.equal(link.target,actor);
      assert.equal(link.until,60);
      assert.equal(link.dc,17);
      assert.equal(link.attack,9);
      assert.equal(out.last.events.length,3);
      assert(out.last.events.slice(0,2).every(e=>e.negated));
      assert.equal(out.last.events[2].part.sum,3*(rank-2));
      const fire=s=>tape([d(1),d(5),...six(rank)],draw=>storm.bolt(s,command(s),scene(s),draw));
      const bolt=fire(out);
      assert.deepEqual(bolt,fire(cold(out)));
      assert.equal(bolt.lastStorm.events[0].attack.total,14);
      assert.equal(bolt.lastStorm.events[0].delta.damage,3*rank);
      assert.deepEqual(bolt.turn,{...out.turn,bonus:false});
      assert.throws(()=>storm.bolt(bolt,command(bolt),scene(bolt),no));
      const victim=turn(bolt,'guardian');
      const end=s=>tape([...six(rank-2),d(14)],draw=>storm.endTurn(s,command(s,'end-turn'),scene(s),draw));
      const hit=end(victim);
      assert.deepEqual(hit,end(cold(victim)));
      assert.equal(hit.units.guardian.hp,120-3*(rank+2*(rank-2)));
      assert.deepEqual(hit.casters,out.casters);
      assert.throws(()=>storm.endTurn(hit,command(hit,'end-turn'),scene(hit),no));
    });
  test(actor+' · measured range from the center, outside attack, cover, crit, miss and cancellation',()=>{
    const {cast}=fixture(actor),s=cast();
    const fire=(s,dice,scene=rail(s))=>tape(dice,draw=>storm.bolt(s,command(s),scene,draw));
    s.units.guardian.position=p(22); // 60 feet from center, 110 from caster.
    const hit=fire(s,[d(5),...six(4)]);
    assert.equal(hit.units.guardian.hp,102);
    const miss=fire(s,[d(5)],{...rail(s),ray:()=>({clear:true,visible:true,cover:2})});
    assert.equal(miss.units.guardian.hp,114);assert(!miss.turn.bonus);
    const crit=fire(s,[d(20),...six(8)]);
    assert.equal(crit.units.guardian.hp,90);
    s.units.guardian.position=p(14);
    s.attackModifiers={[actor]:{guardian:{disadvantage:1}}};
    const cancelled=fire(s,[d(5),...six(4)]);
    assert.deepEqual(cancelled.lastStorm.events[0].attack.die,[5]);
    assert.deepEqual(cancelled.attackModifiers,s.attackModifiers);
    const later=turn(turn(hit,'guardian'),actor);
    assert.equal(fire(later,[d(5),...six(4)]).units.guardian.hp,90);
  });
  test(actor+' · terrain and listening boundaries, movement never substitutes for turn end',()=>{
    const {cast}=fixture(actor),s=cast();
    s.units.guardian.position=p(20);
    assert(storm.listening(s,rail(s),2,'guardian'));
    s.units.guardian.position=p(21);
    assert(!storm.listening(s,rail(s),2,'guardian'));
    const outside=turn(s,'guardian');
    const due=storm.endTurn(outside,command(outside,'end-turn'),rail(outside),no);
    assert.deepEqual(due.lastStorm.events,[]);
    s.units.guardian.position=p(15);s.units.guardian.remaining=10;
    const surface=storm.terrain(s,rail(s),2);
    assert.deepEqual(surface.cells.map(p=>p.q),[6,7,8,9,10,11,12,13,14]);
    const moved=step({...s,areas:{storm:surface}},s.places.room,
      {revision:s.revision,kind:'walk',subject:'guardian',path:[p(14)]});
    delete moved.world.areas.storm;
    assert.deepEqual(moved.events,[]);
    assert.equal(moved.world.units.guardian.remaining,0);
    assert.equal(moved.world.units.guardian.hp,114);
    assert(!s.areas?.storm);
    const pass=turn(moved.world,'guardian');
    const saved=tape([...six(2),d(15)],draw=>storm.endTurn(pass,command(pass,'end-turn'),rail(pass),draw));
    assert.equal(saved.units.guardian.hp,114);
    assert(saved.lastStorm.events[0].negated);
  });
  test(actor+' · hidden occupants save privately, an empty sphere spends once without dice',()=>{
    const hidden=fixture(actor);
    hidden.s.units.guardian.hidden=true;
    const out=hidden.cast();
    assert.equal(out.units.guardian.hp,114);
    assert.throws(()=>storm.bolt(out,command(out),rail(out),no));
    const {s,q,engine}=fixture(actor);
    s.localChoice.origin=p(30);
    const empty=engine.commit(s,q,engine.quote(s,q),null,no);
    assert.deepEqual(empty.last.events,[]);
    assert.equal(empty.casters[actor].pools['slot-4'].remaining,s.casters[actor].pools['slot-4'].remaining-1);
    assert.deepEqual(empty.effects[0].origin,p(30));
    assert(storm.terrain(empty,rail(empty),2).difficult);
  });
  test(actor+' · Counterspell veto closes a paid cast without wind, pass rechecks origin',()=>{
    const {s,q,other}=fixture(actor);
    s.casters[other]={...cold(earned(other,counter.id).caster),components:s.casters[other].components};
    s.counterOffers={[other]:[actor]};
    const engine=create(library,rail,[storm,counter]);
    const pending=engine.commit(s,q,engine.quote(s,q),null,no);
    assert(pending.interrupt);
    assert.equal(pending.casters[actor].pools['slot-4'].remaining,s.casters[actor].pools['slot-4'].remaining-1);
    const offers=engine.offers(pending);
    const blocked=engine.respond(cold(pending),offers.find(x=>x.approval?.rank===4),no);
    assert(blocked.last.countered&&!blocked.effects.length);
    assert.deepEqual(blocked.units,s.units);
    const pass=offers.find(x=>x.kind==='pass');
    const stale=cold(pending);stale.localChoice.origin=p(11);
    let draws=0;
    assert.throws(()=>engine.respond(stale,pass,()=>{draws++;return 1}));
    assert.equal(draws,0);
    const open=tape([...six(2),d(15),d(14)],draw=>engine.respond(cold(pending),pass,draw));
    assert.equal(open.effects[0].instance,3);
    assert.deepEqual(open.casters,pending.casters);
    assert.equal(open.units.guardian.hp,114);
  });
  test(actor+' · suppression, release, expiry and failed self-concentration stop the source',()=>{
    const {cast}=fixture(actor),s=cast();
    const event={actor,reviewed:true,revision:s.revision,source:s.effects[0]};
    const off=Links.event(s,{...event,kind:'suppress',by:'mask',until:30},no);
    const resumed=Links.advance(off,30);
    assert(storm.terrain(resumed,rail(resumed),2));
    const released=Links.event(s,{...event,kind:'dismiss'},no);
    const expired=Links.advance(s,60);
    const room=fixture(actor,4,'room'),broken=room.cast([1,15,14,1]);
    assert.equal(broken.units[actor].hp,114);
    assert.equal(broken.units.guardian.hp,114);
    for(const ended of [off,released,expired,broken]){
      const frame=ended===broken?room.scene(ended):rail(ended);
      assert.equal(storm.terrain(ended,frame,2),null);
      assert(!storm.listening(ended,frame,2,actor));
      assert.throws(()=>storm.bolt(ended,command(ended),frame,no));
    }
    assert.throws(()=>Links.eligible(s,{kind:'dispel',actor,target:actor,rank:7,mod:4,
      reviewed:true,revision:s.revision}));
  });
  test(actor+' · stale or forged cast or follow-up never spends or rolls',()=>{
    const {s,q,engine,cast}=fixture(actor),quote=engine.quote(s,q);
    for(const change of [x=>x.localChoice.reviewed=false,x=>x.localChoice.origin=p(9),
      x=>x.localChoice.origin=p(31),x=>x.localChoice.actor='guardian',x=>x.localChoice.revision++,
      x=>x.sceneStamp='old',x=>x.blocked=true,x=>x.units.guardian.position=p(12),
      x=>x.casters[actor].components.freeHands=0,x=>x.casters[actor].grants=[]]){
      const bad=cold(s);change(bad);
      const before=cold(bad);
      assert.throws(()=>engine.commit(bad,q,quote,null,no));
      assert.deepEqual(bad,before);
    }
    for(const patch of [{decision:'missing'},{point:p(1)},{targets:['guardian']},{condition:'bad'}])
      assert.throws(()=>engine.quote(s,{...q,...patch}));
    const out=cast();
    for(const patch of [{instance:1},{actor:'guardian'},{reviewed:false},{revision:1},{stamp:'old'},{turn:9}]){
      assert.throws(()=>storm.bolt(out,{...command(out),...patch},rail(out),no));
    }
    for(const change of [x=>x.units.guardian.position=p(23),x=>x.units.guardian.hidden=true,x=>x.blocked=true,
      x=>x.interrupt={},x=>x.turn.bonus=false,x=>x.units[actor].hp=0]){
      const bad=cold(out);change(bad);const before=cold(bad);
      let draws=0;
      assert.throws(()=>storm.bolt(bad,command(bad),rail(bad),()=>{draws++;return 1}));
      assert.equal(draws,0);assert.deepEqual(bad,before);
    }
    assert.throws(()=>storm.bolt(out,command(out),rail(s),no));
  });
}
