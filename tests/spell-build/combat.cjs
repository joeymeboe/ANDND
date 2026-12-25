'use strict';
// Disposable room only. Select case names on the CLI for isolated follow-ups.
const {assert,setup,cold,view,point}=require('../dm-spell-instant.cjs');
const library=require('../spell-source-join.cjs');
const {bind}=require('../../campaign/spell-build/bind.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const T=require('../../game/spell-timing.js');
const M=require('../../campaign/spell-build/integration/combat.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const A=require('../../campaign/spell-engine/attacks.cjs');
const Saves=require('../../campaign/spell-engine/saves.cjs');
const Support=require('../../campaign/spell-support.cjs');
const Links=require('../../campaign/spell-engine/links.cjs');
const ids=M.definitions.map(d=>d.id);
const lookup=(s,k)=>s.combatReaction?M.reactionChoice(s,k):s.offers[k];
const handlers=bind(library,ids,new Map(ids.map(k=>[k,{lookup}])));
const scene=s=>({...view(s),id:'room'});
const engine=create(library,scene,handlers);
const no=()=>assert.fail('unexpected die'),low=d=>d===20?1:2,high=d=>d===20?20:2,hit=d=>d===20?13:3;
const foe='guardian';
assert.equal(ids.length,17);
assert.throws(()=>M.build({...M.definitions[0],sides:80},lookup));
const event=(s,actor,extra={})=>({actor,turn:s.turnNo,revision:s.revision,stamp:s.sceneStamp,reviewed:true,...extra});
function next(s,k){
  const n=cold(s);n.turn=T.next(s.turn,k);n.turnNo++;n.revision++;
  return Links.reconcile(s,n);
}
function cast(id,rank,targets=[],draw=no,prep=()=>{}){
  const h=handlers.find(h=>h.id===id);
  let {s,q}=setup(h,'hero',rank,'room');
  Object.assign(s,{turnNo:1,turn:T.start('hero',Object.keys(s.units)),areas:{}});
  for(const u of Object.values(s.units))Object.assign(u,{saves:{wis:0,con:0,cha:0},size:'medium',languages:['common']});
  s.units.guardian.position=point(1);
  Object.assign(q,{decision:'pick',targets,mode:rank?'slot':'cantrip'});
  const a={...event(s,'hero'),rank,spell:id,place:'room',subjects:targets};
  s.offers={hero:{pick:a}};
  const react=prep(s,a,q);
  if(react){
    s=M.open(s,react);q.trigger=react.event;q.revision=s.revision;
  }
  const quote=engine.quote(s,q),copy=cold(s);
  let out;
  if(id==='shield'){
    const ev=event(s,'hero',{token:'pick',event:q.trigger});
    const pass=M.decline(s,ev,no,scene(s));
    assert.equal(pass.world.units.hero.hp,112);assert(pass.world.turn.reactions.hero);
    const reader=segment(library,scene,s,handlers);
    out=reader.restore(cold(reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},draw)));
    assert.throws(()=>M.decline(out,ev,no,scene(out)));
  }else out=engine.commit(s,q,quote,null,draw);
  assert.deepEqual(s,copy);assert.equal(out.last.local.id,id);
  const paid=cold(s.casters);
  if(rank)paid.hero.pools[quote.pool].remaining--;
  assert.deepEqual(paid,out.casters);
  return out;
}
function blow(s,actor,target,more={},draw=low){
  return M.hit(s,event(s,actor,{target,weapon:true,hit:true,melee:true,critical:false,serial:1,
    parts:[{type:'slashing',sum:7}],wardsResolved:true,...more}),draw,scene(s));
}
const reaction=(s,a)=>({...a,token:'pick',event:1,nextCasterTurn:2,
  impact:{kind:'hit',place:'room',target:'hero',source:foe,weapon:true,melee:true,
    ac:14,total:17,kept:12,critical:false,unresolved:true,parts:[{type:'slashing',sum:8}]}});
const tests={
  primal(){assert.equal(cast('primal-savagery',0,[foe],hit).units.guardian.hp,111)},
  wounds(){assert.equal(cast('inflict-wounds',3,[foe],high).last.events[0].part.values.length,10)},
  grasp(){
    const n=cast('shocking-grasp',0,[foe],hit,(s,a)=>{s.units.guardian.metalArmor=true;a.nextTargetTurn=2});
    assert.equal(n.last.events[0].attack.die.length,2);assert(C.traits(n,foe).noReaction);
    assert(!C.traits(next(n,foe),foe).noReaction);
  },
  whip(){
    const n=cast('thorn-whip',0,[foe],hit,(s,a)=>{
      s.units.guardian.position=point(3);
      Object.assign(a,{pull:10,pathsReviewed:true,orderReviewed:true,paths:{guardian:[point(2),point(1)]}});
    });
    assert.equal(n.units.guardian.position.q,1);
  },
  shield(){
    const s=cast('shield',1,[],no,reaction);
    assert.equal(s.units.hero.hp,120);assert(s.last.events[0].blocked);assert(!s.turn.reactions.hero);
    assert(!C.active(next(s,'hero'),'hero','shield'));
  },
  absorb(){
    const n=cast('absorb-elements',2,[],no,(s,a)=>{
      const e=reaction(s,a);Object.assign(e.impact,{kind:'damage',element:'acid',parts:[{type:'acid',sum:9}]});
      return e;
    });
    assert.equal(n.units.hero.hp,116);
    const s=next(n,'hero');assert(!C.resistances(s,'hero').includes('acid'));
    const {world,event:e}=blow(s,'hero',foe);
    assert.equal(e.delta.damage,11);assert(!world.effects.length);
  },
  frost(){
    const s=cast('armor-of-agathys',2),first=blow(s,foe,'hero');
    assert.equal(first.world.units.hero.temp,3);
    const {world}=blow(first.world,foe,'hero',{serial:2});
    assert.equal(world.units.guardian.hp,100);assert.equal(world.units.hero.hp,116);assert(!world.effects.length);
  },
  bane(){
    const s=cast('bane',1,[foe],low);
    assert.equal(Saves.save(s,foe,'wis',12,0,hit).total,10);
    assert.equal(A.attackOnly(s,{actor:foe},{attack:0},{ids:['hero'],cover:[0]},hit).attack.total,10);
  },
  fear(){
    const s=next(cast('cause-fear',2,[foe,'ally'],low),foe);
    assert(C.traits(s,foe).frightened&&engine.repeatDue(s,foe));
    const n=engine.repeat(s,{revision:s.revision,kind:'repeat-save',actor:foe,turn:2},high);
    assert(!C.traits(n,foe).frightened&&C.traits(n,'ally').frightened);
  },
  command(){
    const s=next(cast('command',1,[foe],low,(s,a)=>{
      Object.assign(a,{word:'grovel',language:'common',recipients:{guardian:{nextTurn:2,safe:true,audible:true,reviewed:true}}});
    }),foe);
    const {world}=M.order(s,event(s,foe,{instance:2,startOfTurn:true,possible:true}));
    assert.equal(world.turn.actions,0);assert(C.list(world,foe).some(r=>r.kind==='prone'));assert(!world.effects.length);
  },
  duel(){
    const s=next(cast('compelled-duel',1,[foe],low,(s,a)=>{
      a.allies=['ally'];a.alliesReviewed=true;s.units.guardian.position=point(6);
    }),foe);
    const m=M.duelMove(s,event(s,foe,{instance:2,to:point(7)}),low,scene(s));
    assert(!m.event.allowed);
    const attack=A.attackOnly(s,{actor:foe},{attack:0},{ids:['ally'],cover:[0]},hit);
    assert.equal(attack.attack.die.length,2);
    assert(!blow(s,'ally',foe).world.effects.length);
  },
  favor(){
    const s=cast('divine-favor',1);
    assert.equal(blow(s,'hero',foe,{critical:true}).event.delta.damage,11);
  },
  hex(){
    const s=cast('hex',5,[foe],no,(s,a)=>{a.ability='str';s.units.guardian.hp=8});
    assert.equal(s.effects[0].until,86400);
    assert.equal(Support.abilityCheck(s,foe,{ability:'str',dc:9,mod:0},hit).die.length,2);
    const down=blow(s,'hero',foe,{weapon:false}).world;
    assert.equal(down.units.guardian.hp,0);
    const n=next(down,'hero');
    const move=M.transfer(n,event(n,'hero',{previous:foe,target:'ally',instance:2}),scene(n),no);
    assert(!move.world.turn.bonus);assert.equal(move.world.effects[0].target,'ally');
  },
  hunter(){
    const s=cast('hunters-mark',3,[foe]);
    assert.equal(s.effects[0].until,28800);
    assert.equal(blow(s,'hero',foe,{weapon:false}).event.delta.damage,7);
    assert.equal(blow(s,'hero',foe).event.delta.damage,9);
    assert.equal(Support.abilityCheck(s,'hero',{ability:'wis',skill:'survival',tracking:foe,dc:15,mod:0},hit).die.length,2);
  },
  darts(){
    const s=cast('magic-missile',2,[foe,foe,'ally',foe],low);
    assert.equal(s.last.rolls.length,1);
    assert.deepEqual([s.units.guardian.hp,s.units.ally.hp],[111,117]);
  },
  ward(){
    const s=cast('sanctuary',1,['ally'],no,s=>{s.units.ally.position=point(6)});
    const attack=A.attackOnly(s,{actor:foe},{attack:3,scene:scene(s)},{ids:['ally'],cover:[0]},low);
    assert(!attack.sanctuary.passes&&!attack.attack.die.length);
    A.attackOnly(s,{actor:'ally'},{attack:0},{ids:[foe],cover:[0]},low);
    assert(!s.effects.length);
  },
  laughter(){
    const s=cast('tashas-hideous-laughter',1,[foe],low);
    assert(!C.traits(s,foe).canAct);
    const {world,event:e}=blow(s,'ally',foe,{},high);
    assert.equal(e.laughter[0].save.die.length,2);
    assert(C.traits(world,foe).canAct&&C.list(world,foe).some(x=>x.kind==='prone'));
  },
  response(){
    const {s,q}=setup(handlers.find(h=>h.id==='shield'),'hero',1,'room');
    Object.assign(s,{turnNo:5,turn:T.start(foe,Object.keys(s.units)),areas:{}});
    s.units.guardian.position=point(1);
    const strike=event(s,foe,{target:'hero',serial:4,attack:4,range:5,weapon:true,melee:true,magical:false,
      formula:{type:'slashing',count:1,sides:8,flat:2}});
    const reaction={spell:'shield',event:1,rank:1,token:'respond',nextCasterTurn:6};
    const {world:open,event:frame,rolls}=M.attack(s,{...strike,reaction},hit,scene(s));
    assert(frame.pending&&frame.attack.total===17&&open.units.hero.hp===120);
    assert.deepEqual(rolls.map(r=>r.sides),[20,8]);
    const consent=event(open,'hero',{event:1,token:'respond'});
    assert.throws(()=>M.decline(open,{...consent,turn:4},no,scene(open)));
    const passed=M.decline(open,consent,no,scene(open));
    assert.equal(passed.world.units.hero.hp,115);assert(!passed.rolls.length);
    Object.assign(q,{decision:'respond',targets:[],trigger:1,revision:open.revision});
    const cast=engine.commit(open,q,engine.quote(open,q),null,no);
    assert.equal(cast.units.hero.hp,120);
    const again={...strike,revision:cast.revision};
    assert.throws(()=>M.attack(cast,again,no,scene(cast)));
    const second=M.attack(cast,{...again,serial:5},hit,scene(cast));
    assert(!second.event.attack.passes&&second.rolls.length===1);
    const crit=M.attack(cast,{...again,serial:5},high,scene(cast));
    assert.equal(crit.event.delta.damage,6);
  },
  boundaries(){
    const w=cast('sanctuary',1,[foe],no,s=>{
      for(const u of Object.values(s.units))u.type='humanoid';
    });
    const [blocked,held]=Saves.apply(w,{id:'hold-person',actor:'hero',rank:3,targets:[foe,'ally']},
      {target:{kind:'creature'},hold:{condition:'paralyzed',type:'humanoid'},seconds:60,dc:15,save:{ability:'wis'}},
      {ids:[foe,'ally'],cover:[0,0]},low,scene(w));
    assert(blocked.negated&&!blocked.sanctuary.passes&&!blocked.save);
    assert(held.conditionId&&C.traits(w,'ally').paralyzed);
    const duel=next(cast('compelled-duel',1,[foe],low,(s,a)=>{
      a.alliesReviewed=true;a.allies=[];s.units.guardian.position=point(6);
    }),foe);
    const leg=event(duel,foe,{kind:'walk',to:point(7),instance:2});
    assert(!M.walk(duel,leg));
    const permit=M.duelMove(duel,leg,high,scene(duel));
    assert(M.walk(permit.world,{...leg,revision:permit.world.revision}));
    const fear=cast('cause-fear',1,[foe],low,s=>{s.units.guardian.position=point(2)});
    assert(!M.walk(fear,{kind:'walk',actor:foe,to:point(1)}));
    assert(M.walk(fear,{kind:'forced',actor:foe,to:point(1)}));
    fear.units.hero.type='undead';
    const link=fear.effects[0];
    fear.effects.push({spell:'protection-from-evil-and-good',caster:'ally',target:foe,rank:1,
      instance:3,concentration:true,start:0,until:600,existing:[{id:link.conditionId,kind:'frightened',
        instance:link.instance,source:'hero',warded:true}]});
    const n=next(fear,foe);
    assert.equal(engine.repeat(n,{revision:n.revision,kind:'repeat-save',actor:foe,turn:2},high)
      .lastRepeat.results[0].save.die.length,2);
    const frost=cast('armor-of-agathys',1,[],no,(s,a)=>{
      s.units.hero.temp=5;s.units.hero.speechTemp=1;
      s.effects.push({target:'hero',spell:'motivational-speech',instance:1});
      a.replaceTemp=true;
    });
    assert(!frost.units.hero.speechTemp&&frost.effects.length===1);
    const off=Links.event(frost,event(frost,'hero',{kind:'suppress',source:frost.effects[0],by:'zone',until:6}),no);
    assert.equal(off.units.hero.temp,0);assert.equal(frost.units.hero.temp,5);
    const hurt=blow(off,foe,'hero').world;
    assert.equal(hurt.units.hero.hp,113);assert.equal(hurt.units.guardian.hp,120);
    const on=Links.advance(hurt,6);
    assert.equal(on.units.hero.temp,5);
    assert.equal(Links.advance(on,3594).units.hero.temp,0);
  }
};
for(const test of process.argv.length>2?process.argv.slice(2):Object.keys(tests)){
  try{tests[test]();console.log('PASS',test)}catch(error){console.error('FAIL',test,error.stack);process.exitCode=1}
}
