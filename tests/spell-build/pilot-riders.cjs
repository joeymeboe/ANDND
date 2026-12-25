'use strict';
// Disposable 2014 reader. Limit execution to the eight new handlers.
const {assert,setup,view,cold,point}=require('../dm-spell-instant.cjs');
const library=require('../spell-source-join.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {bind}=require('../../campaign/spell-build/bind.cjs');
const {definitions,build}=require('../../campaign/spell-build/pilot/riders.cjs');
const T=require('../../game/spell-timing.js');
const C=require('../../campaign/spell-engine/conditions.cjs');
const ids=definitions.map(d=>d.id),lookup=(s,k)=>s.offers[k];
const handlers=bind(library,ids,new Map(ids.map(id=>[id,{lookup}])));
const scene=s=>({...view(s),id:'room'});
const engine=create(library,scene,handlers);
const low=n=>n===20?1:2,high=n=>n===20?20:2,none=()=>assert.fail('unexpected roll');
const foe='guardian',pc='hero';
const row=id=>handlers.find(h=>h.id===id);
const event=(s,actor=pc,fields={})=>({actor,caster:pc,instance:2,revision:s.revision,
  stamp:s.sceneStamp,verified:true,...fields});
function next(s,k){
  return {...cold(s),turn:T.next(s.turn,k),turnNo:s.turnNo+1,revision:s.revision+1};
}
function cast(id,rank,targets=[],draw=none,prepare=()=>{}){
  const h=row(id),{s,q}=setup(h,pc,rank);
  Object.assign(s,{turnNo:1,turn:T.start(pc,Object.keys(s.units)),areas:{}});
  for(const u of Object.values(s.units))Object.assign(u,{size:'medium',scores:{str:10,wis:10},
    saves:{wis:0,con:0,str:0,dex:0}});
  s.units[foe].position=point(1);
  Object.assign(q,{targets,decision:'pick',mode:rank?'slot':'cantrip'});
  const a={actor:pc,rank,spell:id,revision:s.revision,reviewed:true,place:'room',stamp:s.sceneStamp,subjects:targets};
  s.offers={hero:{pick:a}};
  prepare(s,q,a);
  const quote=engine.quote(s,q),copy=cold(s);
  assert(!JSON.stringify(quote).includes('public-room'));
  const n=engine.commit(s,q,cold(quote),null,draw);
  assert.deepEqual(s,copy);
  if(rank)assert.equal(n.casters.hero.pools['slot-'+rank].remaining,s.casters.hero.pools['slot-'+rank].remaining-1);
  assert.equal(n.last.local.id,id);
  return {s:cold(n),h};
}
function armed(id,rank,prepare,fields={}){
  const {s,h}=cast(id,rank,[],none,prepare);
  assert.equal(s.turn.bonus,false);
  const e=event(s,pc,{weaponAttack:true,hit:true,melee:true,magical:false,critical:false,
    target:foe,parts:[{type:'slashing',sum:4}],...fields});
  assert(!h.eligible(s,{...e,hit:false}));
  assert(h.eligible(s,e));
  const n=h.strike(s,e,low,scene(s));
  assert(!h.eligible(n,e));
  return {s:n,h};
}
function tick(s,h){
  const n=next(s,foe);
  return h.start(n,event(n,foe,{turnNo:n.turnNo,phase:'start'}),low,scene(n));
}
function verify(){
  assert.equal(handlers.length,8);
  assert.throws(()=>build({...definitions[0],sides:20},lookup));
  {
    const {s,h}=armed('ensnaring-strike',2,s=>s.units[foe].size='large');
    assert.equal(s.lastRider.result.save.die.length,2);
    assert.equal(C.traits(s,foe).canMove,false);
    const n=tick(s,h);
    assert.equal(n.units[foe].hp,112);
    assert.throws(()=>h.start(n,event(n,foe,{phase:'start',turnNo:n.turnNo}),none,scene(n)));
    const free=h.act(n,event(n,foe,{kind:'free'}),high,scene(n));
    assert.equal(free.turn.actions,0);assert(C.traits(free,foe).canMove);
  }
  {
    const {s}=armed('hail-of-thorns',7,s=>{
      s.units[foe].position=point(2);
      Object.assign(s.units.ally,{position:point(3),hidden:true});
      s.units.ally.saves.dex=30;
    },{complete:true,melee:false});
    assert.equal(s.units[foe].hp,104);assert.equal(s.units.ally.hp,114);
    assert.equal(s.lastRider.rolls.filter(x=>x.sides===10).length,6);
    assert.equal(s.effects.length,0);
  }
  {
    const {s}=cast('hellish-rebuke',2,[foe],high,(s,q,a)=>{
      s.turn=T.trigger(T.next(s.turn,foe),pc,1,q.rank);
      q.trigger=1;s.offeredReactions=[q.id];
      a.damage={target:pc,source:'ally',amount:4,event:1};
      assert.throws(()=>engine.quote(s,q));
      a.damage.source=foe;
    });
    assert.equal(s.units[foe].hp,117);assert.equal(s.turn.reactions.hero,false);
    assert.equal(s.turn.actions,1);
  }
  {
    const {s,h}=armed('searing-smite',2,s=>s.units.ally.position=point(2),{critical:true});
    assert.equal(s.units[foe].hp,108);
    const n=next(tick(s,h),'ally');
    assert.equal(n.units[foe].hp,106);
    const done=h.act(n,event(n,'ally',{kind:'douse',touch:true}),none,scene(n));
    assert.equal(done.turn.actions,0);assert(!h.active(done,pc));
  }
  {
    const {s}=armed('thunderous-smite',2,undefined,{pathsReviewed:true,orderReviewed:true,
      paths:{guardian:[point(2),point(3)]}});
    assert.equal(s.units[foe].hp,112);assert.equal(s.units[foe].position.q,3);
    assert(C.list(s,foe).some(c=>c.kind==='prone'));assert.equal(s.lastRider.result.sound.feet,300);
  }
  {
    const {s,h}=armed('wrathful-smite',1);
    assert(!h.permits(s,foe,point(0)));assert(h.permits(s,foe,point(2)));
    const n=next(s,foe);
    const done=h.act(n,event(n,foe,{kind:'resolve',fearInSight:true}),high,scene(n));
    assert.equal(done.lastRider.result.test.die.length,2);assert(!C.traits(done,foe).frightened);
  }
  {
    const {s,h}=cast('witch-bolt',3,[foe],n=>n===20?16:2);
    assert.equal(s.units[foe].hp,114);
    const n=next(next(s,foe),pc),e=event(n,pc,{kind:'sustain',target:foe});
    const result=h.act(n,e,low,scene(n));
    assert.equal(result.units[foe].hp,112);assert.deepEqual(result.casters,n.casters);
    assert.equal(result.turn.actions,0);assert.throws(()=>h.act(result,e,none,scene(result)));
    const blocked={...result,blocked:true};
    const lost=h.afterStep(blocked,event(blocked,pc,{kind:'geometry'}),none,scene(blocked));
    assert(!h.active(lost,pc));
  }
  verifyFlame();
  console.log('PASS 8 private rider bindings, earned casts, hit/save/action continuations and refusals');
}
function verifyFlame(){
  const {s,h}=cast('produce-flame',0,[],none,s=>s.turn.actions=2);
  assert.equal(h.light(s,pc).bright,10);
  const throwAt=(state,draw)=>h.act(state,event(state,pc,{kind:'hurl',target:foe}),draw,scene(state));
  assert.equal(s.turn.actions,1);
  assert.throws(()=>throwAt(s,none),/Unavailable spell ruling/);
  const thrown=throwAt(next(next(s,foe),pc),high);
  assert.equal(thrown.units[foe].hp,108);assert.equal(h.light(thrown,pc),null);
  assert.equal(thrown.turn.actions,0);
  const immediate=cast('produce-flame',0,[foe],low).s;
  assert.equal(immediate.last.events[0].attack.passes,false);
  assert.equal(h.light(immediate,pc),null);
}
if(require.main===module)verify();
module.exports={verify,verifyFlame};
