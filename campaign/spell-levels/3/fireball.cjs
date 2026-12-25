// PHB 2014 pp. 204, 241. The reviewed path graph supplies openings even
// when the straight ray from the origin would not reach around a corner.
'use strict';
const W=require('../../spell-world/targets.cjs');
const {key,distance,graph}=require('../../spell-world/geometry.cjs');
const {ignite}=require('../../spell-world/ignition.cjs');
const check=ok=>{if(!ok)throw Error('Invalid Fireball geometry.')};
function spec({rank}){
  check(Number.isSafeInteger(rank)&&rank>=3&&rank<=7);
  return {target:{kind:'point',range:150,sight:false},material:{id:'guano-and-sulfur'},
    save:{ability:'dex',half:true},damage:{type:'fire',count:rank+5,sides:6}};
}
function bind(scene,actor,target,targets,point){
  check(point&&Array.isArray(scene.links)&&Array.isArray(targets)&&!targets.length);
  const caster=scene.entities.find(u=>u.id===actor);
  check(caster&&scene.knownPoint(actor,point)&&distance(caster.position,point)<=target.range);
  const ray=scene.ray(caster.position,point);
  check(ray&&typeof ray.clear==='boolean');
  const origin=ray.clear?point:scene.impact?.(caster.position,point);
  check(origin);
  const b=W.bind(scene,actor,target,[],origin);
  if(!ray.clear){
    check(Object.keys(point).every(k=>['q','r','z'].includes(k))&&
      [point.q,point.r,point.z??0].every(Number.isSafeInteger)&&scene.cells.some(c=>key(c)===key(point)));
    b.requested={q:point.q,r:point.r,z:point.z??0};
  }
  const cells=graph(scene).burst(origin,20);
  const area=new Set(cells.map(key));
  b.result={ids:[],cells,cover:[],ignite:[]};
  for(const u of scene.entities){
    if(!area.has(key(u.position)))continue;
    if(u.kind==='object'){
      if(ignite({...u}))b.result.ignite.push(u.id);
      continue;
    }
    const line=scene.ray(origin,u.position,u.id);
    check(line&&typeof line.clear==='boolean');
    const cover=line.clear?line.cover:scene.bentCover?.(origin,u.position,u.id);
    check([0,2,5].includes(cover));
    b.result.ids.push(u.id);b.result.cover.push(cover);
    b.positions.push({q:u.position.q,r:u.position.r,z:u.position.z??0});
  }
  return b;
}
function preview(scene,actor,target,point){
  const {result}=bind(scene,actor,target,[],point);
  return {ids:result.ids.filter(id=>scene.known(actor,id)),cells:result.cells.filter(c=>scene.knownPoint(actor,c))};
}
module.exports=Object.freeze({id:'fireball',level:3,spec,bind,preview});
