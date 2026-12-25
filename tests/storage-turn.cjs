'use strict';
// Disposable party and public reader contracts only. No player session.
const A=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {Characters:{creator2:K},DMLink:L}=require('../campaign/game-runtime.cjs');
const P=require('../campaign/encounter-placement.cjs'),B=require('../campaign/dm-house-battle43.cjs');
const E=require('../campaign/dm-house-events43.cjs'),{project}=require('../campaign/encounter-projection.cjs');
const {x,geo}=require('../campaign/combat-space.cjs').read();
const {id,slot,place}=P.inventory().find(r=>r.id==='spirit'&&r.place==='h6a735825d26f76a'&&!r.reason),p=x.profiles.profiles[id];
const s=E.start(x,{play:'e'.repeat(32),seed:17,partyBuild:K.party(K.defaults('mystic'),{...K.defaults('pugilist'),name:'Pip'})});
s.actor='hero';
for(const k of ['hero','ally'])Object.assign(s.members[k],{place,position:k==='hero'?[4,1,7]:[4,2,7],light:{kind:'test',until:600},cells:geo.places[place].cells.map(c=>c.at),seen:[place],visited:[place]});
const f=s.fight={id,slot,place,party:['hero','ally'],hp:[p.hp],returnable:true};
A(P.begin(s,f,p));
B.create(s,f,p);for(const who of f.party){s.actor=who;f.index=f.order.indexOf(who);const base=s.members[who].cells[0];
const layer=Object.keys(geo.floors).find(k=>geo.floors[k].layer===base[0]);
const key=createHash('sha256').update(JSON.stringify([s.play,s.actor,layer,base])).digest('hex').slice(0,24);
const frame={floor:{key,offset:[0,0]},orbit:{v:1,xyz:[[0,0,0],[1,0,0],[0,1,0]],rgb:[[10,20,30]],
  tri:[[0,1,2,0,-1]],cuts:[],lights:[]}};
const actions=[];
B.options(s,p,(op,target,label,verb)=>actions.push({op,target,label,verb,id:L.digest([op,target])}));
const v={frame,actor:s.actor,place:'Encounter',sheet:{hp:10,max:12},revision:1,
  actions:actions.map(({id,verb,label})=>({id,verb,label}))};
const read=()=>project(s,{actions},v);
const combat=read();
A.equal(combat.moves.length,10);
A(combat.units.some(u=>u.side==='enemy'));
if(who==='ally'){
 const move=actions.find(a=>String(a.target.key)==='4,2,6');
 A(combat.moves.some(m=>m.id===move.id));
 B.advance(s,f,p,move.target,[],()=>{});
 A.deepEqual(s.members.ally.position,[4,2,6]);
 actions.length=0;
 B.options(s,p,(op,target,label)=>actions.push({op,target,label}));
 A(actions.some(a=>a.label==='Attack · Specter · Action'));
 A(actions.some(a=>a.target.action==='move'));
}}
const record=require('../campaign/mapmaking/v2/release/catalog.cjs').lookup()(place);
const room=require('../campaign/dm-house-crossings43.cjs').registeredFloor(record.registered);
const view=require('../campaign/mapmaking/v2/space/sight.cjs').geometry(room,[],true);
A.deepEqual(new Set(view.positions.map(c=>String(c.at))),new Set(geo.places[place].cells.map(c=>String(c.at))));
console.log('PASS shared floor, both turns, flank, melee and continued movement');
const stamp={actor:'ally',play:s.play,revision:s.revision,head:'sample'};
const observation={...stamp,place,position:s.members.ally.position,cells:s.members.ally.cells,
 floor:room.registration.floor,visited:[place],trail:{visits:{[place]:true}},current:true,canSee:true,
 paused:false,pending:false,combat:false,concluded:false,visible:Object.keys(record.scene.pieces)};
const dm={head:()=>stamp.head,observe:()=>observation,view:()=>stamp,scene:()=>observation};
const result=require('../campaign/mapmaking/v2/space/project.cjs').project({
 ...record,walk:true,observation,dm,state:{play:s},stamp,canSee:()=>true});
A(result);
A.equal(result.visible.pieces.length,7);
const trunk=result.visible.pieces[result.pieceIds.indexOf('trunk')];
A(trunk.faces.every(f=>f.points.every(([,y])=>y<=4)));
// Replay may memoize a historical board on exactly the same field object.
const T=require('../campaign/dm-house-crossings43.cjs');
const current=P.grid(f);
const old=T.withSurvey(1,()=>P.grid(f));
A.notEqual(old,current);
A.equal(P.grid(f),current);
A(!old.place(P.pos([4,2,6])));
A.equal(current.place(P.pos([4,2,6])),place);
