// PHB 2014 p. 263. The host stages a surveyed grade in five-foot units.
// No speculative collapse, walking edge, damage or automatic new area.
'use strict';
const {check,stamp}=require('../../spell-rulings/host.cjs');
const {graph,distance,key}=require('../../spell-world/geometry.cjs');
const {advance}=require('../../spell-support.cjs');
const S=require('../../spell-world/surfaces.cjs');
const id='move-earth';
function supported(s,place){
  check(!Object.values(s.walls??{}).some(w=>w.place===place)&&
    !Object.values(s.areas??{}).some(a=>!a.place||a.place===place)&&
    !S.active(s,place).some(x=>x.spell!==id)&&!s.stride&&!s.spellPath);
}
function inspect(s,a,f){
  const {width,depth,changes}=a,corner=f.aim(a.origin);
  supported(s,f.place);
  check(f.site.terrainMeasured===true&&a.clearance===true&&a.stable===true&&
    [width,depth].every(n=>Number.isInteger(n)&&n>=5&&n<=40&&n%5===0)&&
    Array.isArray(changes)&&changes.length===width*depth/25);
  const patch=[];
  for(let i=0;i<changes.length;i++){
    const q=corner.q+i%(width/5),r=corner.r+Math.floor(i/(width/5));
    const stack=f.site.cells.filter(p=>p.q===q&&p.r===r);
    check(stack.length===1);
    const from=f.aim(stack[0]),feet=changes[i];
    check(Number.isInteger(feet)&&feet%5===0&&Math.abs(feet)<=Math.max(width,depth)/2);
    if(!feet)continue;
    check(['dirt','clay','sand'].includes(f.site.soil?.[key(from)]));
    patch.push({from,to:{...from,z:from.z+feet/5}});
  }
  check(patch.length>0);
  return {patch,site:S.hash(f.site),due:s.clock+600};
}
function create(s,link,data){link.surface.plan=data}
// Only after a completed interval can the same caster choose a new area.
// The shared clock and cast instance are retained, with no fresh payment.
function choose(s,e,scene,a){
  const src=S.source(s,e,id);
  check(e.actor===src.caster&&!src.surface.plan&&src.surface.chooseAt===s.clock&&s.clock+600<=src.until);
  const f=S.frame(s,{actor:e.actor,id,rank:src.rank},scene,a,120);
  const data=inspect(s,a,f),n=structuredClone(s),surface=S.source(n,e,id).surface;
  delete surface.chooseAt;surface.plan=data;n.revision++;
  return n;
}
// Use the host's ordinary clock result. At two hours that clock removes the
// source, but the final uninterrupted interval may still finish at the tie.
function settle(before,after,e){
  const link=S.source(before,e,id),{place,plan}=link.surface;
  check(plan&&e.actor===link.caster&&e.uninterrupted===true&&e.stable===true&&e.safe===true&&
    after.clock===plan.due&&before.clock<=after.clock&&after.clock<=link.until&&
    stamp(e.nextStamp)&&e.nextStamp!==before.sceneStamp);
  const probe=structuredClone(before);
  advance(probe,plan.due-before.clock);
  check(require('node:util').isDeepStrictEqual(probe,after));
  supported(before,place);
  const n=structuredClone(after),g=n.places[place];
  check(g.authorized===true&&S.hash(g)===plan.site);
  const move=new Map(plan.patch.map(row=>[key(row.from),row.to]));
  const position=p=>move.get(key(p))??p;
  const lift=p=>({...p,...position(p)});
  // Only changed inclines need new walking and propagation measurements.
  // Refuse partial surveys or a fabricated shortcut across a multi-cell cliff.
  const links=[],used=new Set();
  for(const edge of g.links){
    const from=lift(edge.from),to=lift(edge.to);
    const slope=p=>(p.to.z??0)-(p.from.z??0);
    if(slope(edge)===slope({from,to})){links.push({...edge,from,to});continue}
    const name=key(edge.from)+'>'+key(edge.to);
    check(Object.hasOwn(e.edges,name));used.add(name);
    const reviewed=e.edges[name];
    if(distance(from,to)>5){check(reviewed===null);continue}
    check(reviewed&&typeof reviewed.walk==='boolean'&&typeof reviewed.spread==='boolean'&&
      Number.isSafeInteger(reviewed.feet)&&reviewed.feet>=5);
    links.push({...edge,from,to,walk:reviewed.walk,spread:reviewed.spread,feet:reviewed.feet});
  }
  check(used.size===Object.keys(e.edges).length);
  g.cells=g.cells.map(lift);g.links=links;
  if(g.landingOrder)g.landingOrder=g.landingOrder.map(lift);
  for(const {from,to} of plan.patch){
    g.soil[key(to)]=g.soil[key(from)];delete g.soil[key(from)];
  }
  const map=graph(g);
  for(const unit of Object.values(n.units))if(unit.place===place){
    check((unit.width??1)===1);unit.position=lift(unit.position);map.position(unit.position);
  }
  for(const landmark of g.landmarks??[]){
    check(['plant','structure','rock'].includes(landmark.kind));
    landmark.position=lift(landmark.position);map.position(landmark.position);
  }
  for(const plant of Object.values(n.plants??{}))if(plant.place===place){
    plant.position=lift(plant.position);
    if(plant.arrivals)plant.arrivals=plant.arrivals.map(lift);
  }
  const src=n.effects.find(x=>x.spell===id&&x.instance===e.instance&&x.caster===link.caster);
  if(plan.due===link.until)check(!src);
  else{
    check(src?.concentration&&!src.suppressed);
    delete src.surface.plan;src.surface.chooseAt=plan.due;
  }
  n.sceneStamp=e.nextStamp;n.revision++;
  return n;
}
module.exports={...S.rule({id,range:120,material:'earth-materials',seconds:7200,inspect,create}),choose,settle};
