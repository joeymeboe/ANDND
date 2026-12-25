'use strict';
// Fresh disposable party. Never load a saved campaign. Report no source addresses.
const A=require('node:assert/strict');
const load=n=>require('../campaign/'+n+'.cjs');
const {player,x,level,R}=require('../private/campaigns/production-source/house/checks43.cjs');
const K=R.Characters.house43.creator,T=load('dm-house-crossings43'),G=load('room-geometry43');
const geo=T.floorPlan(G.load(G.full)),world=T.bind(x,geo),risk=load('dm-house-incidents43').bind(x,world,undefined,true);
const elf=c=>K.adjust({...K.defaults(c),origin:'Elf'});
const party=K.party(elf('ranger'),elf('paladin')),a=player(22,party);
const initial=a.s().play;
const room=name=>Object.keys(x.rules.rooms).find(k=>x.rules.rooms[k].name===name);
const visit=(...names)=>a.visit(...names.map(n=>level(room(n))));
const lookup=load('mapmaking/v2/release/catalog').lookup();
function view(){
  const dm=a.d,state=a.s(),{play,revision,actor}=state.play;
  const stamp={play,revision,actor,head:dm.head(state)},row=lookup(dm.observe(state).place);
  const projected=load('mapmaking/v2/runtime/projection').project({dm,state,stamp,...row,walk:true,
    canSee:load('dm-house-events43').canSee});
  A(projected?.walk);
  const floor=load('connected-floors').project({dm,state,stamp,registered:row.registered,lookup,visible:projected.visible});
  A(floor?.world);
  return {floor,walk:projected.walk};
}
a.choose('follow');
visit('Portico','Foyer','Main hall');
const before=view();
A(!before.floor.waypoints?.some(t=>t.deck));
A(before.walk.routes.length);
const stop=a.snapshot();
// Grouped travel alone must not cause unsolicited following while walking.
// During the transfer the companion can vacate the threshold for the lead.
const pair=structuredClone(stop.state.play),member=pair.members[pair.actor];
const other=pair.members[T.other(pair.actor)],origin=member.position;
pair.following=false;
other.position=world.steps({...pair,following:true})[0];
A(other.position);
A(!world.steps(pair).some(p=>String(p)===String(other.position)));
world.advance(pair,{at:other.position,crossing:true},()=>true);
A.deepEqual(other.position,origin);
A.notDeepEqual(other.position,member.position);
visit('Upper hall');
const after=view(),route=after.floor.waypoints?.find(t=>t.deck===before.floor.key&&t.room===before.walk.key);
A(route?.path.some(v=>v[2]!==0)&&a.offers().some(c=>c.id===route.via&&c.op==='go'));
const {hero,ally}=a.s().play.members;
A.notDeepEqual(hero.position,ally.position);
A.equal(hero.place,ally.place);
visit('Main hall');
A(view().floor.waypoints?.some(t=>t.deck===after.floor.key&&t.room===after.walk.key));
const resumed=player(22,party,stop);
A.deepEqual(resumed.s(),stop.state);
A.equal(resumed.s().play.crossings,stop.state.play.crossings);
// Place the clone at a surveyed approach. Require the actual go plan to
// contain a trap followed by a later tile that must never be committed.
const trap=x.rules.locations.trap,center=G.proximity().records.pit.trigger;
let tested=0;
for(const {at} of geo.places[trap].cells){
  const s=structuredClone(initial),m=s.members.hero;
  Object.assign(m,{place:trap,position:at});
  s.grouped=false;
  for(const token of world.at(trap)){
    const plan=world.plan(s,token);
    const hit=plan?.paths[0].findIndex(q=>String(q)===String(center));
    if(!(hit>0&&hit<plan.paths[0].length-1))continue;
    const rows=[],charge=s.crossings;
    A.equal(world.advance(s,{token},load("dm-house-events43").canSee,{incident:at=>risk.near(s,m.place,[at],rows)}),null);
    A.deepEqual(m.position,center);
    A.equal(m.fallen,'prone');
    A.equal(s.crossings,charge);
    A.equal(rows.filter(r=>r.cause==='collapse').length,1);
    A(!world.plan(s,token));
    const recovery=[];
    risk.recover(s,op=>recovery.push(op));
    A.deepEqual(recovery,['stand']);
    risk.perform(s,{op:'stand'},rows);
    const exits=[];
    risk.recover(s,(op,key)=>exits.push({op,key}));
    A(exits.length&&exits.every(c=>c.op==='climb'));
    risk.perform(s,exits[0],rows);
    A(!m.fallen);A.notDeepEqual(m.position,center);
    A.equal(rows.filter(r=>r.cause==='collapse').length,1);
    A.equal(s.crossings,charge);
    tested++;
    break;
  }
}
A.equal(tested,2);
console.log('PASS House walk offers, first-look exclusion, stair waypoint return, distinct followers, stopped restore, trap from both directions, one collapse, Stand and Climb');
