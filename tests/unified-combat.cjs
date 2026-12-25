'use strict';
const A=require('node:assert/strict'),load=name=>require('../campaign/'+name+'.cjs');
const space=load('combat-space'),{geo,x,world,records}=space.read(),atlas=load('continuous-space').index(geo);
const P=load('encounter-placement'),E=load('dm-house-events43'),I=load('dm-house-incidents43').bind(x,world);
const T=load('encounter-turns'),U=load('unified-combat'),{Characters:{creator2:K}}=load('game-runtime');
function create(){
  const s=E.start(x,{play:'b'.repeat(32),seed:17,
    partyBuild:K.party(K.defaults('wizard'),{...K.defaults('fighter'),name:'Pip'})});
  s.spatial=2;
  return s;
}
function place(s,k,at){
  const place=atlas.cell(at).place;
  Object.assign(s.members[k],{position:at,place,light:{kind:'test',until:600},seen:[place],visited:[place]});
}
function options(s){
  const list=[];I.options(s,(op,key,label)=>list.push({op,key,label}));return list;
}
const same=(a,b)=>String(a)===String(b);
const act=(s,action,key)=>options(s).find(c=>c.key?.action===action&&(key===undefined||same(c.key.key,key)));
const s=create(),rows=[],armor=records.armor;
const start=geo.places[armor.places[0]].cells;
place(s,'hero',start[0].at);place(s,'ally',start[1].at);
s.members.hero.last=atlas.edges(armor.places[0])[0].token;
I.trigger(s,'armor',rows);
const f=s.fight,b=f.board,k=s.actor,who=k==='hero'?'ally':'hero',a=b.units[k];
A(f.spatial.unified);A(!b.pending);
// Stage a mid-fight arrival one step before a second authored trigger.
// The actual movement, join, attacks and settlement use the live writers.
const mark=records.pack.trigger,near=atlas.cell(mark).neighbors[0];
// A wrong source cannot partially convert the armor board.
const beforeJoin=structuredClone(s);
I.trigger(s,'pack',rows);
A.deepEqual(s,beforeJoin);
const boardAt=space.codec(geo).pos;
place(s,k,near);Object.assign(a,boardAt(near));
a.action=false;a.move=15;b.units.guardian.hp=21;
const waiting=structuredClone(s.members[who].position),slots=s.sheets.hero.slots.slice();
const order=b.order.map(id=>id==='guardian'?'enemies':id),turn=b.round;
const walk=options(s).find(c=>c.key.aim?.action==='move'&&same(space.world(f,c.key.aim.cell),mark));
A(walk);I.perform(s,walk,rows);
A.deepEqual(f.groups?.map(g=>g.id),['armor','pack']);
A.deepEqual(f.order,order);A.equal(f.round,turn);A.equal(f.order[f.index],k);
A.equal(f.used,true);A.equal(T.remaining(s,k),10);A.equal(f.hp[0],21);
A.deepEqual(s.sheets.hero.slots,slots);A.deepEqual(s.members[who].position,waiting);
A(!act(s,'strike'));A(!s.cleared.ambush);
for(const point of [near,mark]){
  const cmd=act(s,'move',point);A(cmd);I.perform(s,cmd,rows);
}
A.equal(rows.filter(r=>r.cause==='encounter.pack').length,1);
A.equal(T.remaining(s,k),0);
const retreat=structuredClone(s),retreatRows=[];
I.perform(retreat,act(retreat,'withdraw'),retreatRows);
A(!retreat.fight);A.deepEqual(retreat.npc['active.armor'].hp,[21]);
A.deepEqual(retreat.npc['active.pack'].origins,f.origins.slice(1));
A(!retreat.cleared.armor&&!retreat.cleared.pack);
console.log('PASS mixed armor join, prior turn, HP, spell slots, spent movement, repeated trigger, separate withdrawal');
// Synthetic post-damage states exercise real turn, death and award handlers.
const paid=structuredClone(s),awards=load('dm-house-awards43'),paidRows=[];
const empty=structuredClone(paid);
paid.fight.hp[0]=0;
const pay=()=>{
  const before=structuredClone(paid),r=[];
  I.perform(paid,act(paid,'end'),r);
  awards.accelerate(before,paid,r,{});
  paidRows.push(...r);
};
paid.fight.hp.fill(0,1);
pay();
A(!paid.fight);A(paid.cleared.armor&&paid.cleared.pack);
A.equal(paidRows.filter(r=>r.cause.startsWith('resolved.')).length,2);
A.equal(paid.awards.members.hero.queue.length,2);
A.equal(awards.accelerate(paid,paid,paidRows,{}),false);
empty.fight.hp[0]=0;
const partial=[];
I.perform(empty,act(empty,'withdraw'),partial);
A(empty.cleared.armor&&!empty.cleared.pack&&empty.npc['active.pack']);
A(!empty.npc['active.armor']);
A.equal(partial.filter(r=>r.cause.startsWith('resolved.')).length,1);
// One actor outside every party member's remembered area. The target
// remains an active creature, never an exploration waypoint.
const hunt=structuredClone(s),h=hunt.fight;
h.hp.fill(0,1);h.origins[0]=armor.trigger;
const route=load('unified-route').query(atlas,{from:armor.trigger,diagonal:true,
  allow:e=>x.rules.gates[e.route].mode==='free'});
const target=[...route.reachable.keys()].find(key=>{
  const edges=route.route(key).map(q=>q.edge).filter(Boolean);
  return edges.some(e=>e.vertical)&&edges.filter(e=>e.mode==='door').length>=2;
}).split(',').map(Number);
place(hunt,k,target);hunt.members[who].status='lost';
for(const m of Object.values(hunt.members))m.known=m.visited=m.seen=[];
const p=h.groups[0].profile;
let reached;
for(let n=0;n<6&&!reached;n++)reached=T.enemy(hunt,h,p,0,[]);
A.equal(reached,k);A.equal(T.feet(hunt,k,0),5);
const door=Object.keys(geo.endpoints).map(atlas.edge).find(e=>e&&x.rules.gates[e.route].mode==='lock');
place(hunt,k,door.at);h.origins[0]=door.landing;
for(const open of [false,true,false]){
  hunt.doors[door.route]={open};
  A.equal(T.visible(hunt,k,0),true);
  A.equal(T.feet(hunt,k,0),open?5:0);
  const original=h.origins[0];A.equal(T.enemy(hunt,h,p,0,[]),open?k:undefined);
  A.deepEqual(h.origins[0],original);
}
const stair=Object.keys(geo.endpoints).map(atlas.edge).find(e=>e?.vertical&&e.measuredFeet);
place(hunt,k,stair.at);h.origins[0]=stair.landing;
A(T.visible(hunt,k,0));A.equal(T.feet(hunt,k,0),0);
A(!U.shot(stair));A.deepEqual(U.shot({...stair,shotFeet:15,shotCover:2}),{feet:15,cover:2});
console.log('PASS two rewards, partial retreat, offscreen pursuit through two doors and stairs, live lock, independent vertical evidence');
// Add independent, fixture-only shot evidence without modifying the survey.
const evidence={...stair,shotFeet:15,shotCover:2};
const context={...U.context(hunt,h,k,space.read()),atlas:{...atlas,edge:t=>t===stair.token?evidence:atlas.edge(t)}};
const graph=space.mesh({...h,field:{...h.field,ctx:context,physical:[stair.token]}},space.codec(geo,true));
const grid=load('game-runtime').Square.connected({id:'shot'},graph),from=P.pos(stair.at),to=P.pos(stair.landing);
A.deepEqual(grid.sight({units:{}},from,to),{clear:true,cover:2,visible:true});
A.equal(grid.distance(from,to),15);
const custom={floors:{...geo.floors,extra:{frame:'other',layer:19,fit:{extent:[10,78]}}}};
for(const group of [false,true]){
  const code=space.codec(custom,group);
  A(code.stride>78);A.deepEqual(code.world(code.pos([19,9,77])),[19,9,77]);
}
for(const floor of Object.values(geo.floors)){
  const cell=[floor.layer,1,1],point=space.codec(geo).pos(cell);
  A.deepEqual(space.world({spatial:{}},point),cell);
}
console.log('PASS measured vertical shot with cover, new sparse tall layer, historical House bands');
const interrupted=()=>{const m=structuredClone(s);T.reset(m.fight);m.fight.hp.fill(0,1);m.seed=18;m.dice=1;return m};
const trapped=interrupted(),pit=records.pit.trigger,approach=atlas.cell(pit).neighbors[0],trapRows=[];
place(trapped,k,approach);
I.perform(trapped,act(trapped,'move',pit),trapRows);
A.equal(trapped.members[k].fallen,'prone');A.deepEqual(trapped.members[k].position,pit);
A.equal(trapped.fight.turns.spent,5);
for(const op of ['stand','climb'])I.perform(trapped,options(trapped).find(c=>c.op===op),trapRows);
A(!trapped.members[k].fallen);A.equal(trapped.fight.turns.spent,25);
A.equal(trapRows.filter(r=>r.cause==='collapse').length,1);
const leave=interrupted(),reactionRows=[];
const passage=atlas.edges(records.pack.places[0]).find(e=>e.mode==='passage'&&same(e.at,mark));
place(leave,k,passage.at);
leave.members[k].known=[passage.token];leave.fight.origins[0]=near;
const first=act(leave,'move',passage.landing);A(first);
for(const remote of atlas.cell(passage.landing).neighbors)A(!act(leave,'move',remote));
I.perform(leave,first,reactionRows);
while(leave.fight.reaction)I.perform(leave,act(leave,'decline'),reactionRows);
A.equal(reactionRows.filter(r=>r.cause==='battle.intercept.0').length,1);
A.deepEqual(leave.members[k].position,passage.landing);
A.equal(leave.fight.turns.spent,5);A(leave.members[k].known.includes(passage.reverse));
console.log('PASS one pit collapse, exact recovery, one opportunity before revealed threshold, no remote waypoint');
const down=interrupted(),knockout=[];
place(down,k,approach);down.sheets[k].hp=1;
I.perform(down,act(down,'move',pit),knockout);
A.equal(down.sheets[k].hp,0);A.equal(down.actor,who);
A.equal(down.clock,0);A.equal(down.fight.round,turn);
A(!knockout.some(r=>r.cause==='recovery'));
console.log('PASS knockout stays in initiative without advancing exploration recovery');
