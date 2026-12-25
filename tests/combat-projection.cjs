'use strict';
const SharedBoard=require('./class-board54.cjs');
// Public tactical fixture and a grouped encounter. No saved campaign or device.
const assert=require('node:assert/strict');
const {Square:S,Characters:{creator2:K},createTactics,DMLink:L}=require('../campaign/game-runtime.cjs');
const {combatProjection}=require('../campaign/session-desktop40.cjs');
const {project}=require('../campaign/dm-house-board43.cjs');
const source=require('../campaign/square.json');
const doc={...source,startLevel:1,rest:true,
  encounter:{...source.encounter,at:[2,4],template:'animated-armor'}};
const party=['hero','ally'],draft=K.party(K.defaults('fighter'),{...K.defaults('wizard'),name:'Nova'});
const start=SharedBoard.actors(doc,1832,'fighter',draft);
const game=SharedBoard.engage(doc,start),map=S.map(doc),grid=map.get(game.floor);
const tactics=createTactics(map.adapter(game)),board=game.battle,actor=board.active;
const play='a'.repeat(32),head='b'.repeat(64),revision=1;
const state={play,revision,actor,sheets:game.actors,fight:{party,board}};
const actions=[];
function add(op,target,label,verb){
  actions.push({op,target,label,verb,id:L.digest([head,op,target])});
}
project(state.fight,game.actors,grid,tactics,add);
const scene={actor,play,head,combat:true,pending:false,actions};
const view={actor,revision,stamp:L.digest([play,revision,head]),text:'Animated armor · Round 1',
  encounter:true,pending:false,actions:actions.map(({id,label,verb})=>({id,label,verb}))};
const before=structuredClone(state);
const read=(s=state,o=scene,v=view)=>combatProjection(s,o,v,head,null,grid);
const result=read();
assert.deepEqual(result.order,board.order);
assert.equal(result.active,actor);
assert.equal(result.units.find(u=>u.id===actor).move,board.units[actor].move);
assert(result.grid.cells.length&&result.moves.length&&result.end);
assert(result.targets.some(t=>t.unit==='guardian'));
const offer=id=>actions.find(a=>a.id===id).target.aim;
assert.equal(offer(result.end).action,'end');
for(const {id,q,r} of result.moves){
  assert.equal(offer(id).action,'move');
  assert.deepEqual(offer(id).cell,{q,r});
}
for(const {id,unit} of result.targets)assert.equal(offer(id).target??offer(id).targets[0],unit);
assert.deepEqual(state,before);
assert.throws(()=>read(state,scene,{...view,stamp:'0'.repeat(64)}));
assert.throws(()=>read(state,{...scene,actions:actions.slice(1)}));
const hidden=structuredClone(state);
hidden.fight.board.units.guardian.invisible=true;
const hiddenResult=read(hidden);
assert(!hiddenResult.targets.some(t=>t.unit==='guardian'));
// A hidden enemy has no displayed token or disclosed name.
assert.equal(hiddenResult.units.find(u=>u.id==='guardian'),undefined);
const replying=structuredClone(state);
replying.fight.board.active='guardian';
replying.fight.board.pending={actorId:actor,kind:'shield'};
const reaction=read(replying,{...scene,actions:[]},{...view,actions:[]});
assert(reaction.reaction&&reaction.active==='guardian'&&!reaction.end&&!reaction.moves.length);
const grouped={...state,members:{hero:{status:'alive'},ally:{status:'alive'}},fight:{party,round:2,order:[actor,'enemies',party.find(k=>k!==actor)],index:0,hp:[5,9]}};
const room=[{op:'battle',target:{action:'strike',key:1},id:'hit',label:'Strike',verb:'tactic'},
  {op:'battle',target:{action:'end',key:actor},id:'done',label:'End turn',verb:'tactic'}];
const group=read(grouped,{...scene,actions:room},{...view,text:'Rivals · Round 2',actions:room});
assert(!group.grid&&!group.moves.length&&group.end==='done'&&group.round===2);
assert.deepEqual(group.units[1],{id:'enemies',name:'Rivals',side:'enemy'});
assert.deepEqual(group.targets,[{unit:'enemies',id:'hit'}]);
console.log('PASS combat projection · tactical moves, targets, reaction, hidden guardian, grouped opponents and stale offers');
