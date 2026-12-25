'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {setup}=require('../../spell-world/cast.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-session.cjs');
const {options}=require('../../../campaign/spell-options.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const timing=require('../../../game/spell-timing.js');
const focus=require('../../../campaign/spell-focus.cjs');
const conditions=require('../../../campaign/spell-engine/conditions.cjs');
const spell=require('../../../campaign/spell-levels/4/phantasmal-killer.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const no=()=>assert.fail('unexpected roll');
// Also used by Immolation. The actor and turn serial come from the host.
function fixture(h,profile,context,rank,configure=()=>{}){
  const {actor}=profile;
  const {state:s,geometry,scene,other}=setup(context,actor);
  s.turnSerial=1;
  s.casters[actor]={...cold(profile),components:{freeHands:1,armorProficient:true,
    canSpeak:true,items:[],focusTypes:[]}};
  Object.assign(s.units[other],{saves:{wis:2,dex:2},hp:100,maxHp:100,temp:0,conditionImmunities:[]});
  geometry.permitted={[actor]:[h.id]};
  configure(s,other);
  const plans=state=>state.turn.active===actor?[{id:h.id,target:'Other caster',targets:[other]}]:[];
  const session=create({library,geometryFor:()=>geometry,handlers:[h],...options({library,plans}),
    transitions:()=>[{key:'end',label:'End turn'}],endTurn:x=>x.turnSerial,
    transition:x=>{
      x.turn=timing.next(x.turn,x.turn.active===actor?other:actor);
      x.turnSerial++;x.revision++;return x;
    }});
  const menu=x=>session.menu({state:x,revision:x.revision},'example');
  const reader=segment(library,scene,s,[h],session);
  let log=reader.begin();
  function tap(verb,dice=[]){
    const view=menu(log.state);
    const action=view.actions.find(a=>a.verb===verb&&(verb!=='ability'||a.label.includes('Slot '+rank+' ')));
    assert(action,verb);
    const command=view.resolve(view.stamp,action.id);
    let n=0;
    const saved=reader.append(log,command,(sides,i)=>{
      assert.equal(i,n++);
      assert.equal(sides,dice[i][0]);
      return dice[i][1];
    });
    assert.equal(n,dice.length);
    assert.deepEqual(saved.events.at(-1).rolls,dice.map(([sides,value])=>({sides,value})));
    log=cold(saved);
    assert.deepEqual(reader.restore(log),saved.state);
    return cold(log.state);
  }
  const end=dice=>tap('go',dice);
  return {s,other,menu,session,tap,end};
}
module.exports={fixture};
if(require.main===module)for(const actor of ['hero','ally']){
  const {caster,record}=earned(actor,spell.id);
  assert.equal(record.cls,'wizard');
  assert.equal(record.acquired,7);
  for(const context of ['board','room','field'])for(const rank of [4,5,6,7])
    test(actor+' · '+context+' · rank '+rank+' first fear, failed repeat, release',()=>{
      const {s,other,tap,end}=fixture(spell,caster,context,rank);
      const review=tap('ability');
      assert.deepEqual(review.casters,s.casters);
      assert.match(review.review.label,/WIS save DC 17 · Save chance unknown · Concentration up to 1 min/);
      assert(!/psychic|d10|frightened/.test(review.review.label));
      const cast=tap('confirm',[[20,14]]);
      const paid=cold(s.casters);
      paid[actor].pools['slot-'+rank].remaining--;
      assert.deepEqual(cast.casters,paid);
      assert.deepEqual(cast.units,s.units);
      assert.equal(cast.effects[0].rank,rank);
      assert.equal(cast.effects[0].until,60);
      assert.equal(focus.current(cast,actor).spell,spell.id);
      assert(conditions.traits(cast,other).frightened&&conditions.traits(cast,other).canAct);
      assert(!conditions.traits(cast,actor).frightened);
      const held=end();assert(!held.lastRepeat);
      const hit=end([[20,14],...Array(rank).fill([10,3])]);
      assert.equal(hit.lastRepeat.turn,2);
      assert.deepEqual(hit.lastRepeat.results[0].part,{type:'psychic',sum:3*rank,values:Array(rank).fill(3)});
      assert.equal(hit.units[other].hp,100-3*rank);
      assert(conditions.traits(hit,other).frightened);
      end();
      const done=end([[20,15]]);
      assert.equal(done.lastRepeat.turn,4);
      assert.equal(done.units[other].hp,100-3*rank);
      assert.deepEqual(done.casters,paid);
      assert(!conditions.traits(done,other).frightened);
      assert.equal(focus.current(done,actor),null);
      end();assert.deepEqual(end().lastRepeat,done.lastRepeat);
    });
  test(actor+' · initial success, cancellation, invalid target, unavailable grant or overlapping illusion',()=>{
    const {s,tap,end,menu,other}=fixture(spell,caster,'room',4);
    tap('ability');assert.deepEqual(tap('cancel'),s);
    tap('ability');const saved=tap('confirm',[[20,15]]);
    assert.deepEqual(saved.effects,[]);
    assert.equal(saved.casters[actor].pools['slot-4'].remaining,s.casters[actor].pools['slot-4'].remaining-1);
    end();assert(!end().lastRepeat);
    for(const change of [x=>x.units[other].hidden=true,
      x=>x.effects.push({spell:spell.id,caster:'guardian',target:other,start:0,until:60}),
      x=>x.casters[actor].components.freeHands=0,x=>x.casters[actor].components.canSpeak=false,
      x=>x.casters[actor].grants=[]]){
      const bad=cold(s);change(bad);
      const before=cold(bad);
      assert(!menu(bad).actions.some(a=>a.verb==='ability'));
      assert.deepEqual(bad,before);
    }
  });
  test(actor+' · fear immunity leaves the illusion active and psychic defenses resolve separately',()=>{
    const {other,tap,end}=fixture(spell,caster,'room',4,(s,target)=>{
      s.units[target].conditionImmunities=['frightened'];
      s.units[target].resist=['psychic'];
    });
    const review=tap('ability');
    assert(!/immune|fright|resist|psychic/i.test(review.review.label));
    const cast=tap('confirm',[[20,14]]);
    assert.equal(cast.units[other].hp,100);
    assert(!conditions.traits(cast,other).frightened);
    assert.equal(focus.current(cast,actor).spell,spell.id);
    end();
    const hit=end([[20,14],...Array(4).fill([10,3])]);
    assert.equal(hit.units[other].hp,94);
    assert(!conditions.traits(hit,other).frightened);
    end();
    const done=end([[20,15]]);
    assert.equal(focus.current(done,actor),null);
    assert.deepEqual(done.effects,[]);
  });
  test(actor+' · later immunity or separate fear removal neither blocks a turn nor ends psychic repeats',()=>{
    const {tap,end,session,other}=fixture(spell,caster,'board',4);
    tap('ability');tap('confirm',[[20,1]]);
    const due=end(),boundary={kind:'boundary',key:'end'};
    for(const removed of [false,true]){
      const s=cold(due);
      assert(conditions.traits(s,other).frightened);
      if(removed)conditions.remove(s,other,s.effects[0].conditionId);
      else s.units[other].conditionImmunities=['frightened'];
      assert(!conditions.traits(s,other).frightened);
      assert.equal(focus.current(s,actor).spell,spell.id);
      const tape=[14,3,3,3,3];
      const hit=session.execute(cold(s),boundary,()=>tape.shift());
      assert.deepEqual(tape,[]);
      assert.equal(hit.units[other].hp,88);
      assert(!conditions.traits(hit,other).frightened);
      const again=session.execute(cold(hit),boundary,no);
      again.units[other].immune=['psychic'];
      const protectedHit=session.execute(cold(again),boundary,()=>1);
      assert.equal(protectedHit.units[other].hp,88);
      assert.equal(protectedHit.lastRepeat.results[0].delta.damage,0);
      const final=session.execute(cold(protectedHit),boundary,no);
      const done=session.execute(cold(final),boundary,()=>15);
      assert.equal(focus.current(done,actor),null);
      assert.deepEqual(done.effects,[]);
    }
  });
  test(actor+' · Hold resolves independently, repeated turns and expired or suppressed sources cannot roll',()=>{
    const {tap,end,session,other}=fixture(spell,caster,'room',4);
    tap('ability');const cast=tap('confirm',[[20,1]]);
    const release=focus.resolve(cast,{actor,revision:cast.revision,instance:cast.effects[0].instance,reason:'release'},no);
    assert(!conditions.traits(release,other).frightened);
    const due=end(),boundary={kind:'boundary',key:'end'};
    for(const patch of [{until:due.clock},{suppressed:true}]){
      const inactive=cold(due);Object.assign(inactive.effects[0],patch);
      assert(!session.execute(inactive,boundary,no).lastRepeat);
    }
    const duplicate={...due,saveTurns:{[other]:due.turnSerial}};
    assert.throws(()=>session.execute(duplicate,boundary,no),/Invalid spell save/);
    due.effects.unshift({spell:'hold-person',instance:33,caster:'guardian',target:other,condition:'paralyzed',
      conditionId:'earlier-hold',dc:17,ability:'wis',concentration:true,start:0,until:60});
    const tape=[15,14,1,2,3,4];
    const done=session.execute(due,boundary,()=>tape.shift());
    assert.deepEqual(tape,[]);
    assert.deepEqual(done.lastRepeat.results.map(r=>r.instance),[33,cast.effects[0].instance]);
    assert(!conditions.traits(done,other).paralyzed);
    assert(conditions.traits(done,other).frightened);
    assert.equal(done.units[other].hp,90);
  });
}
