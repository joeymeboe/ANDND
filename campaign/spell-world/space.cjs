// Host-only placements on a measured map. Never preview this result to the
// player. A failed arrival is distinct from an unauthorized destination.
'use strict';
const {key,graph,distance}=require('./geometry.cjs');
const check=ok=>{if(!ok)throw Error('Invalid spell space.')};
const sync=(s,r)=>check(Number.isSafeInteger(r)&&r>=0&&s.revision===r);
function validatePoint(p){
  check(p&&typeof p==='object'&&[p.q,p.r,p.z??0].every(Number.isSafeInteger));
  return key(p);
}
function edgeId(a,b){return [validatePoint(a),validatePoint(b)].sort().join('>')}
function location(s,place){
  check(Object.hasOwn(s.places,place)&&s.places[place].authorized===true);
  return s.places[place];
}
function footprint(p,unit){
  const n=unit.width??1;
  check(Number.isInteger(n)&&n>=1&&n<=4);
  return Array.from({length:n*n},(_,i)=>({q:p.q+i%n,r:p.r+Math.floor(i/n),z:p.z??0}));
}
function covers(unit,point){
  if((unit.width??1)===1)return key(unit.position)===key(point);
  return footprint(unit.position,unit).some(p=>key(p)===key(point));
}
function blocked(s,place,from,to,kind='walk'){
  check(['walk','spread','ray'].includes(kind));
  const id=edgeId(from,to);
  return Object.values(s.walls).some(w=>w.place===place&&w[kind]&&w.edges.includes(id));
}
function wall(s,revision,id,definition){
  sync(s,revision);
  check(typeof id==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(id));
  const out=structuredClone(s);
  if(definition===null){
    check(Object.hasOwn(out.walls,id));delete out.walls[id];
  }else{
    const {place,edges,walk=true,spread=true,ray=true}=definition;
    const map=graph(location(s,place));
    check(!Object.hasOwn(s.walls,id)&&Array.isArray(edges)&&edges.length&&
      [walk,spread,ray].every(b=>typeof b==='boolean'));
    const unique=edges.map(([from,to])=>{
      check(map.edge(from,to)||map.edge(to,from));return edgeId(from,to);
    });
    check(new Set(unique).size===unique.length);
    out.walls[id]={place,edges:unique,walk,spread,ray};
  }
  out.revision++;
  return out;
}
function restricted(s,place){
  const g=location(s,place);
  return {...g,links:g.links.map(e=>({...e,
    walk:e.walk&&!blocked(s,place,e.from,e.to),spread:e.spread&&!blocked(s,place,e.from,e.to,'spread')}))};
}
// Ordered anchors are chosen by the host before resolution. No search for a
// convenient alternative if one of those anchors is occupied.
function land(s,revision,place,arrivals){
  sync(s,revision);
  const g=location(s,place),sites=new Set(g.cells.map(validatePoint)),taken=new Set();
  check(sites.size===g.cells.length&&Array.isArray(arrivals)&&arrivals.length);
  const members=new Set(arrivals.map(a=>a.id));
  check(members.size===arrivals.length&&arrivals.every(a=>Object.hasOwn(s.units,a.id)));
  for(const [id,u] of Object.entries(s.units)){
    if(u.place!==place||members.has(id)||u.occupies===false)continue;
    for(const p of footprint(u.position,u))taken.add(key(p));
  }
  let failed=false;
  for(const {id,position} of arrivals){
    validatePoint(position);
    const cells=footprint(position,s.units[id]);
    for(const p of cells){
      const k=key(p);
      if(!sites.has(k)||taken.has(k))failed=true;
      taken.add(k);
      if(cells.some(b=>distance(p,b)===5&&blocked(s,place,p,b)))failed=true;
    }
  }
  const next=structuredClone(s);
  if(!failed)for(const {id,position} of arrivals){
    next.units[id].place=place;
    next.units[id].position={q:position.q,r:position.r,z:position.z??0};
  }
  next.revision++;
  return {state:next,arrived:!failed,affected:[...members]};
}
module.exports={land,wall,blocked,restricted,covers};
