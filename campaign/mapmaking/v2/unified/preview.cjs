'use strict';
// Authoring only. This projects the selected sheet in full and does not
// authorize any discovery, choice or dispatch in a player session.
const {createHash}=require('node:crypto');
const {colors,shapes}=require('../../../room-art31.cjs');
const {index}=require('../../../continuous-space.cjs');
const models=[...require('../../../room-build/assets/extension/storage.cjs').collection(),
  ...require('../../../room-build/assets/models/furniture.cjs').collection()];
const stock=Object.fromEntries(['small-chest','chair','table-small','border-rug'].map(id=>{
  const model=models.find(m=>m.id===id);
  return [model.kind,model];
}));
const hex=(parts,n)=>createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,n);
function frame(geo,at,width=390){
  const space=index(geo),layer=at[0],base=[layer,0,0];
  if(!space.cell(at)?.walkable||space.issues.length)throw Error('Invalid preview position');
  const key=hex([geo.revision,layer],24),floor={v:1,key,offset:[0,0],world:space.origin(base),cells:[],walls:[]};
  const orbit={v:1,points:[space.point(at,base)],xyz:[],tri:[],rgb:[],lights:[],cuts:[]};
  const vertices=new Map(),palette=new Map(),portals=[],picks=[];
  function vertex(p){
    const k=String(p);
    if(!vertices.has(k))vertices.set(k,orbit.xyz.push(p)-1);
    return vertices.get(k);
  }
  function triangle(points,color){
    if(!palette.has(color))palette.set(color,orbit.rgb.push(color.match(/../g).map(x=>parseInt(x,16)))-1);
    orbit.tri.push([...points.map(vertex),palette.get(color),-1]);
  }
  const terrain={faces:[]},art=shapes(terrain);
  for(const p of Object.values(geo.places))for(const c of p.cells){
    if(c.at[0]!==layer)continue;
    const [x,y]=space.point(c.at,base),[,i,j]=c.at;
    const tile=d=>[[x-d,y-d,0],[x+d,y-d,0],[x+d,y+d,0],[x-d,y+d,0]];
    art.poly(tile(.49),(i+j)%2?'stone':'slab','floor');
    for(const [di,dj] of [[0,1],[1,0],[0,-1],[-1,0]]){
      if(!space.cell([layer,i+di,j+dj]))
        art.box(x-dj*.5,y+di*.5,0,dj?.048:1,di?.048:1,.09,'slate','edge');
    }
  }
  for(const face of terrain.faces)triangle(face.points,geo.swatch?.[face.material]??colors[face.material]);
  for(const p of geo.placements){
    if(p.at[0]!==layer)continue;
    const [cx,cy]=space.point(p.at,base),start=orbit.tri.length;
    let x=cx,y=cy,height,kind=p.kind;
    if(p.model!=null){
      // Fitted meshes already carry their dimensions, in half feet.
      const lib=require('../../autonomous63/stock.cjs').library(),model=lib.get(p.model);
      const z=p.baseZ??0,offset=p.offsetXY??[0,0];
      if(!Array.isArray(offset)||offset.length!==2||!offset.every(Number.isFinite))
        throw Error('Invalid fitted offset');
      x+=offset[0]/10;y+=offset[1]/10;
      const piece=lib.piece(p.model,[0,0,z],p.turn??0,colors);
      for(const face of piece.faces)
        triangle(face.points.map(([a,b,c])=>[x+a/10,y+b/10,.008+c/10]),colors[face.material]);
      height=(z+model.height)/10;
      kind??=model.kind;
    }else{
      const model=stock[p.kind],{positions,triangles,colors:swatch}=model.geometry;
      const scale=Math.min(.1,.92/Math.max(...model.footprint));
      const pts=positions.map(([a,b,c])=>[x+a*scale,y+b*scale,.008+c*scale]);
      for(const [a,b,c,m] of triangles)triangle([pts[a],pts[b],pts[c]],swatch[m]);
      height=model.height*scale;
    }
    const actions=geo.actions.filter(a=>a.prop===p.id);
    if(!actions.length)continue;
    const point=orbit.points.push([x,y,height+.12])-1;
    const label=kind[0].toUpperCase()+kind.slice(1);
    const handles=actions.map(a=>portals.push({choice:a.id,point,label:actions.length===1?label:a.id,
      at:null,available:true,steps:[]})-1);
    picks.push({label,portals:handles,ranges:[[start,orbit.tri.length-start]]});
  }
  return {vector:1,width,height:276,floor,orbit,actors:[0],portals,picks,
    walk:{v:1,key:hex([key,at],16),party:[{point:0,slot:'hero'}],routes:[]}};
}
module.exports={frame};
