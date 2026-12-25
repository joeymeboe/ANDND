// Check the supplementary desktop fixture survey without granting actions,
// publishing a route, sending any coordinates or modifying the base graph.
'use strict';
const {isDeepStrictEqual:eq}=require('node:util');
const G=require('../campaign/room-geometry43.cjs'),F=require('../campaign/room-fittings43.cjs');
const {sources}=require('../campaign/dm-house-sources43.cjs');
const {check}=G;
function run(){
  const g=G.load(G.full),before=G.hash(JSON.stringify(g)),{rules}=sources();
  const f=F.load();
  check(f.authority==='authoring-only'&&f.permissions.length===0&&f.revision===F.revision&&
    f.full===G.full&&f.edition===g.edition&&!f.review&&!f.inputs);
  function seat(place,q){
    const cell=g.places[place].cells.find(c=>eq(c.at,q));
    check(cell&&!cell.solid);
    return cell;
  }
  const layers=new Set(),stops=Object.keys(f.lift),sides=new Set(),ids=new Set();
  let transfers=0,returns=0;
  for(const id of stops){
    const {at}=f.lift[id];
    check(rules.special.lift.at.includes(id)&&seat(id,at).neighbors.length);
    layers.add(at[0]);
    for(const to of stops)if(to!==id){
      const landing=f.lift[to].at;
      check(at[0]!==landing[0]&&eq(at.slice(1),landing.slice(1)));
      check(!Object.values(g.endpoints).some(e=>e.origin===id&&e.destination===to));
      check(!G.arrival({landing,alternatives:[]})); // No implicit transfer.
      transfers++;
    }
  }
  check(transfers===6&&layers.size===3);
  for(const {id,a,b,at,landing} of f.walls){
    check(!ids.has(id));ids.add(id);
    for(const [from,to,p,q] of [[a,b,at,landing],[b,a,landing,at]]){
      const key=p+'/'+q;
      check(!sides.has(key)&&from!==to&&p[0]===q[0]&&seat(to,q));
      check(!seat(from,p).neighbors.some(c=>eq(c,q)));
      check(!Object.values(g.endpoints).some(e=>eq(e.at,p)&&eq(e.landing,q)));
      check(!G.arrival({at:p,landing:q})); // Never an ordinary portal.
      sides.add(key);returns++;
    }
  }
  check(ids.size===31&&returns===62);
  const hot=Object.keys(f.heat),text=Object.keys(rules.rooms).filter(k=>rules.rooms[k].smoke);
  check(hot.length===13&&text.length===12&&text.every(id=>hot.includes(id)));
  check(hot.some(id=>!text.includes(id)&&f.heat[id]==='fireplace'));
  for(const id of hot)check(g.places[id].cells.some(c=>!c.solid));
  let locked=0;
  for(const edit of [()=>f.lift[stops[0]].at.pop(),()=>f.walls[0].landing.reverse(),
    ()=>f.walls.splice(0,1),()=>{f.heat[hot[0]]=null},()=>f.permissions.push('walk')]){
    try{edit()}catch(e){if(e instanceof TypeError)locked++}
  }
  check(locked===5&&eq(f,F.load())&&before===G.hash(JSON.stringify(G.load(G.full))));
  console.log('PASS supplementary geometry',f.revision,
    {stops:stops.length,orderedPairs:transfers,sections:ids.size,sides:returns,fixtures:hot.length,
     mapOnly:hot.length-text.length,refusedEdits:locked,newTravelGrants:f.permissions.length});
}
try{run()}catch{console.error('HOLD supplementary geometry');process.exitCode=1}
