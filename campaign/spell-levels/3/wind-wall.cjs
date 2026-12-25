// PHB 2014 p. 288. The approved floor trace is continuous, may bend,
// and uses one measured five-foot sample per segment.
'use strict';
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {key,graph}=require('../../spell-world/geometry.cjs');
const {land,restricted}=require('../../spell-world/space.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const id='wind-wall';
function inspect(s,a,f){
  check(a.ground===true&&a.clearance===true&&Array.isArray(a.path)&&a.path.length&&
    a.path.length<=10&&new Set(a.path.map(key)).size===a.path.length);
  const origin=f.aim(a.path[0]),cells=a.path.map(f.cell);
  for(const [i,p] of cells.entries())if(i)check(p.z===origin.z&&
    (f.map.edge(cells[i-1],p)||f.map.edge(p,cells[i-1])));
  return {cells,initial:f.creatures(cells)};
}
function create(s,link,{cells,initial},draw){
  Object.assign(link.surface,{cells,height:15,thickness:1});
  if(initial.length)s.last.events=S.hit(s,link,initial,{ability:'str',count:3,sides:8,type:'bludgeoning'},draw);
}
function passes(u){
  check(typeof u.gaseous==='boolean'&&typeof u.flying==='boolean');
  if(u.gaseous)return false;
  if(!u.flying)return true;
  check(['tiny','small','medium','large','huge','gargantuan'].includes(u.size));
  return !['tiny','small'].includes(u.size);
}
function crosses(s,place,path){
  return Z.trace(s,place,path).some(x=>x.link.spell===id&&x.cells.some(p=>S.has(path.slice(1,-1),p)));
}
function projectile(s,place,path,kind){
  check(['ordinary','siege','boulder'].includes(kind));
  return {automaticMiss:crosses(s,place,path)&&kind==='ordinary'};
}
function gases(s,place){
  const site=S.geometry(s,place),walls=Z.active(s,place).filter(x=>x.spell===id);
  return {...site,links:site.links.map(edge=>walls.some(x=>Z.contains(x,edge.from)||Z.contains(x,edge.to))?
    {...edge,spread:false}:edge)};
}
// Follow a reviewed upward displacement. Never infer a ceiling, a landing
// or a second fall from the floor projection.
function lift(s,e){
  const src=S.source(s,e,id),u=subject(s,e.object),{place}=src.surface;
  check(u.kind==='object'&&u.place===place&&u.loose===true&&u.lightweight===true&&
    !u.heldBy&&!u.wornBy&&!u.carriedBy&&!u.destroyed&&Z.contains(src,u.position)&&
    e.arrivalApproved===true&&Array.isArray(e.path)&&e.path.length);
  const map=graph(restricted(s,place));
  let from=u.position;
  for(const step of e.path){
    const p=S.point(step);
    check(p.q===from.q&&p.r===from.r&&p.z===(from.z??0)+1&&map.edge(from,p)?.spread);
    from=p;
  }
  const {arrived,state}=land(s,s.revision,place,[{id:e.object,position:from}]);
  check(arrived);return state;
}
module.exports={...Z.rule({id,range:120,material:'fan-and-feather',save:true,inspect,create}),
  passes,projectile,gases,lift};
