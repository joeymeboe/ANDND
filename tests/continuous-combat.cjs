'use strict';
// Disposable positions derived from the survey. No player save or fixed
// coordinates. Alternate who knows the passage, keeping the same arena.
const A=require('node:assert/strict'),load=name=>require('../campaign/'+name+'.cjs');
const space=load('combat-space'),{geo,x,world}=space.read(),atlas=load('continuous-space').index(geo);
const P=load('encounter-placement'),E=load('dm-house-events43'),B=load('dm-house-battle43');
const T=load('encounter-turns'),G=load('dm-house-crossings43'),{Characters:{creator2:K}}=load('game-runtime');
const {id,slot,place}=P.inventory().find(r=>r.id==='parents'&&!r.reason);
const p={...x.profiles.profiles[id],...load('dm-house-sources43').perception(x.profiles)[id]};
const edge=atlas.edges(place).find(e=>e.mode==='passage'&&e.status==='measured');
const inward=n=>edge.at.map((v,i)=>v+n*(v-edge.landing[i]));
const same=(a,b)=>String(a)===String(b);
function fixture(actor){
  const s=E.start(x,{play:'e'.repeat(32),seed:17,
    partyBuild:K.party(K.defaults('mystic'),{...K.defaults('pugilist'),name:'Pip'})});
  s.actor=actor;
  const party=['hero','ally'];
  for(const k of party)Object.assign(s.members[k],{place,position:inward(k===actor?1:0),visited:[place],
    light:{kind:'test',until:600},known:k===actor?[edge.token]:[],
    seen:k===actor?[place,edge.destination]:[place]});
  const f=s.fight={id,slot,place,party,hp:[p.hp,p.hp],returnable:true};
  const starts=party.map(k=>s.members[k].position);
  A(P.begin(s,f,p));B.create(s,f,p);s.actor=actor;f.index=f.order.indexOf(actor);
  A.deepEqual(party.map(k=>s.members[k].position),starts);
  f.hp[1]=0;f.origins=[inward(2),null];f.turns.disengaged=true;
  return s;
}
function offers(s){
  const list=[];B.options(s,p,(_,cmd)=>list.push(cmd));return list;
}
const move=(s,at)=>offers(s).find(cmd=>cmd.action==='move'&&same(cmd.key,at));
for(const actor of ['hero','ally']){
  const s=fixture(actor),f=s.fight,k=G.other(actor),buddy=s.members[k],m=s.members[actor];
  const from=m.position,prior=structuredClone(buddy);
  A(!move(s,edge.at)); // cannot end on the ally
  const cross=move(s,edge.landing);A(cross);
  A(!P.grid(f,s,k).token(P.pos(edge.at),P.pos(edge.landing)));
  A(!G.withSurvey(3,()=>space.traverse(s,f)).links.includes(edge.token));
  B.advance(s,f,p,cross,[],()=>{});
  A.deepEqual(m.position,edge.landing);A.equal(s.crossings,1);A(m.known.includes(edge.reverse));
  A.equal(f.turns.spent,15); // occupied ally square, then threshold
  A.deepEqual(buddy,prior);
  f.turns.spent+=T.remaining(s,actor);A(!move(s,from));
  T.reset(f);f.turns.disengaged=true;
  B.advance(s,f,p,move(s,from),[],()=>{});A.deepEqual(m.position,from);
  A.equal(s.crossings,2);A.deepEqual(buddy,prior);
  // Test a target across the open passage with the ally off the line.
  m.position=edge.at;buddy.position=from;f.origins[0]=edge.landing;
  A.equal(T.feet(s,actor,0),5);A(offers(s).some(c=>c.action==='strike'));
  A.equal(T.enemy(s,f,p,0,[]),actor);
  const saved=structuredClone(s);
  m.known=[];A(!P.grid(f,s,actor).token(P.pos(edge.at),P.pos(edge.landing)));
  A.equal(G.withSurvey(3,()=>P.grid(saved.fight,saved,actor).token(P.pos(edge.at),P.pos(edge.landing))),edge.token);
}
const stair=Object.keys(geo.endpoints).map(atlas.edge).find(e=>e?.vertical&&e.measuredFeet===20);
const field=e=>({places:[e.origin,e.destination],links:[e.token,e.reverse]});
const map=P.grid({place:stair.origin,field:field(stair)}),a=P.pos(stair.at),b=P.pos(stair.landing);
A.equal(map.stepCost({units:{hero:{id:'hero',...a}}},'hero',b),20);
A(!map.sight({units:{}},a,b).clear);
const door=Object.keys(geo.endpoints).map(atlas.edge).find(e=>e&&x.rules.gates[e.route].mode==='lock');
const s=fixture('hero'),f=s.fight;
Object.assign(s.members.hero,{known:[door.token,door.reverse],seen:[door.origin,door.destination],position:door.at,place:door.origin});
f.field=field(door);
const from=P.pos(door.at),to=P.pos(door.landing);
for(const open of [true,false,true]){
  s.doors[door.route]={open};
  const g=P.grid(f,s);
  A.equal(!!g.token(from,to),open);A.equal(g.sight({units:{}},from,to).clear,open);
}
console.log('PASS Bedroom/Den both actors, asymmetric knowledge, ally cost, return, clear doorway strike, live lock, stair cost and vertical obstruction');
