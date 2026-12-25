'use strict';
// XGE p. 168. Measured cardinal footprint with a reviewed floor surface.
// Water spreads from the footprint along the permitted ground graph.
const {check}=require('../../spell-rulings/host.cjs');
const {instant}=require('../../spell-rulings/instant.cjs');
const {measured,victims,hit}=require('../../spell-rulings/bursts.cjs');
const {graph,key}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const id='tidal-wave',level=3;
function inspect(s,q,scene,a){
  measured(s,q,scene,a);
  const {point:p,direction:d,length,width,height}=a;
  check(a.flatGround===true&&Number.isInteger(d.q)&&Number.isInteger(d.r)&&Math.abs(d.q)+Math.abs(d.r)===1);
  for(const [x,max] of [[length,30],[width,10],[height,10]])check(x>=5&&x<=max&&x%5===0);
  bind(scene,q.actor,{kind:'point',range:120,sight:false},[],p);
  const cells=scene.cells.filter(v=>{
    const x=v.q-p.q,y=v.r-p.r,z=(v.z??0)-(p.z??0);
    const l=x*d.q+y*d.r,w=y*d.q-x*d.r;
    return l>=0&&l*5<length&&w>=0&&w*5<width&&z>=0&&z*5<height&&scene.ray(p,v).clear;
  });
  const g=graph(restricted(s,a.place)),wet=new Set();
  for(const v of cells)if((v.z??0)===(p.z??0)){
    for(const x of g.burst(v,30)){
      check((x.z??0)===(p.z??0));wet.add(key(x));
    }
  }
  const flames=[];
  for(const [k,u] of Object.entries(s.units))if(u.kind==='object'&&u.place===a.place&&
    u.burning&&!u.destroyed&&wet.has(key(u.position))){
    check(typeof u.protected==='boolean');if(!u.protected)flames.push(k);
  }
  return {cells,ids:victims(s,scene,a,p,cells,'dex'),flames};
}
function apply(s,c,plan,dc,draw,scene){
  const events=hit(s,c,plan.ids,'dex','bludgeoning',4,8,dc,draw,scene,true);
  for(const id of plan.flames)s.units[id].burning=false;
  return {events,extinguished:plan.flames};
}
const handler=lookup=>instant({id,level,components:'VSM',range:120,material:{id:'water-drop'},save:true,inspect,apply},lookup);
module.exports=Object.freeze({id,level,handler});
