// Private adapters for a measured scene. Reuse the paid surface contract,
// path budgets, current concentration links, ordered saves and damage.
'use strict';
const S=require('./surfaces.cjs');
const {check,subject,sync}=require('../spell-rulings/host.cjs');
const {graph,distance,key}=require('./geometry.cjs');
const {location}=require('./relocation.cjs');
const {immunities}=require('../spell-engine/conditions.cjs');
const sand='wall-of-sand',water='wall-of-water',wind='wind-wall';
const gas='stinking-cloud',sleet='sleet-storm',hunger='hunger-of-hadar';
const ids=[sand,water,wind,gas,sleet,hunger];
const active=(s,place)=>S.active(s,place).filter(x=>ids.includes(x.spell));
// Pass the current measured rays without storing closures in the journal.
function rule(config){
  const data={level:3,seconds:60,...config};
  const {id,level,spec}=S.rule(data);
  function handler(lookup){
    function read(scene){
      const inspect=(s,a,f)=>config.inspect(s,a,f,scene);
      return S.rule({...data,inspect}).handler(lookup);
    }
    const bind=(s,q,scene,...args)=>read(scene).bind(s,q,scene,...args);
    const finish=(s,n,scene,...args)=>read(scene).finish(s,n,scene,...args);
    return {id,level,spec,kind:'local-effect',bind,finish};
  }
  return {id,level,spec,handler};
}
function straight(a,f,width){
  check(a.ground===true&&a.clearance===true&&a.shape==='line'&&['q','r'].includes(a.axis)&&
    Number.isInteger(a.feet)&&a.feet>=5&&a.feet<=30&&a.feet%5===0);
  const start=f.aim(a.start,undefined,true),cells=[];
  for(let j=0;j<width;j++)for(let i=0;i<a.feet/5;i++){
    const at=f.cell(S.offset(start,a.axis==='q'?i:j,a.axis==='q'?j:i));
    if(i)check(f.map.edge(cells.at(-1),at)||f.map.edge(at,cells.at(-1)));
    if(j)check(f.map.edge(cells[i],at)||f.map.edge(at,cells[i]));
    cells.push(at);
  }
  return cells;
}
function contains(row,p){
  const t=row.surface;
  return row.spell===water?t.panes.some(x=>x.hp!==0&&S.same(x.cell,p)):S.has(t.cells,p);
}
function perception(s,id){
  const u=subject(s,id),position=u.position;
  location(s,u.place);
  const inside=active(s,u.place).filter(x=>contains(x,position));
  const blind=inside.some(x=>x.spell===sand||x.spell===hunger&&S.has(x.surface.whole,position));
  return {blinded:blind&&!immunities(s,id).has('blinded'),
    obscured:inside.some(x=>[gas,sleet].includes(x.spell)),
    suppressLight:inside.some(x=>x.spell===hunger)};
}
function trace(s,place,path){
  const map=graph(location(s,place));
  check(Array.isArray(path)&&path.length>=2);
  for(const [i,p] of path.entries()){
    map.position(S.point(p));
    if(i)check(map.edge(path[i-1],p)||map.edge(p,path[i-1]));
  }
  const zones=active(s,place),rows=[];
  for(const link of zones){
    const cells=path.filter(p=>contains(link,p));
    if(cells.length)rows.push({link,cells});
  }
  return rows;
}
function sight(s,place,path,base){
  const ray=S.sight(s,place,path,base);
  for(const {link} of trace(s,place,path)){
    if([sand,sleet,gas].includes(link.spell))ray.visible=false;
    if(link.spell===water&&link.surface.panes.some(x=>x.hp>0&&S.has(path,x.cell)))
      return {clear:false,visible:false,cover:Infinity};
  }
  return ray;
}
function step(s,e,draw){
  sync(s,e);
  const u=subject(s,e.actor),place=u.place,from=u.position,to=S.point(e.to);
  const site=location(s,place),conditions=active(s,place).filter(x=>contains(x,to));
  const link=site.links.find(x=>S.same(x.from,from)&&S.same(x.to,to));
  check(link?.walk);
  let factor=1;
  const entries=[];
  for(const row of conditions){
    if(row.spell===wind)check(require('../spell-levels/3/wind-wall.cjs').passes(u));
    if(row.spell===water)check(!row.surface.panes.some(x=>x.hp>0&&S.same(x.cell,to)));
    if(row.spell===sand)factor=3;
    if([water,hunger].includes(row.spell)||row.spell===sleet&&S.has(row.surface.ground,to))
      factor=Math.max(2,factor);
    if(row.spell===sleet&&!contains(row,from))entries.push(row);
  }
  check(entries.length<=1);
  let adjusted=s;
  if(e.kind==='walk'&&factor>1&&!require('../spell-levels/4/freedom-of-movement.cjs').active(s,e.actor)){
    const floor=Object.values(s.areas??{}).some(x=>S.here(x,place)&&x.difficult&&S.has(x.cells,to));
    const other=S.active(s,place).filter(x=>['blade-barrier','wall-of-thorns'].includes(x.spell)&&S.has(x.surface.cells,to));
    check(!other.some(x=>x.spell==='wall-of-thorns')&&
      !(factor===3&&(floor||other.length||conditions.some(x=>[water,hunger,sleet].includes(x.spell)))));
    if(!floor&&!other.length){
      const links=site.links.map(x=>x===link?{...x,feet:x.feet*factor}:x);
      adjusted={...s,places:{...s.places,[place]:{...site,links}}};
    }
  }
  const result=S.step(adjusted,e,draw),n=result.world;
  if(adjusted!==s)n.places[place]=structuredClone(site);
  if(entries.length&&S.same(n.units[e.actor].position,to)){
    check(!result.events.length&&!n.pendingContacts);
    const src=active(n,place).find(x=>x.instance===entries[0].instance&&x.spell===sleet);
    check(src);
    const storm=require('../spell-levels/3/sleet-storm.cjs');
    const doused=storm.quench(n,src);
    if(src.surface.entered[e.actor]!==e.turn){
      src.surface.entered[e.actor]=e.turn;
      result.events.push(storm.slip(n,src,e.actor,draw));
    }
    if(doused.length)result.events.push({doused});
  }
  return result;
}
module.exports={rule,active,straight,contains,perception,trace,sight,step};

// Gas follows measured openings. Non-spreading spheres and cylinders use
// the reviewed point-to-cell ray, including total cover behind the origin.
function area(s,a,f,scene){
  const center=f.aim(a.center),cylinder=a.spell===sleet;
  let cells;
  if(a.spell===gas){
    const site=require('../spell-levels/3/wind-wall.cjs').gases(s,f.place);
    cells=graph(site).burst(center,20).map(S.point);
  }else{
    cells=f.site.cells.filter(p=>{
      const z=(p.z??0)-center.z;
      if(cylinder?(z<0||z>=4||distance(center,p)>40):distance(center,p)>20)return false;
      const ray=scene.ray(center,p);check(typeof ray?.clear==='boolean');return ray.clear;
    }).map(S.point);
  }
  check(cells.length&&S.has(cells,center));
  const result={center,cells,entered:{},start:{},end:{}};
  if(cylinder){
    check(a.groundReviewed===true&&Array.isArray(a.ground)&&a.ground.every(p=>S.has(cells,S.point(p))));
    result.ground=a.ground.map(S.point);
  }else{
    // Partial coverage and an unaffiliated creature larger than a single
    // measured cell require host review. Never equate contact with engulfment.
    check(a.coverageReviewed===true&&Array.isArray(a.fringe)&&a.fringe.every(p=>S.has(cells,S.point(p))));
    result.whole=cells.filter(p=>!S.has(a.fringe,p));
  }
  return result;
}
function boundary(s,e,id,kind){
  const src=S.source(s,e,id),u=subject(s,e.actor);
  check(e.actor===s.turn.active&&e.kind===kind&&['start','end'].includes(kind)&&
    !u.dead&&u.kind!=='object'&&(u.width??1)===1&&contains(src,u.position)&&src.surface[kind][e.actor]!==e.turn);
  const world=structuredClone(s),link=S.source(world,e,id);
  link.surface[kind][e.actor]=e.turn;
  world.revision++;
  return {world,link};
}
function illumination(s,place,cell,base){
  graph(location(s,place)).position(S.point(cell));
  return active(s,place).some(x=>x.spell===hunger&&contains(x,cell))?'none':base;
}
Object.assign(module.exports,{area,boundary,illumination});
