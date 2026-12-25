'use strict';
// Disposable survivor branch from production-dm-session40. Compare the
// return against the same approach made alone before the encounter.
const assert=require('node:assert/strict');
const {Characters}=require('../campaign/game-runtime.cjs');
const reader=()=>require('../campaign/dm-session40.cjs').open();
const rooms=require('../campaign/room-session40.cjs');
let stage='approach';
try{
 const dm=reader(),world=rooms.open(dm),area=dm.catalog();
 const start=()=>dm.start({play:'a'.repeat(24),seed:3,partyBuild:Characters.defaults('fighter')});
 const choose=(s,id)=>dm.choose(s,{head:dm.head(s),id});
 const go=(s,route)=>choose(s,dm.scene(s).actions.find(x=>x.verb==='go'&&x.target===route).id);
 let state=start(),solo=start();
 const pick=(verb,ok=()=>true)=>{
   state=choose(state,dm.view(state).actions.find(x=>x.verb===verb&&ok(x)).id);
 };
 // Let the ally lead the original arrival, then give control back to the
 // fighter. Returning through that same door targets the former lead seat.
 pick('group');pick('switch');
 const paths=new Map([[area.entry,[]]]);
 for(const [at,path] of paths)for(const r of area.routes){
   if(r.needs?.length)continue;
   const to=r.from===at?r.to:r.to===at&&r.back?r.from:null;
   if(to&&!paths.has(to))paths.set(to,[...path,r.id]);
 }
 for(const id of paths.get(area.encounter.at)){state=go(state,id);solo=go(solo,id)}
 const route=paths.get(area.encounter.at).at(-1);
 const doorway=()=>dm.scene(state).actions.find(x=>x.verb==='go'&&x.target===route).id;
 const before=world.present(state).frame;
 assert.equal(before.actors[1],before.portals.find(p=>p.choice===doorway()).at);
 pick('switch');
 stage='withdraw';
 pick('encounter');pick('tactic');pick('continue');
 while(state.battle.board.battle){
   const b=state.battle.board,actions=dm.view(state).actions;
   assert(b.revision<100);
   const find=re=>actions.find(x=>re.test(x.label));
   const next=find(/^(Confirm|Pass)/)||(b.actors.ally.dead&&find(/^Withdraw/))||find(/^End/)||actions[0];
   state=choose(state,next.id);
 }
 assert(state.play.lostAlly&&state.battle.board.outcome==='withdrawal');
 pick('tactic',x=>/^Go /.test(x.label));
 if(state.battle.board.walk)pick('continue');
 pick('leave');
 const trail=dm.scene(state).visited.ally;
 function inspect(){
   const v=dm.view(state),scene=dm.scene(state),packet=world.present(state);
   const {frame,chart}=packet;
   assert(!v.grouped&&v.other===null&&v.actor==='hero');
   assert.deepEqual(scene.visited.ally,trail);
   assert.equal(frame.actors[1],null);
   assert(frame.portals.every(p=>p.steps.every(step=>step.actor===0)));
   const known=scene.visited.hero.map(k=>area.places.find(p=>p.id===k).name);
   const {byFloor,...trailView}=chart.trail;
   if(byFloor){
     assert.deepEqual(Object.keys(byFloor).sort(),['here','other']);
     assert([...byFloor.here,...byFloor.other].every(name=>known.includes(name)));
   }
   assert.deepEqual(trailView,{visits:known.slice(-5),
     exits:v.actions.filter(x=>x.verb==='go').map(x=>x.label)});
   return packet;
 }
 stage='leave room';
 const here=inspect().frame;
 const id=doorway();
 assert(here.portals.some(p=>p.choice===id));
 state=choose(state,id);solo=go(solo,route);
 assert.notEqual(state.play.at.hero,area.encounter.at);
 stage='return';
 const away=inspect(),back=dm.scene(state).actions.find(x=>x.verb==='go'&&x.target===route);
 assert(away.frame.portals.some(p=>p.choice===back.id));
 state=choose(state,back.id);solo=go(solo,route);
 assert.equal(state.play.at.hero,area.encounter.at);
 const packet=inspect();
 assert(Number.isInteger(packet.frame.actors[0]));
 assert(packet.frame.portals.some(p=>p.at!==null));
 const visible=({portals,...rest})=>({...rest,portals:portals.map(({choice,...p})=>p)});
 assert.deepEqual(visible(packet.frame),visible(world.present(solo).frame));
 stage='restore';
 const cold=reader(),reopened=cold.restore(JSON.parse(JSON.stringify(state)),dm.head(state));
 assert.deepEqual(rooms.open(cold).present(reopened),packet);
 console.log('PASS survivor withdrawal, room visit and return match solo approaches. No companion token, steps or new visits. Cold World packet identical.');
}catch(e){
 const frames=String(e.stack).match(/world-survivor40\.cjs:\d+/g)||[];
 console.error('HALT survivor projection',stage,e.name,frames[0]||'');process.exitCode=1;
}
