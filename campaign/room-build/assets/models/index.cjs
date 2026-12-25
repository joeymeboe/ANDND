'use strict';
const {finish,withDetail,palette}=require('./finish.cjs');
const {unpack,check,round}=require('../conversions/mesh.cjs');
const origin=require('../conversions/converted.json');

function build() {
  const originals=[...require('./carved.cjs').collection(),
    ...require('./furniture.cjs').collection(),...require('./fixtures.cjs').collection()];
  const ids=new Set();
  return [...originals,...origin.models.map(finish)].map(m=>{
    check(!ids.has(m.id),'Repeated model ID');
    ids.add(m.id);
    return withDetail(m);
  }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}

// Match the existing renderer palette without mutating its color map.
// Bake only the individual pieces already selected by the observer filter.
const rgb=s=>Array.from(Buffer.from(s,'hex'));
function nearest(hex,colors) {
  const source=rgb(hex);
  let match,score=Infinity;
  for(const key of Object.keys(colors).sort()) {
    const target=rgb(colors[key]);
    const distance=source.reduce((s,x,i)=>s+(x-target[i])**2,0);
    if(distance<score){score=distance;match=key;}
  }
  check(match,'No material match');
  return match;
}
function piece(model,center,turn,colors,detail='near') {
  check(['near','far'].includes(detail)&&model.rotations.includes(turn)&&Array.isArray(center)&&
    center.length===3&&Array.from(center).every(Number.isFinite),'Invalid model transform');
  const geometry=detail==='near'?model.geometry:model.far;
  const keys=Object.fromEntries(Object.entries(geometry.colors).map(([k,v])=>[k,nearest(v,colors)]));
  const [c,s]=[[1,0],[0,1],[-1,0],[0,-1]][turn];
  function apply([x,y,z]){
    const h=round(center[2]+z);
    check(h>=0&&h<=18,'Unsupported model elevation');
    return [round(center[0]+c*x-s*y),round(center[1]+s*x+c*y),h];
  }
  const points=geometry.positions.map(apply);
  return {faces:geometry.triangles.map(([a,b,c,m])=>({
    points:[points[a],points[b],points[c]], material:keys[m]
  }))};
}
module.exports=Object.freeze({build,piece,palette});

