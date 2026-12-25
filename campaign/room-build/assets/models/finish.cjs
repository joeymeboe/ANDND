'use strict';
const {bounds,normal,pack,unpack,round,check}=require('../conversions/mesh.cjs');
const palette=Object.freeze({
  'oak-dark':'3d2528','oak-shadow':'512e2a',oak:'75402d','oak-mid':'8f5034','oak-light':'af7144',
  bronze:'754124',brass:'cf9142','brass-light':'f3c56e',iron:'34343f',charcoal:'211e2b',
  basalt:'444350',slate:'66636b',stone:'8a8382','stone-light':'aca199',mortar:'544e56',
  wine:'7d2638',madder:'a23c3f',scarlet:'c85c3b',tapestry:'714052',teal:'215058',
  felt:'27726e',dusk:'344d66',velvet:'422c49',linen:'ddc49a',parchment:'f9e0ae',
  ivory:'fff1cb',umber:'603528',amber:'f2ac36',copper:'b15733',glass:'5da9bb',
  'glass-light':'99d9cf',flame:'ffedac',ember:'e74724',honey:'ff8c25',bone:'c7975f'
});
function paint(hex) {
  const a=Buffer.from(hex,'hex');
  let best,score=Infinity;
  for(const [id,color] of Object.entries(palette)) {
    const b=Buffer.from(color,'hex');
    const err=(a[0]-b[0])**2+1.3*(a[1]-b[1])**2+(a[2]-b[2])**2;
    if(err<score){score=err;best=id;}
  }
  return best;
}
function finish(model) {
  const colors={}, materials={};
  for(const [k,hex] of Object.entries(model.geometry.colors)){
    const id=paint(hex);colors[id]=palette[id];materials[k]=id;
  }
  const faces=unpack(model).map(f=>({...f,material:materials[f.material]}));
  return {...model,geometry:pack(faces,colors)};
}
// Authored distance variants keep the joints and outlines. Only the sampling
// resolution changes. Retain the same footprint and anchor coordinates.
function reduce(model) {
  if(!model.far){
    // Imported meshes already have few faces. Cull only downward horizontal
    // undersides for the elevated cameras, never a leg, trim or outward side.
    const faces=unpack(model).filter(f=>{
      const [x,y,z]=normal(f.points);
      return !(z<0 && Math.hypot(x,y)<-z*1e-4);
    });
    return pack(faces,model.geometry.colors);
  }
  const faces=unpack({...model,geometry:model.far}), b=bounds(faces);
  const {min,max}=model.bounds;
  const adjusted=faces.map(f=>({...f,points:f.points.map(p=>
    p.map((v,i)=>round(min[i]+(v-b.min[i])*(max[i]-min[i])/(b.max[i]-b.min[i]))))}));
  return pack(adjusted,model.far.colors);
}
function withDetail(model) {
  const far=reduce(model);
  const b=bounds(unpack({...model,geometry:far}));
  check(b.min.every((x,i)=>Math.abs(x-model.bounds.min[i])<1e-5 &&
    Math.abs(b.max[i]-model.bounds.max[i])<1e-5),'Detail variant moved bounds');
  return {...model,far};
}
module.exports={palette,finish,withDetail};

