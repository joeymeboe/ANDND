'use strict';
// Disposable rule-only snapshots. No player data, provider, phone or game rolls.
const assert=require('node:assert/strict');
const P=require('../campaign/encounter-placement.cjs');
const {x,geo}=require('../campaign/combat-space.cjs').read(),travel=P.travel(),rows=P.inventory();
const type=id=>rows.find(r=>r.id===id);
const same=(a,b)=>String(a)===String(b);
const at=(list,p)=>list.some(q=>same(q,p));
function scene(row,...positions){
  const {id,slot,place,count}=row,party=['ally','hero'].slice(0,positions.length);
  const p=x.profiles.profiles[id];
  const members=Object.fromEntries(party.map((k,i)=>[k,{status:'alive',position:positions[i],place,
    known:[],seen:[place],discoveries:[]}]));
  const f={id,slot,place,lead:'ally',party,hp:Array(count).fill(p.hp),origins:row.anchors};
  const s={npc:{},doors:{},cleared:{},world:{},members,dice:17,actor:'ally'};
  const witness=t=>{
    const e=travel.side(t);
    for(const k of party){
      members[k].known.push(t,e.reverse);
      members[k].seen.push(e.destination);
    }
    return e;
  };
  return {s,f,p,witness,inspect:()=>P.inspect(s,f,p),begin:()=>P.begin(s,f,p)};
}
// Optional authoring inputs, with no changes to the shipped House document.
function policyChecks(){
  assert(rows.every(r=>r.reason!=='invalid-policy'));
  const r=type('pack'),v=scene(r,r.trigger);
  const entry=travel.at(r.place).find(t=>same(travel.side(t).at,r.trigger));
  v.s.members.ally.last=entry;
  const preview=start=>P.inspect(v.s,v.f,v.p,[start,null,null,null]);
  const fixed=preview({prefer:'fixed',cell:r.anchors[0]});
  assert(fixed.ok&&same(fixed.origins[0],r.anchors[0]));
  assert.equal(preview({prefer:'fixed',cell:r.trigger}).ok,false);
  assert.equal(preview({prefer:'fixed',mark:'printed-X',index:0}).ok,true);
  assert.equal(preview({prefer:'near',endpoint:entry}).ok,true);
  assert.deepEqual(preview({entry:true}).resolved[0].anchor,r.trigger);
  const farther=r.cells.find(p=>p.every((x,i)=>x===2*r.anchors[0][i]-r.trigger[i]));
  assert(farther);
  assert.deepEqual(preview({prefer:'behind',cell:r.anchors[0]}).origins[0],farther);
  assert.deepEqual(preview({region:[farther]}).origins[0],farther);
  assert.equal(preview({entry:true,endpoint:entry}).reason,'invalid-starts');
  assert.equal(preview({object:'unknown'}).reason,'missing-anchor');
  assert.equal(preview({endpoint:travel.side(entry).reverse}).reason,'missing-anchor');
  assert.equal(preview({region:[travel.side(entry).landing]}).reason,'invalid-region');
  assert.equal(preview({mark:'absent'}).reason,'missing-anchor');
  const {lift}=require('../campaign/room-fittings43.cjs').load();
  const room=rows.find(x=>x.policy==='breach'&&lift[x.place]);
  const arrival=scene(room,room.cells.find(c=>!same(c,lift[room.place].at)));
  const object=P.inspect(arrival.s,arrival.f,arrival.p,[{object:'lift',prefer:'fixed'}]);
  assert.deepEqual(object.origins,[lift[room.place].at]);
  const wall=P.inspect(arrival.s,arrival.f,arrival.p,[{object:room.slot.split('.')[1],prefer:'near'}]);
  assert.deepEqual(wall.resolved[0].anchor,room.anchors[0]);
  console.log('PASS placement policy inputs · region, fixed, relative, mark, entry, endpoint, lift, wall, invalid references');
}
policyChecks();
if(process.argv.includes('--policies'))process.exit(0);
// 1.1 Inventory uses actual wall occurrences in either direction.
assert.deepEqual([...new Set(rows.map(r=>r.id))].sort(),Object.keys(x.rules.fights).sort());
assert.equal(new Set(rows.map(r=>r.slot+'/'+r.place)).size,rows.length);
const breaches=rows.filter(r=>r.policy==='breach');
assert.equal(new Set(breaches.map(r=>r.slot)).size*2,breaches.length);
for(const r of rows){
  for(const c of r.cells)assert.deepEqual(P.world(P.pos(c)),c);
  assert.equal(x.profiles.profiles[r.id].count,r.count);
}
// 1.2 One mark occupied, three exact starts, stable party and roll stream.
const pack=type('pack'),four=scene(pack,pack.trigger,pack.anchors[0]);
const before=structuredClone(four.s);
const proposed=four.inspect();
assert(proposed.ok&&four.begin());
assert.deepEqual(four.s,before);
assert.deepEqual(four.f.origins,proposed.origins);
assert.deepEqual(four.f.origins.slice(1),pack.anchors.slice(1));
assert.equal(new Set([...four.f.origins,...proposed.party].map(String)).size,6);
const second=type('parents'),pair=scene(second,second.cells[0],second.cells[1]);
assert(pair.begin());
assert(pair.f.origins.every(p=>at(second.cells,p)&&!at(second.anchors,p)));
assert.equal(new Set(pair.f.origins.map(String)).size,2);
const spread=type('shadows'),large=type('mound');
const five=scene(spread,...spread.cells.slice(0,2)).inspect();
assert(five.ok&&new Set(five.origins.map(String)).size===5);
const wide=scene(large,large.cells[0]);
assert(wide.begin());
const area=P.grid(wide.f),anchor=P.pos(wide.f.origins[0]),base=area.footprint(anchor,wide.f.field.footprint);
assert.equal(base.length,4);
assert(area.fits(anchor,2)&&!area.fits(anchor,2,[base[3]]));
assert(!area.fits(P.pos(large.cells.at(-1)),2));
// 1.3 A known passage is reversible. An unlearned one and a blocked one
// cannot grant sight or movement. A nearby risk still owns its trigger.
const cross=travel.at(pack.place).find(t=>same(travel.side(t).at,pack.trigger));
const travelTest=scene(pack,pack.trigger),edge=travelTest.witness(cross);
assert(travelTest.begin());
const g=P.grid(travelTest.f),source=P.pos(edge.at),dest=P.pos(edge.landing);
assert.equal(g.token(source,dest),cross);
assert.equal(g.token(dest,source),edge.reverse);
assert.equal(g.length(source,dest),5);
assert(g.sight({units:{}},source,dest).visible);
const unopened=P.grid(four.f);
assert(!unopened.walkable(dest)&&!unopened.sight({units:{}},source,dest).visible);
const approach=type('ambush').anchors[0];
assert(!g.walkable(P.pos(approach)));
assert(!g.walkable(P.pos(P.travel().at(edge.destination).map(t=>travel.side(t)).find(e=>same(e.landing,approach)).at)));
travelTest.s.npc['active.other']={place:edge.destination};
assert(!travelTest.inspect().field.links.includes(cross));
const walls=pair.f.origins.map(P.pos),grid=P.grid(pair.f);
const corners=grid.cells.filter(c=>grid.neighbors(c).length===1);
assert.equal(corners.length,2);
assert(!grid.sight({units:{}},...corners).visible&&walls.every(grid.walkable));
// 1.4 Restore all living slots, even an enemy in the adjoining room.
delete travelTest.s.npc['active.other'];
const saved=structuredClone(travelTest.f.origins);
saved[0]=edge.landing;
saved[2]=null;
travelTest.f.hp[2]=0;
travelTest.s.npc['active.'+pack.slot]={place:edge.destination,places:[pack.place,edge.destination],origins:saved};
assert.deepEqual(travelTest.inspect().origins,saved);
const returned=scene(pack,pack.trigger);
const blocked=structuredClone(pack.anchors);
blocked[0]=pack.trigger;
returned.s.npc['active.'+pack.slot]={place:pack.place,origins:blocked};
const shift=returned.inspect();
assert(shift.ok&&same(shift.displaced,[0]));
assert.deepEqual(shift.origins.slice(1),blocked.slice(1));
assert(P.grid({place:pack.place,field:shift.field})
  .neighbors(P.pos(blocked[0])).some(p=>same(P.world(p),shift.origins[0])));
const jam=scene(pack,pack.doors[0]);
jam.s.npc['active.'+pack.slot]={place:pack.place,origins:[pack.doors[0],...pack.anchors.slice(1)]};
assert.equal(jam.inspect().reason,'survivor-occupied');
const stuck=scene(pack,pack.anchors[0]);
stuck.s.npc['active.'+pack.slot]={place:pack.place,origins:pack.anchors};
assert.equal(stuck.inspect().reason,'survivor-occupied');
const cramped=type('broom'),full=scene(cramped,...cramped.cells);
const old=structuredClone(full.f);
assert.equal(full.begin(),false);
assert.deepEqual(full.f,old);
const door=full.witness(travel.at(cramped.place)[0]);
assert(!full.inspect().ok); // The landing still has a live approach trigger.
full.s.cleared.armor=true;
assert.deepEqual(full.inspect().origins,[door.landing]);
full.s.world.returning=true;
assert.equal(full.inspect().ok,false);
for(const item of rows.filter(r=>r.share&&r.cells.length===1)){
  const contact=scene(item,item.cells[0]);
  assert(contact.begin()&&contact.f.field.share);
  assert.deepEqual(contact.f.origins,[item.cells[0]]);
}
for(const item of rows.filter(r=>r.contact)){
  const door=scene(item,item.anchors[0]);
  const t=travel.at(item.place).find(t=>same(travel.side(t).at,item.anchors[0]));
  const e=door.witness(t);
  assert(door.begin()&&door.f.field.fixed);
  assert.deepEqual(door.f.origins,item.anchors);
  assert(!P.grid(door.f).token(P.pos(e.at),P.pos(e.landing)));
}
console.log('PASS 1.1–1.4 · '+rows.length+' authored sides · flexible marks, legal footprints, permitted passage, hidden hazards, exact survivors, occupied doorway, explicit holds');
