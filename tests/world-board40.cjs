'use strict';
// In-memory example authored by the current desktop reader. No save, remote
// call, browser, generated traces or player transcript. Failures omit data.
const assert=require('node:assert/strict');
const {Square:S,DMTactics:T}=require('../campaign/game-runtime.cjs');
const {chart}=require('../campaign/room-board40.cjs');
function sight(){
 // Reuse the unchanged public board and legal commands. Keep the selected
 // actor behind its existing wall while the other member can see.
 const map=require('../campaign/square.json'),first=S.create(map,2,'wizard');
 const walk=S.step(map,first,{kind:'walk',cell:{q:0,r:5}});
 const blocked=S.step(map,walk,{kind:'finish'}),solo=S.step(map,blocked,{kind:'wait'});
 const view=s=>S.view(S.map(map),s);
 const {grid,units}=view(blocked);
 assert(units.guardian);
 assert(!grid.sight({units},units.hero,units.guardian).visible);
 assert(grid.sight({units},units.ally,units.guardian).visible);
 assert(!view(solo).units.guardian);
 const read=board=>{
   const head='a'.repeat(64),revision='public',actor=board.selected;
   const saved={revision,battle:{active:true,board},play:{
     actor,at:{[actor]:'board'},play:'offline',writer:'app'}};
   const reader={revision,restore:(s,h)=>s===saved&&head===h?s:null,head:()=>head,
     catalog:()=>({encounter:{map,at:'board'}}),view:()=>({actor,pending:true,head,actions:[]})};
   return chart(reader,saved,head);
 };
 const seen=read(first),limited=read(blocked),alone=read(solo);
 assert.equal(seen.active.facing,S.chart(map,first).active.facing);
 assert.notEqual(seen.active.facing,alone.active.facing);
 assert.notEqual(S.chart(map,blocked).active.facing,alone.active.facing);
 assert.equal(alone.active.facing,S.chart(map,solo).active.facing);
 assert.deepEqual({...limited,revision:alone.revision},alone);
}
let stage='open';
try{
 const dm=require('../campaign/dm-session40.cjs').open(),area=dm.catalog();
 const {map,at}=area.encounter;
 const start=dm.start({play:'b'.repeat(32),seed:37});
 const use=(s,id)=>dm.choose(s,{head:dm.head(s),id});
 const pick=(s,verb)=>use(s,dm.view(s).actions.find(x=>x.verb===verb).id);
 const read=s=>chart(dm,s,dm.head(s));
 assert.equal(read(start),null);
 stage='approach';
 // Reach the supplied encounter through available two-person reader
 // choices only. Keep all route names and identities in memory.
 const queue=[pick(start,'group')],seen=new Set([area.entry]);
 let arrived;
 for(const state of queue){
   if(state.play.at.hero===at){arrived=state;break}
   for(const choice of dm.scene(state).actions){
     if(choice.verb!=='go'||choice.mode==='discovery-required'||seen.has(choice.destination))continue;
     queue.push(use(state,choice.id));seen.add(choice.destination);
   }
 }
 assert(arrived);
 assert.equal(read(arrived),null);
 let charts=0,restores=0;
 function check(s,previous=[]){
   const board=s.battle.board,head=dm.head(s),view=dm.view(s),fresh=chart(dm,s,head);
   const allowed=S.chart(map,board);
   assert(s.battle.active&&view.pending);
   assert(allowed&&fresh);charts++;
   const floor=fresh.floors[0],source=allowed.floors.find(f=>f.id===board.floor);
   assert.deepEqual(Object.keys(fresh).sort(),['active','floor','floors','revision']);
   assert.equal(fresh.revision,board.revision);
   assert.equal(fresh.floor,0);assert.equal(fresh.floors.length,1+previous.length);
   for(const [i,prior] of previous.entries()){
     assert.equal(prior.play.actor,view.actor);
     const before=prior.battle.board,visible=S.chart(map,before);
     assert.notEqual(before.floor,board.floor);
     const {name,cells}=visible.floors.find(f=>f.id===before.floor);
     assert.deepEqual(fresh.floors[i+1],{id:i+1,name,links:[],
       cells:cells.map(c=>({...c,q:c.q-cells[0].q,r:c.r-cells[0].r}))});
   }
   const {grid,units}=S.view(S.map(map),board);
   const sees=units.guardian&&grid.sight({units},units[view.actor],units.guardian).visible;
   assert.deepEqual(fresh.active,{name:board.actors[view.actor].name,q:0,r:0,
     facing:sees?allowed.active.facing:.28*180/Math.PI});
   assert.deepEqual(Object.keys(floor).sort(),['cells','id','links','name']);
   assert.equal(floor.id,0);assert.equal(floor.name,source.name);
   assert.deepEqual(floor.cells,source.cells.map(c=>({...c,q:c.q-allowed.active.q,r:c.r-allowed.active.r})));
   for(const l of floor.links){
     assert.deepEqual(Object.keys(l).sort(),['id','kind','q','r']);
     assert.equal(view.actions.filter(x=>x.id===l.id&&x.verb==='tactic').length,1);
     assert(source.links.some(x=>!x.locked&&x.kind===l.kind&&x.q===l.q+allowed.active.q&&x.r===l.r+allowed.active.r));
   }
   assert.equal(dm.head(s),head);
   return floor.links;
 }
 function restore(s){
   let reads=0;
   const reader={...dm,restore(...args){reads++;return dm.restore(...args)}};
   const head=dm.head(s),fresh=chart(reader,JSON.parse(JSON.stringify(s)),head);
   assert.equal(reads,1);
   assert.deepEqual(fresh,read(s));restores++;
 }
 stage='board';
 const first=pick(arrived,'encounter');
 const initial=check(first);
 assert(initial.length);restore(first);
 const world=require('../campaign/room-session40.cjs').open(dm);
 const projection=s=>assert.deepEqual(world.present(s),{
   head:dm.head(s),actor:s.play.actor,frame:null,chart:read(s)});
 projection(first);
 stage='head and authority';
 assert.equal(chart(dm,first,dm.head(arrived)),null);
 const forged=structuredClone(first);
 forged.battle.board.positions.hero.q++;
 assert.equal(chart(dm,forged,dm.head(first)),null);
 const mismatch=change=>chart({...dm,view:s=>{
   const v=dm.view(s);change(v);return v;
 }},first,dm.head(first));
 const unsafe=initial[0].id,offered=v=>v.actions.find(x=>x.id===unsafe);
 assert.equal(mismatch(v=>v.actor='ally'),null);
 for(const alter of [v=>v.actions.push({...offered(v),id:'d'.repeat(64)}),
    v=>offered(v).id='e'.repeat(64),v=>offered(v).verb='confirm',
    v=>v.actions=v.actions.filter(a=>a.id!==unsafe)]){
   const result=mismatch(alter);
   assert(result&&result.floors[0].links.length<initial.length);
 }
 stage='switch';
 const left=pick(first,'leave');
 assert.equal(read(left),null);
 const ally=pick(pick(left,'switch'),'encounter');
 assert.equal(ally.play.actor,'ally');
 check(ally);restore(ally);
 assert.notEqual(read(ally).active.name,read(first).active.name);
 assert.throws(()=>use(ally,unsafe));
 stage='walk';
 const begin=use(first,unsafe);
 assert(begin.battle.board.walk);assert.equal(check(begin).length,0);
 restore(begin);
 assert.throws(()=>use(begin,unsafe));
 const stopped=pick(begin,'stop'),afterStop=check(stopped);
 assert(afterStop.length);assert.notEqual(afterStop[0].id,unsafe);
 const next=pick(use(stopped,afterStop[0].id),'continue');
 stage='other floor';
 assert.notEqual(next.battle.board.floor,first.battle.board.floor);
 stage='initiative';
 let fight=next;
 for(let step=0;step<4&&!fight.battle.board.battle;step++){
   const v=dm.view(fight);
   const action=v.actions.find(x=>x.verb==='tactic'&&x.label.startsWith('Engage '))||
     v.actions.find(x=>['continue','confirm'].includes(x.verb));
   assert(action);fight=use(fight,action.id);
 }
 const board=fight.battle.board;
 assert(board.battle);
 assert(T.view(map,board,{actor:T.owner(board),play:fight.play.play,revision:board.revision}).choices.length);
 assert.equal(S.chart(map,board),null);assert.equal(read(fight),null);
 restore(fight);projection(fight);
 stage='decision';
 const option=dm.view(fight).actions.find(x=>x.verb==='tactic'&&x.label.startsWith('Withdraw'));
 assert(option);
 const review=use(fight,option.id);
 assert(review.battle.review);assert.equal(read(review),null);
 restore(review);
 const settled=pick(review,'confirm');
 stage='return';
 const back=check(settled,[first]);assert(back.length);
 assert(S.chart(map,settled.battle.board).floors.length>1);
 restore(settled);projection(settled);
 const walk=use(settled,back[0].id);
 const returned=walk.battle.board.walk?pick(walk,'continue'):walk;
 assert.equal(returned.battle.board.floor,first.battle.board.floor);
 assert(check(returned,[settled]).length);projection(returned);restore(returned);
 stage='private history';
 const switched=pick(pick(pick(returned,'leave'),'switch'),'encounter');
 assert.notEqual(switched.play.actor,returned.play.actor);
 assert(S.chart(map,switched.battle.board).floors.length>1);
 check(switched);projection(switched);restore(switched);
 const rejoined=pick(pick(pick(switched,'leave'),'switch'),'encounter');
 assert.equal(rejoined.play.actor,returned.play.actor);
 check(rejoined,[settled]);projection(rejoined);restore(rejoined);
 assert.throws(()=>use(rejoined,back[0].id));
 stage='public sight';
 sight();
 console.log('PASS two actor views, opaque passage IDs, Stop, crossing and return,',charts,'charts and',restores,'cold comparisons with one restore each.');
 console.log('PASS passive prior floors matched personal decisions. No historic pins, actors, destinations or source offsets. Follower withheld and original traveler restored.');
 console.log('PASS inactive board, changed actor, stale head, forged position, stale IDs and four option substitutions withheld. Initiative retains reader actions only.');
 console.log('PASS World pending dispatch for exploration and initiative, both with room frames withheld.');
 console.log('PASS direct facing on personal sight. Public companion-only and unseen charts match apart from revision.');
}catch(e){
 const frames=String(e.stack).match(/(?:world-board40|room-board40)\.cjs:\d+/g)||[];
 console.error('HALT encounter projection',stage,e.name,frames.slice(0,3).join(' '));process.exitCode=1;
}
