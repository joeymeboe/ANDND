'use strict';
// Shared B2 host probes. One earned path per ID. Scenes remain synthetic.
const assert=require('node:assert/strict');
const {load}=require('../../spell-world/pilot.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {one}=require('../../dm-spell-current.cjs');
const {cold,confirm,seats}=require('../../dm-spell-upper.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {advance}=require('../../../campaign/spell-support.cjs');
const focus=require('../../../campaign/spell-focus.cjs');
const {damage}=require('../../../campaign/spell-engine/rolls.cjs');
const {resistances}=require('../../../campaign/spell-engine/conditions.cjs');
const {field}=require('../../../campaign/spell-world/targets.cjs');
const {step}=require('../../../campaign/spell-world/movement.cjs');
const {next}=require('../../../game/spell-timing.js');
const life=require('../../../campaign/spell-levels/4/aura-of-life.cjs');
const refreshed=require('../../../evidence/production/spells/1.8/r8/worklist.json');
const p=(q,r=0,z=0)=>({q,r,z});
const cells=Array.from({length:11},(_,i)=>p(i-1));
const links=cells.flatMap((from,i)=>[cells[i-1],cells[i+1]].filter(Boolean).map(to=>
  ({from,to,feet:5,walk:true,spread:true})));
const geometry={cells,links};
// Observer-unknown units still matter for an aura. A blocked path to one
// square differs from clear but invisible, and sight alone never gates it.
function scene(s){
  const entities=Object.entries(s.units).map(([id,u])=>({id,team:u.team??'ally',kind:u.kind??'creature',position:u.position}));
  const rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:false,clear:s.block!==to.q,
    cover:s.block===to.q?null:0})));
  return field({id:'measured',revision:s.revision,feet:5,entities,cells,rays,observers:{hero:{ids:['hero'],cells}}});
}
function fieldState(after){
  const s=cold(after);
  s.turnNo=4;s.areas={};
  for(const [id,q] of Object.entries({hero:0,ally:6,guardian:7})){
    Object.assign(s.units[id],{position:p(q),living:true,team:id==='guardian'?'enemy':'ally',
      remaining:30,saves:{dex:0,wis:0,con:0}});
  }
  return s;
}
function each(rule,seconds,run){
  const {id,level}=rule,base=one(id),r8=refreshed.spells.find(row=>row.id===id);
  assert.equal(base.batch,r8.batch);assert.deepEqual(base.castRanks,r8.castRanks);
  assert.equal(refreshed.edition,library.edition);
  let n=0;
  const cases=[];
  for(const actor of seats){
    const {caster,record}=earned(actor,id);
    const hands=id==='antilife-shell'?1:0;
    caster.components={canSpeak:true,armorProficient:true,freeHands:hands,focusTypes:[],items:[]};
    for(const rank of base.castRanks)for(const mode of ['board','room','field']){
      const {state,scene:forActor,other,choice}=load(actor,mode,false);
      state.casters[actor]=cold(caster);
      const engine=create(library,forActor,[rule]),q={...choice,id,rank,targets:[]};
      const after=confirm({state,q,other,engine});
      assert.deepEqual(after.effects,[{spell:id,caster:actor,target:actor,rank,instance:2,
        concentration:true,start:0,until:seconds}]);
      assert.deepEqual(after.last.local,{id,instance:2});
      assert.deepEqual(after.last.rolls,[]);assert.equal(after.turn.actions,0);
      assert(rule.covers(after,forActor(after,actor),actor));
      const suppressed=cold(after);suppressed.effects[0].suppressed=true;
      assert.equal(rule.sources(suppressed).length,0);
      assert.equal(focus.current(suppressed,actor).instance,2);
      const released=focus.resolve(after,{actor,reason:'release',revision:2,instance:2});
      assert.deepEqual(rule.sources(released),[]);
      const expiring=cold(after);
      advance(expiring,seconds-1);assert.equal(rule.sources(expiring).length,1);
      advance(expiring,1);assert.deepEqual(expiring.effects,[]);
      if(mode==='field'&&rank===level){
        for(const wrong of [{decision:'cast'},{condition:'curse'},{targets:[actor]},{targets:[other]},
          {rank:level-1},{point:p(0)}])assert.throws(()=>engine.quote(state,{...q,...wrong}));
        const approval=engine.quote(state,q);
        for(const change of [s=>s.casters[actor].components.canSpeak=false,s=>s.casters[actor].grants=[],
          s=>s.units[actor].position=p(4,5),s=>s.casters[actor].pools['slot-'+rank].remaining=0,
          ...(hands?[s=>s.casters[actor].components.freeHands=0]:[])]){
          const changed=cold(state);change(changed);const before=cold(changed);
          assert.throws(()=>engine.commit(changed,q,approval,null));
          assert.deepEqual(changed,before);
        }
        if(actor==='hero')run(fieldState(after));
      }
      const pool='slot-'+rank;
      cases.push({id,actor,mode,rank,grant:record.ref,pool,
        before:state.casters[actor].pools[pool].remaining,after:after.casters[actor].pools[pool].remaining,
        actions:after.turn.actions,rolls:after.last.rolls,source:after.effects[0]});
      n++;
    }
  }
  if(process.argv.includes('--cases'))console.log(JSON.stringify(cases));
  return n;
}
function boundaries(rule,s,friendly=false){
  const a=s.units.ally;
  assert(rule.covers(s,scene(s),'ally'));
  const stale=scene(s);
  a.position=p(8);
  assert(!rule.covers(s,scene(s),'ally'));
  assert.throws(()=>rule.covers(s,stale,'ally'));
  s.units.hero.position=p(2);
  assert(rule.covers(s,scene(s),'ally'));
  s.block=8;assert(!rule.covers(s,scene(s),'ally'));delete s.block;
  a.place='elsewhere';
  const filtered=scene(s);
  filtered.entities=filtered.entities.filter(e=>e.id!=='ally');
  assert(!rule.covers(s,filtered,'ally'));delete a.place;
  a.team='neutral';assert.equal(rule.covers(s,scene(s),'ally'),!friendly);
  a.team='enemy';assert(!rule.covers(s,scene(s),'ally'));
  a.team='ally';a.kind='object';assert(!rule.covers(s,scene(s),'ally'));delete a.kind;
  s.units.hero.position=p(0);a.position=p(6);
}
function hit(rule,s,type){
  const resist=[...resistances(s,'ally'),...rule.resist(s,scene(s),'ally')];
  return damage({...s.units.ally,resist},[{type,sum:11}]).damage;
}
function run(s){
  boundaries(life,s);
  assert.equal(hit(life,s,'necrotic'),5);assert.equal(hit(life,s,'poison'),11);
  assert(life.prevents(s,scene(s),'ally','maximum-hp-loss'));
  assert(!life.prevents(s,scene(s),'ally','ability-loss'));
  const dying=s.units.ally;
  Object.assign(dying,{hp:0,deathSaves:{success:1,failure:2}});
  function start(state,change={}){
    const event={revision:state.revision,subject:'ally',kind:'start',turnNo:5};
    const {world}=step(state,geometry,event);
    world.turn=next(state.turn,'ally');
    Object.assign(world.units.ally,change);
    return life.turnStart(state,world,scene(world));
  }
  const saved=start(s);
  assert.equal(saved.units.ally.hp,1);assert.equal(dying.hp,0);
  assert.deepEqual(saved.units.ally.deathSaves,{success:0,failure:0});
  assert.deepEqual(saved,start(cold(s)));
  assert.throws(()=>start(saved));
  assert.throws(()=>life.turnStart(s,saved,scene(saved)));
  for(const diff of [{living:false},{type:'undead'},{type:'construct'},{dead:true},{team:'enemy'},
    {position:p(8)},{hp:4},{noHealing:true}])assert.equal(start(s,diff).units.ally.hp,diff.hp??0);
  assert.throws(()=>start(s,{living:null}));
}
module.exports={each,boundaries,hit,scene,p,geometry,cold};
if(require.main===module)console.log('PASS Aura of Life',each(life,600,run),'paid casts, necrotic damage, HP maximum and living turn start.');
