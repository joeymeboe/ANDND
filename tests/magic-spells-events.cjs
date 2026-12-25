'use strict';
// Public synthetic scenes only. Keep the normal resolver in charge of costs,
// interruption windows and dice. Inspect the optional projection afterwards.
const {assert,setup,cold,point}=require('./dm-spell-instant.cjs');
const {site}=require('./dm-spell-ceremony.cjs');
const {scene}=require('./dm-spell-agents.cjs');
const {turn}=require('./spell-levels/3/wall-of-sand.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {derive}=require('../campaign/spell-access.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const timing=require('../game/spell-timing.js');
const {resolve,resolveBoard}=require('../campaign/magic-spells-events.cjs');
const {bind}=require('../campaign/spell-build/bind.cjs');
const counter=require('../campaign/spell-levels/3/counterspell.cjs');
const bolt=require('../campaign/spell-levels/0/fire-bolt.cjs');
const arrow=require('../campaign/spell-levels/2/melfs-acid-arrow.cjs');
const allow=step=>({from:'source',to:step.target==='ally'?'actor':'target'});
const die=n=>n===20?15:3;
const never=()=>assert.fail('Uncommitted step');
function cast(s,q,h){
  const engine=create(library,scene,[h,counter]);
  s.casters.ally={...derive(library,{actor:'ally',level:5,cls:'wizard',mods:{int:3},
    learned:['counterspell'],prepared:['counterspell']}),components:s.casters.ally.components};
  s.turn=timing.start('hero',Object.keys(s.units));
  s.counterOffers={ally:['hero']};
  const quote=engine.quote(s,q);
  assert.deepEqual(resolve(s,cold(s),allow),[]);
  const pending=engine.commit(s,q,quote,null,never);
  assert(pending.interrupt);
  assert.deepEqual(resolve(s,pending,allow),[]);
  const commands=engine.offers(pending);
  const stopped=engine.respond(pending,commands.find(o=>o.kind==='counter'),never);
  assert(stopped.last.countered);
  assert.deepEqual(resolve(pending,stopped,allow),[]);
  const pass=commands.find(o=>o.kind==='pass');
  const out=engine.respond(pending,pass,die);
  const saved=cold([pending,out]);
  assert.deepEqual(resolve(pending,out),[]);
  assert.deepEqual(resolve(pending,out,()=>null),[]);
  assert.deepEqual(resolve(pending,out,()=>({from:'secret',to:'actor'})),[]);
  assert.deepEqual(resolve(out,cold(out),allow),[]);
  const cues=resolve(pending,out,allow);
  assert.doesNotMatch(JSON.stringify(cues),/actorId|instance|decision|guardian|rolls|rank|spell|hero|ally|revision/);
  assert.deepEqual(cold([pending,out]),saved);
  return {pending,out,cues};
}
function fire(){
  const {s,q}=setup(bolt,'hero',0,'board');
  q.targets=['guardian'];q.mode='cantrip';
  const {pending,out,cues}=cast(s,q,bolt);
  assert.deepEqual(cues,[{kind:'missile',material:'fire',phase:'hit',from:'source',to:'target',count:1}]);
  // A hit is determined by the attack even when the target is immune.
  const immune=cold(out);immune.units.guardian.hp=pending.units.guardian.hp;
  assert.deepEqual(resolve(pending,immune,allow),cues);
  const miss=cold(out);miss.last.events=[{id:'guardian',attack:{passes:false}}];
  assert.equal(resolve(pending,miss,allow)[0].phase,'miss');
  console.log('Fire Bolt   skip 0, interrupt 0, counter 0, pass 1 hit, equal HP still hit, missed attack miss');
}
function darts(){
  const id='magic-missile';
  const [h]=bind(library,[id],new Map([[id,{lookup:s=>s.offers}]]));
  const {s,q}=setup(h,'hero',2,'room');
  Object.assign(q,{decision:'pick',targets:['guardian','guardian','ally','guardian']});
  s.turnNo=1;
  s.offers={pick:{actor:q.actor,turn:s.turnNo,stamp:s.sceneStamp,revision:s.revision,reviewed:true,
    rank:q.rank,spell:id,place:'room',subjects:q.targets}};
  const {pending,out,cues}=cast(s,q,h);
  assert.deepEqual(cues.map(c=>[c.to,c.count,c.phase]),[['target',2,'hit'],['actor',1,'hit'],['target',1,'hit']]);
  const protectedSeat=cold(out);
  protectedSeat.last.events[1]={id:'ally',n:1,blocked:true};
  assert.equal(resolve(pending,protectedSeat,allow)[1].phase,'block');
  const onlyVisible=step=>step.target==='guardian'?allow(step):null;
  const visible=resolve(pending,out,onlyVisible);
  assert.equal(visible.length,1);assert.equal(visible[0].count,3);
  assert.deepEqual(resolve(pending,protectedSeat,onlyVisible),visible);
  console.log('Missile     skip 0, interrupt 0, counter 0, pass 2+1+1 in order, shield block, hidden variant identical');
}
function acid(){
  const {s,q,a,actor,other}=site(arrow,'hero',3,'board');
  q.targets=[other];s.turnNo=1;s.units[other].instance=71;
  Object.assign(a,{target:other,nextTargetTurn:2});
  const {out,cues}=cast(s,q,arrow);
  assert.deepEqual(cues.map(x=>[x.kind,x.material,x.phase]),[['missile','acid','hit']]);
  const next=turn(out,other);
  assert.deepEqual(resolve(out,next,allow),[]);
  const e={actor:other,caster:actor,instance:out.last.local.instance,kind:'end-turn',resolved:true,
    turn:next.turnNo,reviewed:true,stamp:next.sceneStamp,revision:next.revision};
  const end=arrow.endTurn(next,e,()=>2);
  const late=resolve(next,end,k=>{
    assert.equal(k.instance,e.instance);assert.equal(k.mode,'delayed');assert.equal(k.rank,3);
    return allow(k);
  });
  assert.deepEqual(late.map(x=>[x.kind,x.material,x.phase]),[['splash','acid','hit']]);
  assert.deepEqual(resolve(end,turn(end,actor),allow),[]);
  console.log('Acid Arrow  skip 0, interrupt 0, counter 0, pass 1 hit, advance 0, delayed 1 splash, resume 0');
}
function native(){
  const {Characters:C,Tactics:T}=require('../campaign/game-runtime.cjs');
  const b=T.create({actors:{hero:C.create(C.defaults('wizard'))},members:['hero'],seed:2026},'yard');
  b.active='hero';b.pending=null;b.units.hero.action=true;
  const next=(s,intent)=>T.step(s,'hero',intent);
  const aim={kind:'aim',aim:{action:'magic-missile',slot:2,targets:['wolf','wolf2']}};
  const pending=next(b,aim),cancel={kind:'cancel'},confirm={kind:'confirm'};
  assert.deepEqual(resolveBoard(b,pending,aim,allow),[]);
  assert.deepEqual(resolveBoard(pending,next(pending,cancel),cancel,allow),[]);
  const paid=next(pending,confirm);
  const cues=resolveBoard(pending,paid,confirm,step=>({from:'actor',to:step.target==='wolf'?'source':'target'}));
  assert.deepEqual(cues.map(c=>[c.to,c.count]),[['source',1],['target',3]]);
  assert.deepEqual(resolveBoard(b,paid,confirm,allow),[]);
  const act={kind:'act',aim:{action:'fire-bolt',target:'wolf',slot:0}},hit=next(b,act);
  const [bolt]=resolveBoard(b,hit,act,allow);
  assert.equal(bolt.phase,hit.units.wolf.hp<b.units.wolf.hp?'hit':'miss');
  console.log('Tactics     aim 0, cancel 0, confirm 1+3, nonadjacent 0, direct Fire Bolt',bolt.phase);
}
function rays(){
  const {Characters:C,Tactics:T}=require('../campaign/game-runtime.cjs');
  const draft=C.defaults('wizard');
  draft.prepared[draft.prepared.indexOf('shield')]='scorching-ray';
  const b=T.create({actors:{hero:C.create(draft)},members:['hero'],seed:2026},'yard');
  b.active='hero';b.pending=null;b.units.hero.action=true;
  const aim={action:'scorching-ray',slot:2,targets:['wolf']},act={kind:'act',aim};
  const after=T.step(b,'hero',act);
  const [volley]=resolveBoard(b,after,act,step=>{
    assert.equal(step.target,'wolf');return {from:'actor',to:'target'};
  });
  assert.deepEqual(volley,{kind:'ray',material:'fire',phase:'cast',from:'actor',to:'target',count:3});
  const pair={kind:'act',aim:{action:'longstrider',slot:2,targets:['hero','ally']}};
  const src={...b,units:{...b.units,ally:{}}};
  const dst={...after,castId:'longstrider'};
  assert.deepEqual(resolveBoard(src,dst,pair,allow).map(c=>c.to),['target','actor']);
  assert.equal(resolveBoard(src,dst,pair,k=>k.target==='hero'?allow(k):null).length,1);
  console.log('Scorching Ray 3 launches, synthetic pair preserved, hidden second anchor removed');
}
function variants(){
  function run(id,prep,draw){
    const [h]=bind(library,[id],new Map([[id,{lookup:s=>s.offers}]]));
    const {s,q}=setup(h,'hero',2,'room');
    q.decision='pick';s.turnNo=1;
    for(const u of Object.values(s.units))Object.assign(u,{ac:14,saves:{dex:0,con:0}});
    const a={actor:q.actor,stamp:s.sceneStamp,revision:s.revision,reviewed:true,
      rank:q.rank,spell:id,place:'room',subjects:q.targets};
    s.offers={pick:a};
    prep(s,a);
    const engine=create(library,scene,[h]),quote=engine.quote(s,q);
    const next=engine.commit(s,q,quote,null,draw);
    return {s,next,cues:resolve(s,next,allow)};
  }
  const orb=run('chromatic-orb',(s,a)=>{
    a.damageType='cold';
    s.casters.hero.components.items.push({id:'gem',owner:'hero',type:'diamond',copper:5000,quantity:1});
    s.units.ally.immune=['cold'];
  },die);
  assert.equal(orb.s.units.ally.hp,orb.next.units.ally.hp);
  assert.deepEqual(orb.cues.map(c=>[c.material,c.phase]),[['ice','hit']]);
  const ice=run('ice-knife',(s,a)=>{
    a.complete=true;
    Object.assign(s.units.guardian,{hidden:true,position:point(6)});
  },n=>n===20?1:2);
  assert.deepEqual(ice.cues.map(c=>[c.kind,c.phase]),[['missile','miss'],['burst','hit']]);
  const noRows=cold(ice.next);
  noRows.last.events=noRows.last.events.filter(e=>!e.burst);
  assert.deepEqual(resolve(ice.s,noRows,allow),ice.cues);
  assert.deepEqual(resolve(ice.s,ice.next,e=>e.mode==='burst'?null:allow(e)),ice.cues.slice(0,1));
  const stamp='a'.repeat(64),events=[...orb.cues,...ice.cues].map((c,i)=>({...c,id:String(i).padStart(16,'0')}));
  assert(require('../game/magic-draw.js').valid({v:1,stamp,events,active:[]},stamp));
  console.log('Variants    cold orb immune hit, ice miss then independently approved burst, suppressed rows identical, v1 valid');
}
for(const [name,test] of Object.entries({fire,darts,acid,native,variants,rays}))
  if(process.argv.length===2||process.argv.includes(name))test();
