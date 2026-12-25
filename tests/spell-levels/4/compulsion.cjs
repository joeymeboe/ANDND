'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('../../spell-world/cast.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const Timing=require('../../../game/spell-timing.js');
const C=require('../../../campaign/spell-levels/4/compulsion.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const no=()=>assert.fail('unexpected draw');
const dice=(...values)=>(sides,i)=>{assert.equal(sides,20);assert(i<values.length);return values[i]};
for(const actor of ['hero','ally']){
  const {caster,record}=earned(actor,C.id);
  assert.equal(record.cls,'bard');assert.deepEqual(record.ranks,[4,5,6,7]);
  function fixture(rank=4,mode='room'){
    const {state:s,choice,scene,other,geometry}=setup(mode,actor);
    geometry.permitted[actor]=[C.id];s.turnNo=1;
    s.casters[actor]={...cold(caster),components:{freeHands:1,armorProficient:true,canSpeak:true,items:[],focusTypes:[]}};
    for(const u of Object.values(s.units))u.saves={wis:2};
    const targets=[other,'guardian'];
    s.compulsionHearing={reviewed:true,revision:s.revision,stamp:s.sceneStamp,actor,heardBy:[...targets]};
    const q={...choice,id:C.id,rank,targets};
    return {s,q,other,scene,geometry,engine:create(library,scene,[C])};
  }
  for(const mode of ['room','board','field'])test(actor+' '+mode+' · earned ranks 4–7, isolated recipients and replay',()=>{
    for(const rank of record.ranks){
      const {s,q,other,scene,engine}=fixture(rank,mode);
      const before=cold(s),quote=engine.quote(s,q),log=segment(library,scene,s,[C]);
      const saved=log.append(log.begin(),{kind:'confirm',choice:q,quote,replace:null},dice(14,15));
      const out=log.restore(cold(saved));
      assert.deepEqual(out,saved.state);assert.deepEqual(s,before);
      assert.deepEqual(out.last.events.map(r=>r.save.passes),[false,true]);
      assert.deepEqual(out.effects.map(r=>[r.target,r.rank,r.until,r.dc]),[[other,rank,60,17]]);
      assert.equal(out.turn.actions,0);assert.equal(out.turn.bonus,true);
      assert.equal(out.casters[actor].pools[quote.pool].remaining,s.casters[actor].pools[quote.pool].remaining-1);
      assert.deepEqual(out.units,s.units);assert.equal(Focus.current(out,actor).instance,2);
      assert.throws(()=>engine.commit(out,q,quote,null,no));
      assert.equal(Focus.current(Links.advance(out,60),actor),null);
    }
  });
  test(actor+' · hearing, visibility, range, immunity and the paid choice stay bound',()=>{
    const {s,q,other,engine,geometry}=fixture();
    const quote=engine.quote(s,q);
    for(const patch of [{reviewed:false},{actor:other},{heardBy:[other]},{stamp:'old'},{revision:0}]){
      const bad=cold(s);Object.assign(bad.compulsionHearing,patch);
      assert.throws(()=>engine.commit(bad,q,quote,null,no));
    }
    for(const patch of [{hidden:true},{canHear:false},{conditions:[{kind:'deafened'}]},
      {dead:true},{position:{q:7,r:12}},{saves:{}},{conditionImmunities:['charmed']}]){
      const bad=cold(s);Object.assign(bad.units[other],patch);
      assert.throws(()=>engine.commit(bad,q,quote,null,no));
    }
    for(const patch of [{decision:'north'},{condition:'blind'},{targets:[other,other]},{rank:3},{rank:8}])
      assert.throws(()=>engine.quote(s,{...q,...patch}));
    const ray=geometry.rays.find(r=>r.from.q===s.units[actor].position.q&&r.from.r===5&&r.to.q===3&&r.to.r===1);
    ray.visible=false;assert.throws(()=>engine.quote(s,q));ray.visible=true;
    const from=s.units[actor].position;
    for(const distance of [6,7]){
      const to={...from,q:from.q+distance};
      geometry.cells.push(to);geometry.rays.push({from,to,clear:true,visible:true,cover:0});
      const at=cold(s);at.units[other].position=to;
      if(distance===6)assert(engine.quote(at,q));
      else assert.throws(()=>engine.quote(at,q),/spell target/);
    }
    const competing=cold(s);
    competing.effects.push({spell:C.id,caster:other,target:'guardian',until:12});
    assert.throws(()=>engine.quote(competing,q),/Compulsion/);
    s.units[other].conditionImmunities=['charmed'];delete s.units[other].saves;
    const immune=engine.commit(s,q,engine.quote(s,q),null,dice(16));
    assert(immune.last.events[0].save.automatic&&immune.last.events[0].save.passes);
    assert.equal(immune.last.rolls.length,1);assert.deepEqual(immune.effects,[]);
    assert.equal(Focus.current(immune,actor),null);
  });
  test(actor+' · shared horizontal direction, reviewed move, repeat, refusal and cleanup',()=>{
    const {s,q,other,engine}=fixture();
    const cast=engine.commit(s,q,engine.quote(s,q),null,dice(2,3));
    const direction={q:1,r:-1},stamp=s.sceneStamp;
    const issue={kind:'designate',actor,revision:cast.revision,turn:1,stamp,instance:2,reviewed:true,
      direction,nextTurns:{[other]:2,guardian:3}};
    for(const patch of [{direction:{q:0,r:0}},{direction:{...direction,z:1}},{stamp:'old'},
      {instance:1},{nextTurns:{[other]:2}},{reviewed:false},{turn:2}])
      assert.throws(()=>C.designate(cast,{...issue,...patch}));
    const inactive=cold(cast);inactive.effects[0].suppressed=true;
    assert.throws(()=>C.designate(inactive,issue));
    assert.throws(()=>C.designate(Focus.resolve(cast,{actor,instance:2,revision:2,reason:'release'},no),
      {...issue,revision:3}));
    const out=C.designate(cast,issue);
    assert.deepEqual(out.units,cast.units);assert.deepEqual(out.casters,cast.casters);
    assert(!out.turn.bonus);assert.deepEqual(out.effects.map(e=>e.directive.direction),[direction,direction]);
    assert.throws(()=>C.designate(out,{...issue,revision:out.revision}));
    const next=cold(out);next.turnNo=2;next.turn=Timing.next(next.turn,other);
    // Synthetic host receipt only. No route or safe destination is inferred.
    const end={kind:'end-turn',actor:other,caster:actor,instance:2,turn:2,issued:1,direction,stamp,reviewed:true,
      revision:next.revision,feet:15,attempt:true,maximum:true,hazardsReviewed:true,reactionsSettled:true};
    for(const patch of [{feet:0},{direction:{q:0,r:1}},{maximum:false},{issued:0},{hazardsReviewed:false},
      {reactionsSettled:false},{stamp:'expired'},{instance:5},{turn:4},{reviewed:false}])
      assert.throws(()=>C.endTurn(next,{...end,...patch},no),/Compulsion|spell ruling/);
    const blocked=C.endTurn(next,{...end,feet:0,attempt:false},no);
    assert.equal(blocked.lastCompulsion.save,null);assert(!blocked.effects[0].directive);
    const resisted=C.endTurn(next,end,dice(15));
    assert.deepEqual(resisted.effects.map(r=>r.target),['guardian']);
    assert.deepEqual(resisted.turn,next.turn);assert.deepEqual(resisted.units,next.units);
    assert.equal(Focus.current(resisted,actor).instance,2);
    const last=cold(resisted);last.turnNo=3;
    last.turn=Timing.start('guardian',['hero','ally','guardian']);
    const cleared=C.endTurn(last,{...end,actor:'guardian',revision:last.revision,turn:3},dice(20));
    assert.equal(Focus.current(cleared,actor),null);assert.deepEqual(cleared.effects,[]);
    const failed=C.endTurn(next,end,dice(2));
    assert(!failed.effects[0].directive);assert.equal(failed.effects.length,2);
    assert.throws(()=>C.endTurn(failed,{...end,revision:failed.revision},no),/Compulsion/);
    assert.deepEqual(C.endTurn(cold(next),cold(end),dice(15)),resisted);
  });
}
