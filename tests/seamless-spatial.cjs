'use strict';
// 2.1–2.4 · Disposable House, no save files, network or provider.
const assert=require('node:assert/strict');
const dm=require('../campaign/dm-house43.cjs').open();
const {Characters,Square}=require('../campaign/game-runtime.cjs');
const space=require('../campaign/combat-space.cjs');
const G=require('../campaign/room-geometry43.cjs'),g=G.load(G.full);
const rooms=require('../campaign/dm-house-sources43.cjs').sources().rules.rooms;
const map=require('../campaign/house-board-data.cjs').map();
const legacyGrid=Square.map(map).get(map.encounter.floor);
const K=Characters.house43.creator,elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});
const draft=K.party(elf('ranger'),elf('paladin'));
const initial=dm.start({play:'c'.repeat(32),seed:1,partyBuild:draft});
const actions=s=>dm.scene(s).actions;
function choose(s,predicate,spatial=true){
 const action=actions(s).find(predicate);
 assert(action,'Missing expected legal action');
 return dm.choose(s,{head:dm.head(s),id:action.id},spatial);
}
function act(s,fn){
 const next=choose(s,fn);
 return next.play.pending?choose(next,a=>a.verb==='confirm'):next;
}
function recover(s){
 const copy=JSON.parse(JSON.stringify(s));
 const restored=dm.restore(copy,dm.head(s));
 assert.deepEqual(restored,s);
 return restored;
}
const byAction=kind=>a=>a.target?.aim?.action===kind;
const board=s=>s.play.fight.board,point=(s,id)=>space.world(s.play.fight,board(s).units[id]);
let entrance=act(initial,a=>a.verb==='follow');
for(const dest of ['Portico','Foyer','Main hall','Upper hall']){
 entrance=act(entrance,a=>a.verb==='go'&&rooms[a.destination]?.name===dest);
}
const door=choose(entrance,a=>a.verb==='go'&&rooms[a.destination]?.name==='Third-floor landing');
const confirm=a=>a.verb==='confirm';
const old=recover(choose(door,confirm,false)),start=choose(door,confirm);
assert(!old.play.fight.spatial&&!old.play.history.at(-1).spatial);
assert.equal(start.play.history.at(-1).spatial,1);
const f=start.play.fight,grid=space.grid(f,legacyGrid,start.play,start.play.actor);
assert.deepEqual(point(start,'guardian'),G.proximity().records.armor.trigger);
for(const k of f.party){
 assert.deepEqual(point(start,k),start.play.members[k].position);
 assert.deepEqual(point(start,k),old.play.members[k].position);
 assert.deepEqual(point(old,k),point(start,k));
}
const landing=grid.cells.filter(c=>grid.place(c)===f.place);
assert.equal(landing.length,g.places[f.place].cells.filter(c=>!c.solid).length);
assert.ok(landing.length>legacyGrid.cells.filter(c=>!c.block).length);
// Exclude unwitnessed doors. Adjacent wall squares are not implicit links.
for(const k of f.party)for(const t of space.forActor(start.play,f,k).spatial.links)assert(start.play.members[k].known.includes(t));
const barred=Object.entries(g.endpoints).find(([t,e])=>e.origin===f.place&&e.mode==='panel'&&!space.forActor(start.play,f).spatial.links.includes(t));
assert(barred&&barred[1].landing);
assert(!(grid.offerCells??grid.cells).some(c=>String(space.world(f,c))===String(barred[1].landing)));
assert(!grid.sight(board(start),board(start).units.guardian,landing.find(c=>grid.neighbors(c).length===1)).visible);
assert(!grid.route(board(start),'hero',board(start).units.ally));
function move(s,place,feet){
 const before=board(s),actor=s.play.actor,mover=before.units[actor];
 const options=actions(s).filter(byAction('move')).filter(a=>{
   const p=a.target.aim.cell,j=space.grid(s.play.fight,legacyGrid,s.play,actor);
   return rooms[j.place(p)].name===place&&j.route(before,actor,p).cost===feet;
 });
 assert(options.length,'Missing crossing');
 const action=options[0];
 assert(action.label.includes(place)&&!action.label.match(/\d+,\d+/));
 const next=act(s,a=>a.id===action.id);
 assert.equal(mover.move-board(next).units[actor].move,feet);
 assert.deepEqual(point(next,actor),next.play.members[actor].position);
 assert.equal(rooms[next.play.members[actor].place].name,place);
 return next;
}
// Same path without Disengage spends a hostile reaction and rolls once.
const risk=move(start,'Upper hall',10);
assert.equal(board(risk).units.guardian.reaction,false);
assert(board(risk).rolls.slice(board(start).rolls.length).some(r=>r.kind==='attack'));
let s=move(act(start,byAction('disengage')),'Upper hall',10);
assert.equal(board(s).units.guardian.reaction,true);
assert(!grid.sight(board(s),board(s).units.hero,board(s).units.guardian).visible);
assert(!actions(s).some(a=>a.target?.aim?.target==='guardian'));
const back=move(s,'Third-floor landing',10);
assert.deepEqual(point(back,'hero'),point(start,'hero'));
s=act(s,byAction('end'));
s=move(act(s,byAction('disengage')),'Upper hall',15);
s=act(act(s,byAction('end')),byAction('end'));
assert.equal(rooms[grid.place(board(s).units.guardian)].name,'Upper hall');
s=recover(s);
const returned=recover(act(s,byAction('withdraw')));
assert(!returned.play.fight);
for(const k of f.party)assert.deepEqual(returned.play.members[k].position,point(s,k));
assert.equal(dm.view(returned).place,'Upper hall');
assert(dm.walkGraph(returned).cells.length>0);
const reengaged=act(returned,a=>a.verb==='encounter');
assert.deepEqual(point(reengaged,'guardian'),point(s,'guardian'));
assert(dm.view(reengaged).text.startsWith('Animated armor · Round '));
assert(!dm.view(returned).text.includes('Animated armor · Round '));
assert(actions(reengaged).some(a=>a.target?.aim?.target==='guardian'&&a.label.includes('Armor')));
assert.equal(dm.areaAim(reengaged),undefined);
console.log('PASS 2.1–2.4 · entry positions, legacy replay, full landing, blocked panel, wall, occupied ally, opportunity roll, stair costs and reverse, pursuit, withdrawal, cold replay and re-entry');
