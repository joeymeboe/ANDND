// Read the older tactical format from canonical House initiative, public test
// geometry and disposable profiles. No private maps or granted game levels.
'use strict';
const assert=require('node:assert/strict');
const {Characters:C}=require('../../campaign/game-runtime.cjs');
const {start}=require('../../campaign/dm-house-events43.cjs');
const Battle=require('../../campaign/dm-house-battle43.cjs');
const K=C.creator2;
const {cold}=require('./knowledge.cjs'),{setup}=require('./cast.cjs'),{p}=require('./scenes.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const bridge=require('../../campaign/spell-world/encounter.cjs');
const ray=require('../../campaign/spell-levels/2/scorching-ray.cjs');
const nobody=()=>assert.fail('unreviewed draw');
const partyBuild=K.party(K.defaults('wizard'),{...K.defaults('wizard'),name:'Echo'});
const seats=['hero','ally'],foes=['guardian','shade'];
const positions={hero:p(2,5),ally:p(3,5),guardian:p(3,1),shade:p(2,1)};
function origin(actor,mode){
  if(mode==='board'){
    // Preserve the historical projection contract without starting a second game.
    const frame=origin(actor,'room');
    const map={id:'yard',revision:1,measurement:5,height:v=>v.z*5};
    const units=Object.fromEntries(Object.entries(frame.units).map(([id,u])=>
      [id,{id,...u.position,hp:u.hp,profile:{ac:u.ac??12},action:id===frame.actor}]));
    const battle={active:frame.actor,tactical:true,map:map.id,mapVersion:map.revision,round:frame.round,units};
    assert.equal(battle.active,actor);
    assert.throws(()=>bridge.board({...battle,mapVersion:0},map));
    const snapshot=bridge.board(battle,map);
    assert.throws(()=>bridge.board({...battle,pending:{kind:'tie'}},map));
    return snapshot;
  }
  const state=start({inventory:{entry:'room'}},{partyBuild,play:'b'.repeat(32),seed:actor==='hero'?9:3});
  state.actor=actor;
  const pos=k=>['upper',positions[k].q,positions[k].r];
  for(const k of seats)state.members[k].position=pos(k);
  const f=state.fight={party:seats,place:'room',hp:[50,50],origins:foes.map(pos)};
  Battle.create(state,f,{dex:2});
  const ids=foes.map(id=>({id,ac:14}));
  const anchor=(place,[floor,q,r])=>place==='room'&&floor==='upper'?p(q,r):null;
  const frame=bridge.room(state,ids,anchor);
  assert.throws(()=>bridge.room(state,ids,()=>null));
  f.origins[0]=null;assert.throws(()=>bridge.room(state,ids,anchor));
  return frame;
}
function build(mode,actor,rank){
  const {state:s,geometry:g}=setup(mode,actor);
  const profile=derive(library,{actor,cls:'wizard',level:13,mods:{int:3},learned:[ray.id],prepared:[ray.id]});
  profile.components={canSpeak:true,armorProficient:true,freeHands:1,items:[],focusTypes:[]};
  s.casters[actor]=profile;
  const frame=origin(actor,mode);
  s.units.shade=cold(s.units.guardian);
  for(const [k,v] of Object.entries(frame.units)){
    assert.deepEqual(v.position,positions[k]);
    Object.assign(s.units[k],{hp:v.hp,maxHp:v.hp,position:{...v.position},ac:v.ac??12});
  }
  for(const seat of seats)g.observers[seat].ids.push('shade');
  if(mode==='room'){
    g.cells.push(positions.shade);
    g.rays.push({from:s.units[actor].position,to:positions.shade,clear:true,visible:true,cover:0});
  }
  const initial=bridge.attach(s,frame);
  const handlers=[ray];
  const targets=Array.from({length:rank+1},(_,i)=>foes[i%2]);
  const q={schema:1,revision:s.revision,id:ray.id,actor,mode:'slot',rank,provider:'class',trigger:null,targets};
  const options={library,geometryFor:()=>g,handlers,candidates:()=>[
    {choice:{...q,targets:targets.slice(1)},target:'Wrong count'},
    {choice:q,target:'Guardian and Shade'}]};
  const reader=bridge.createReader(options);
  return {initial,g,reader,options,targets,frame};
}
function run(mode,actor,rank){
  const {initial,g,reader,options,targets}=build(mode,actor,rank);
  const journal=segment(library,null,initial,options.handlers,reader);
  let rejectedDraws=0;
  const refused=()=>{rejectedDraws++;return 1};
  let history=journal.begin();
  const menu=()=>reader.menu({revision:history.events.length,state:history.state},'public');
  const take=(verb,roll=nobody)=>{
    const v=menu(),a=v.actions.find(x=>x.verb===verb);
    assert(a);const cmd=v.resolve(v.stamp,a.id);
    const rec=journal.append(history,cmd,roll);
    history=cold(rec);
    assert.deepEqual(journal.restore(history),rec.state);
    return cmd;
  };
  assert.equal(menu().actions.length,1);
  const original=cold(initial),choice=take('ability');
  take('cancel');
  assert.deepEqual(history.state,original);
  take('ability');
  const prompt=menu(),commit=prompt.resolve(prompt.stamp,prompt.actions.find(x=>x.verb==='confirm').id);
  const stale=cold(history.state);stale.encounter.units.shade.position.q++;
  assert.throws(()=>reader.execute(stale,commit,nobody),/stale encounter/);
  if(mode==='room'){
    const last=g.rays.pop();
    assert.throws(()=>reader.execute(history.state,commit,refused));
    g.rays.push(last);
  }else{
    const blocked=cold(history.state);
    blocked.units.shade.position=blocked.encounter.units.shade.position=p(0,3);
    assert.throws(()=>reader.execute(blocked,commit,refused));
  }
  assert.equal(rejectedDraws,0);
  assert.deepEqual(history.state.casters,original.casters);
  const hand=targets.flatMap((k,i)=>i?[[20,15],[6,3],[6,2]]:[[20,1]]);
  const cast=take('confirm',(d,i)=>{assert.equal(d,hand[i][0]);return hand[i][1]});
  const out=history.state,delta=bridge.changes(out);
  assert.throws(()=>journal.append(history,cast,nobody));assert.throws(()=>reader.execute(out,choice,nobody));
  const hp=rank===2?[45,45]:[35,30];
  assert.deepEqual(mode==='board'?foes.map(k=>delta.hp[k]):delta.hp,hp);
  assert.deepEqual(foes.map(k=>out.units[k].hp),hp);
  assert.deepEqual(out.last.events.map(e=>e.id),targets);
  assert.deepEqual(out.last.rolls.map(r=>[r.sides,r.value]),hand);
  assert.equal(out.last.events[0].attack.passes,false);
  const expected=bridge.slots(initial,actor);expected[rank-1]--;
  assert.deepEqual(delta.slots,expected);assert.deepEqual(bridge.slots(out,actor),expected);
  assert.equal(out.turn.actions,0);assert(mode==='board'?!delta.action:delta.used);
  for(const [id,u] of Object.entries(out.units))assert.deepEqual(u.position,positions[id]);
  assert.deepEqual(initial,original);
  return {actor,rank,positions,hp,slots:expected,actions:0,draws:hand.length,
    duplicate:'refused',moved:'refused',invalidRoute:'refused',restored:true};
}
if(require.main===module){
  const rows=[];
  for(const actor of seats)for(const rank of [2,7]){
    const board=run('board',actor,rank),room=run('room',actor,rank);
    assert.deepEqual(board,room);rows.push({board,room});
  }
  console.log(JSON.stringify(rows,null,2));
}
module.exports={build,run};
