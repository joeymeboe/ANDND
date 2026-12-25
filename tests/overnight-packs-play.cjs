// Disposable host and authoritative paid decisions. No provider or device.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {build}=require('./overnight-packs-compat-fixture.cjs');
const pos=(q,r=0)=>({q,r});
function setup(seed=1,actor='hero',stage=4){
 const fixture=build(seed,{stage}),{bundle,policy,ids,expected}=fixture;
 const pack=require('../campaign/content-packs/compat.cjs').resolve(bundle,policy);
 const base={library:require('./spell-source-join.cjs'),handlers:[require('../campaign/spell-levels/0/fire-bolt.cjs')]};
 const reader=require('../campaign/content-packs/play.cjs').open(pack,{campaign:bundle.campaign,enabled:policy.allowed,base});
 const draft={set:pack.digest,actor,...(stage>=3?{cls:ids.class,skills:['Insight','Medicine']}:{}),
   ...(stage===4?{background:ids.background}:{}),spell:ids.spell};
 const wizard=actor==='hero'?'ally':'hero';
 const unit=(position,hp,team='ally')=>({position,hp,maxHp:hp,ac:13,conditions:[],speed:30,
   place:'pier',type:'humanoid',team});
 const host={active:'hero',con:0,int:3,wounds:6,sceneStamp:'pier.1',classSlots:['hero','ally'],
   ordinary:{[actor]:{cls:'fighter',level:1}},cantrips:{[wizard]:['fire-bolt']},
   learnable:{[wizard]:[ids.spell]},components:{canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],items:[]},
   gates:{[ids.map]:{anchor:'pier',actors:[actor],cells:[pos(0)],at:pos(0),label:'Harbor gate'}},
   units:{[actor]:unit(pos(0),8),[wizard]:unit(pos(1),6),guard:unit(pos(13),15,'enemy')},
   canSwitch:()=>true,canAdvance:(_,id,level)=>id===actor&&level===2,canRest:(_,id)=>id===actor,
   targets:()=>[{id:'guard',target:'Guard'}],
   geometryFor(s,id){
     const entries=Object.entries(s.units).filter(([,u])=>u.place==='pier');
     const cells=entries.map(([,u])=>u.position);
     return {mode:'field',id:'pier',actor:id,stamp:s.sceneStamp,feet:5,cells,
       observers:{[id]:{ids:entries.map(([k])=>k),cells}},permitted:{[id]:[ids.spell,'fire-bolt']},
       rays:cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})))};
   }};
 const game=reader.start(draft,host);
 return {pack,reader,draft,host,game,fixture,ids,expected,wizard};
}
module.exports={setup};

const play='1'.repeat(32),rules='2'.repeat(64);
function stages(){
 for(let stage=1;stage<=4;stage++){
   const {game,pack,reader,ids,host,draft}=setup(42,'hero',stage);
   assert.equal(reader.catalog.entries.length,stage);
   assert.equal(reader.preview(draft).set,pack.digest);
   const snapshot={state:game.initial,revision:0};
   const start=game.view(snapshot,play);
   assert.equal(start.actions.some(row=>row.label==='Harbor gate'),stage>=2);
   assert.equal(start.sheet.cls,stage>=3?ids.class:'fighter');
   assert.equal(start.sheet.background,stage===4?ids.background:undefined);
   const m=game.session.menu(snapshot,play);
   const switcher=m.resolve(m.stamp,m.actions.find(a=>a.label==='Switch character').id);
   const state=game.session.execute(snapshot.state,switcher);
   const choices=game.view({state,revision:1},play).actions.map(a=>a.label);
   assert.deepEqual(choices.slice(0,2),['Ember Spiral · Guard · Slot 1','Fire Bolt · Guard · Cantrip']);
   if(stage<4)assert.throws(()=>reader.start({...draft,background:ids.background},host));
 }
}
function denied(){
 const {pack,reader,draft,host,game,ids,wizard}=setup(73,'ally');
 const open=require('../campaign/content-packs/play.cjs').open;
 const enabled=Object.values(ids),campaign=pack.index.campaign;
 assert.throws(()=>open(structuredClone(pack),{campaign,enabled}));
 assert.throws(()=>open(pack,{campaign:'other',enabled}));
 const empty=open(pack,{campaign,enabled:[]});
 assert.deepEqual(empty.catalog.entries,[]);assert.throws(()=>empty.preview(draft));
 for(const patch of [{cls:'fighter'},{set:'0'.repeat(64)},{skills:['Insight','Insight']},
   {skills:['Arcana','Medicine']},{level:3},{spell:'fire-bolt'},{remaining:7}])
   assert.throws(()=>reader.start({...draft,...patch},host));
 for(const patch of [{learnable:{}},{classSlots:[]},
   {gates:{[ids.map]:{...host.gates[ids.map],at:pos(99)}}}])
   assert.throws(()=>reader.start(draft,{...host,...patch}));
 assert.throws(()=>reader.handlers.find(h=>h.id===ids.spell).spec({rank:2}));
 for(const tamper of [s=>s.units.guard.hidden=true,s=>s.units.guard.position=pos(14),
   s=>s.casters[wizard].grants=[],s=>s.casters[wizard].pools['slot-1'].remaining=0,
   s=>s.casters[wizard].components.canSpeak=false]){
   const state=structuredClone(game.initial);
   tamper(state);
   const before=structuredClone(state);
   assert(!game.view({state,revision:0},play).actions.some(a=>a.label.includes('Ember Spiral')));
   assert.deepEqual(state,before);
 }
}
function journey(seed,actor){
 const {game,pack,expected:e,ids,wizard}=setup(seed,actor);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pack-journey-'));
 let store,writer,snapshot;
 function reopen(){
   store?.close();
   store=require('../campaign/session-journal40.cjs').open(dir);
   const {library,initial,session}=setup(seed,actor).game;
   writer=require('../campaign/spell-journal.cjs').bind({play,store,rules,library,initial,session});
   if(!snapshot)snapshot=writer.start();
   else assert.deepEqual(writer.resume(),snapshot);
 }
 const view=()=>game.view(snapshot,play);
 const status=()=>snapshot.state;
 function choose(label,dice=[]){
   const menu=game.session.menu(snapshot,play);
   const matches=menu.actions.filter(r=>r.label.startsWith(label));
   assert.equal(matches.length,1,label);
   const cmd=menu.resolve(menu.stamp,matches[0].id);
   const {revision}=snapshot;
   let i=0;
   snapshot=writer.submit(revision,String(revision+1).padStart(32,'0'),cmd,sides=>{
     const [size,face]=dice[i++]||[];assert.equal(sides,size);return face;
   });
   assert.equal(i,dice.length);
   assert.throws(()=>game.session.menu(snapshot,play).resolve(menu.stamp,matches[0].id));
 }
 const swap=()=>choose('Switch character');
 function unseen(){
   assert.doesNotMatch(JSON.stringify(view()),/Harbor Mosaic|template|guard\.id|landing|"map"|binding|geometry/);
 }
 try{
   reopen();
   if(view().actor!==wizard)swap();
   unseen();
   const pool=()=>status().casters[wizard].pools['slot-1'].remaining;
   const hp=status().units.guard.hp,slots=pool();
   choose('Ember Spiral');choose('Cancel');assert.equal(pool(),slots);
   choose('Ember Spiral');choose('Confirm · Ember Spiral',[[20,14],...e.spell.rolls.map(n=>[6,n])]);
   assert.equal(pool(),slots-e.spell.slot);assert.equal(status().turn.actions,0);
   assert.equal(hp-status().units.guard.hp,e.spell.damage);
   assert.equal(status().last.events[0].part.type,e.spell.type);
   reopen();swap();unseen();
   assert.equal(view().sheet.cls,ids.class);
   assert.deepEqual(view().sheet.skills.slice(2),e.background.skills);
   assert.equal(view().sheet.max,e.class.baseHp[0]);
   assert.equal(view().sheet.remaining,e.class.uses[0]);
   choose('Harbor gate');assert.deepEqual(view().map.at,e.map.entry);
   assert.equal(view().map.asset,pack.index.entries.find(o=>o.id===ids.map).sha256);
   assert(!view().map.cells.some(p=>String(p)===String(e.map.exit)));
   swap();unseen();swap();reopen();
   for(const [i,dir] of ['east','east','south'].entries()){
     choose('Step '+dir);assert.deepEqual(view().map.at,e.map.route[i]);
   }
   choose('Return · Harbor gate');unseen();
   const t=status().travel[actor];
   assert.deepEqual([t.enter,t.return,t.feet],[e.map.charges.enter,e.map.charges.return,e.map.feet]);
   assert.equal(status().units[actor].place,e.map.anchor);assert.deepEqual(status().units[actor].position,pos(0));
   const second=actor==='ally';
   if(second)choose('Advance');
   const before=view().sheet;
   choose('New Dawn',[[8,e.class.roll]]);
   assert.equal(view().sheet.hp-before.hp,e.class.healed[+second]);
   assert.equal(view().sheet.remaining,before.remaining-1);
   assert(!view().actions.some(a=>a.label.includes('New Dawn')));
   if(!second)choose('Advance');
   assert.equal(view().sheet.max,e.class.baseHp[1]);
   assert.equal(view().sheet.remaining,e.class.uses[1]-1);
   assert(!view().actions.some(a=>a.label.includes('Advance')));
   choose('Short rest');assert.equal(view().sheet.remaining,e.class.uses[1]);
   assert.equal(status().clock,3600);assert.equal(pool(),slots-e.spell.slot);
   reopen();
   console.log(JSON.stringify({actor,steps:snapshot.revision,slotCost:slots-pool(),damage:hp-status().units.guard.hp,
     feet:t.feet,entry:t.enter,return:t.return,level:view().sheet.level,healed:status().lastHeal,restored:view().sheet.remaining}));
 }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
if(require.main===module){
 stages();denied();
 journey(90,'hero');journey(91,'ally');
 console.log('PASS staged content, both seats, host grants, hidden targets, normal confirmation, personal travel and journal replay.');
}
