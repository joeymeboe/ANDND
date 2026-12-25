// PHB 2014 p. 214. Two surveyed 5-foot lanes per vertical ring. The host
// approves the grid projection, ground, height clearance and each crossing.
'use strict';
const S=require('../../spell-world/surfaces.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {graph,key}=require('../../spell-world/geometry.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const {restricted,land}=require('../../spell-world/space.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const id='arcane-gate',directions={north:[0,-1],south:[0,1],east:[1,0],west:[-1,0]};
function ring(map,point,facing){
  check(Object.hasOwn(directions,facing));
  const [dq,dr]=directions[facing];
  const cells=[point,S.offset(point,Math.abs(dr),Math.abs(dq))];
  const front=cells.map(p=>S.offset(p,dq,dr));
  for(const [i,p] of cells.entries())check(map.edge(front[i],p)||map.edge(p,front[i]));
  return {point,facing,cells,front};
}
function inspect(s,a,f){
  const rings=[a.near,a.far].map(({point,facing,ground,clearance},i)=>{
    check(ground===true&&clearance===true);
    return ring(f.map,f.aim(point,i?500:10,true),facing);
  });
  const cells=rings.flatMap(r=>r.cells);
  check(new Set(cells.map(key)).size===4);
  return {rings,failed:f.creatures(cells).length>0};
}
function create(s,link,{rings}){link.surface.rings=rings}
function rotate(s,e){
  const src=S.source(s,e,id),u=subject(s,e.actor),map=graph(location(s,u.place));
  check(src.caster===e.actor&&s.turn.active===e.actor&&s.turn.bonus===true&&
    traits(s,e.actor).canAct&&Array.isArray(e.facing)&&e.facing.length===2&&e.clearance===true);
  const old=src.surface.rings,rings=old.map((r,i)=>ring(map,r.point,e.facing[i]));
  const cells=rings.flatMap(r=>r.cells);
  check(new Set(cells.map(key)).size===4&&rings.some((r,i)=>r.facing!==old[i].facing)&&
    !Object.values(s.units).some(x=>x.place===u.place&&x.occupies!==false&&S.has(cells,x.position)));
  const n=structuredClone(s);
  S.source(n,e,id).surface.rings=structuredClone(rings);
  n.turn.bonus=false;n.revision++;return n;
}
// Called for a single reviewed edge, not a free teleport from anywhere.
// A back-side approach simply moves across the original ground.
function cross(s,e){
  const {rings,place}=S.source(s,e,id).surface,u=subject(s,e.actor);
  const map=graph(restricted(s,place)),to=S.point(e.to),edge=map.edge(u.position,to);
  check(edge?.walk&&e.permitted===true&&e.fits===true&&['walk','forced'].includes(e.kind)&&
    !s.spellPath&&Object.values(s.areas??{}).every(a=>!S.here(a,place)||!a.onEntry&&!a.barrier&&!a.difficult)&&
    !S.active(s,place).some(x=>x.instance!==e.instance));
  const side=rings.findIndex(r=>S.has(r.cells,to));
  check(side>=0);
  const a=rings[side],b=rings[1-side],lane=a.cells.findIndex(p=>S.same(p,to));
  const through=S.same(a.front[lane],u.position),[dq,dr]=directions[a.facing];
  check(through||S.same(S.offset(to,-dq,-dr),u.position));
  if(e.kind==='walk')check(s.turn.active===e.actor&&u.kind!=='object'&&!u.dead&&u.hp>0&&
    traits(s,e.actor).canMove&&Number.isSafeInteger(u.remaining)&&u.remaining>=edge.feet);
  else check(Number.isSafeInteger(e.feet)&&e.feet>=edge.feet);
  const dest=through?b.front[lane]:to;
  if(through)check(map.edge(b.cells[lane],dest)?.walk);
  const stride=e.kind==='walk'&&s.stride;
  const stage=stride?S.localStep(s,place,t=>require('../../spell-world/stride.cjs')
    .leg(t,restricted(t,place),e.revision,to)).world:s;
  const {arrived,state}=land(stage,stage.revision,place,[{id:e.actor,position:dest}]);
  check(arrived);
  if(stride){
    state.revision=stage.revision;
    return S.localStep(state,place,t=>({world:require('../../spell-world/stride.cjs').refresh(t)})).world;
  }
  if(e.kind==='walk')state.units[e.actor].remaining-=edge.feet;
  return state;
}
function visible(s,place,observer){
  return S.active(s,place).filter(x=>x.spell===id).flatMap(x=>x.surface.rings.filter(r=>{
    const [dq,dr]=directions[r.facing];
    return (observer.q-r.point.q)*dq+(observer.r-r.point.r)*dr>0;
  }).map(r=>S.point(r.point)));
}
module.exports={...S.rule({id,range:500,inspect,create}),rotate,cross,visible};
