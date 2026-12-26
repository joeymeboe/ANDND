// #41.2 / #42.2.4. Only witnessed states from pinned, disposable fixture
// journeys. No device, player saves, unearned travel or network access.
'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const path=require('node:path'),{isDeepStrictEqual:equal}=require('node:util');
const {decoded}=require('./house42-frame.cjs');
const {fixtures}=require('./connected-floor-journeys.cjs');
const travel=require('../game/room-travel.js'),waypoints=require('../game/waypoint-tree.js');
// Exercise the phone's path consumer as well as the reader. In particular a
// raised platform can draw correctly yet be mistaken for another storey.
function verifyWalk(view,key){
 const walk=waypoints.read(view),floor=view.frame.floor;
 assert(walk,key+' unreadable walking map');
 const [dx,dy]=floor.offset??[0,0],world=([x,y,z])=>[x+dx,y+dy,z];
 const start=world(walk.here);
 for(const [address,offer] of walk.targets){
   const path=offer.path.map(i=>walk.points[i]);
   assert.equal(path.at(-1).join(),address,key+' wrong destination');
   const line=travel.timeline(start,path.map(world),floor.joins);
   assert(Number.isFinite(line.total)&&line.total>0,key+' invalid travel duration');
   if(walk.lifts)assert.equal(line.total,path.length,key+' local relief changed cadence');
 }
 return walk.targets.size;
}
const source=n=>require('../campaign/'+n+'.cjs');
const hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
function adapt(f){
 const K=f.R.Characters.house43.creator,party=K.party(K.defaults('fighter'),K.defaults('wizard'));
 return {...f,player(seed){
   const a=f.player(seed,party);
   a.advance=()=>{
    const s=a.s(),who=a.d.member(s,s.play.actor),level=who.level+1;
    a.send(a.find('advance'),{advance:{level,picks:f.R.Characters.house43.level(who,level).picks}});
    assert.equal(a.d.member(a.s(),s.play.actor).level,level);
   };
   return a;
 }};
}
function collect(dm,rooms){
 const visits=new Map,combats=new Map,cache=new Map,starts=new Map;
 let stopAt=Infinity;
 const done=Symbol('sample collected');
 function observe(state){
   const p=state.play,id=p.members[p.actor].place;
   if(!p.ending&&!p.pending&&Object.hasOwn(rooms,id)){
    const bag=p.fight?combats:visits;
    if(!bag.has(id))bag.set(id,state);
   }
   if(p.revision===stopAt)throw done;
   return state;
 }
 const reader={...dm,start(input){
    const key=JSON.stringify(input);
    if(!starts.has(key))starts.set(key,dm.start(input));
    return observe(starts.get(key));
 },choose(s,c){
    assert.equal(c.head,dm.head(s));
    const key=JSON.stringify(c);
    if(!cache.has(key))cache.set(key,dm.choose(s,c));
    return observe(cache.get(key));
 }};
 const blocks=fixtures(reader,adapt);
 // Two routes have unrelated later choices which changed with progression.
 // Exercise only their witnessed prefixes. Fail on ANY unexpected rejection.
 for(const [index,end] of [[0,60],[1],[2],[3],[4],[5,147],[6],[7]]){
   stopAt=end??Infinity;
   try{blocks[index](()=>{});assert.equal(end,undefined)}
   catch(e){if(e!==done)throw e}
 }
 assert.equal(visits.size,Object.keys(rooms).length);
 assert.ok(combats.size>0);
 return {visits,combats,commands:cache.size};
}
function wrap(dm,engine,state){
 const {play,revision,partyBuild:draft}=state.play;
 const snapshot={play,adapter:dm.revision,draft,head:dm.head(state),state,effects:dm.verifiedEffects(state)};
 return engine.wrap(play,{revision,snapshot},{v:1,revision:0,values:{}});
}
function main(){
 const dm=source('dm-house43').open(),rooms=source('mapmaking/v2/release/catalog').current().rooms;
 const pack=source('offline/pack/index').compile(),shell={},bundle=source('offline/runtime/bundle').build();
 const {generation}=pack.manifest,engine=source('offline/sync/engine').bind(dm,generation);
 const desktop=source('room-house43').open(dm),{zeroTier}=source('reply-limits');
 vm.compileFunction(bundle,['globalThis'])(shell);
 const app=shell.HouseRuntime.install(pack.bytes,pack.manifest);
 const counts={room:0,combat:0,orbit:0,walk:0,floor:0,actions:0,destinations:0},variants=[];
 const index=process.argv.includes('--frame-index')?[]:null;
 try{
   const {visits,combats,commands}=collect(dm,rooms);
   console.log('Witnessed',visits.size,'locations,',combats.size,'encounters,',commands,'distinct decisions');
   for(const state of [...combats.values(),...visits.values()]){
     const cp=wrap(dm,engine,state),width=(counts.room+counts.combat)%2?390:320;
     const x=app.resume(JSON.parse(JSON.stringify(cp)),width,{graphics:true,orbit:2,routine:true,rolls:true});
     assert(!x.paused&&!x.pending&&!x.outcome);
     const h=desktop.present(state,{width,orbit:true},zeroTier);
     const compare=desktop.furnished(state,h,{...x,chart:h.chart,frame:h.frame},width,2)??h.frame;
     const key='sample '+(counts.room+counts.combat+1);
     let canLight=false,destinations,presentation;
     if(!state.play.fight && (!x.frame?.floor||!x.frame?.walk)){
       const p=state.play,id=p.members[p.actor].place;
       // Desktop parity alone missed a broken prop that suppressed walking
       // on both clients. A dark room must retain its earned light action.
       assert(dm.unlit(state),key+' missing movement in a lit room');
       const light=dm.scene(state).actions.find(a=>a.op==='illuminate');
       assert(light&&x.actions.some(a=>a.id===light.id),key+' cannot restore light');
       canLight=true;
       variants.push({ordinal:Object.keys(rooms).indexOf(id)+1,actions:x.actions.length,unlit:true,canLight:true,walk:!!x.frame?.walk,floor:!!x.frame?.floor});
     }
     assert(x.frame&&compare,key+' absent frame');
     assert(equal(x.chart,h.chart),key+' different chart');
     if(state.play.fight){
       // Combat sends a live vector frame. Only the desktop has the two
       // encoded fallback views and cache IDs. Match every live field.
       const {views,worldId,floorId,...display}=compare;
       assert.equal(views.length,2);
       assert(x.frame.orbit&&x.frame.floor&&equal(x.frame,{vector:1,...display}),key+' different geometry');
       const map=source('house-board-data').map();
       const grid=source('game-runtime').Square.map(map).get(map.encounter.floor);
       const combat=source('session-desktop40').combatProjection(state.play,dm.scene(state),x,dm.head(state),cp.prefs,grid);
       assert(equal(x.combat,combat),key+' different actors or targets');
     }else{
       presentation=decoded(x.frame);
       assert(equal(presentation,decoded(compare)),key+' different frame');
       if(x.frame.walk){
         destinations=verifyWalk(x,key);
         counts.destinations+=destinations;
       }
     }
     const ids=dm.view(state).actions.map(a=>a.id);
     assert(x.actions.every(a=>ids.includes(a.id)),key+' unoffered input');
     counts.actions+=x.actions.length;
     for(const field of ['orbit','walk','floor'])counts[field]+=Number(!!x.frame[field]);
     if(state.play.fight){assert(x.encounter&&x.combat,key+' absent fight');counts.combat++}
     else counts.room++;
     if(index)index.push(require('../tools/automation_checks/frames.cjs').sample({
       ordinal:Object.keys(rooms).indexOf(state.play.members[state.play.actor].place)+1,
       width,combat:!!state.play.fight,frame:presentation??x.frame,actions:x.actions,
       actors:x.combat,chart:x.chart,canLight,destinations
     }));
   }
   assert.equal(counts.room,Object.keys(rooms).length);
   const report={generation,runtime:hash(bundle),commands,counts,variants};
   if(index)Object.assign(report,{schema:1,samples:index});
   console.log(JSON.stringify(report));
   if(process.argv.includes('--record')){
     const dir=path.join(__dirname,'../private/death-house-offline/r3/2.4');
     fs.mkdirSync(dir,{recursive:true,mode:0o700});
     fs.writeFileSync(path.join(dir,'scenes.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
   }
 }finally{app.close()}
}
if(require.main===module)main();
module.exports={collect,wrap};
