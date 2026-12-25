'use strict';
// Desktop only. Accept the observation reader's admitted surface, never a saved
// map, a place key, a private model catalog or a player-provided camera.
const {colors,shapes}=require('./room-art31.cjs');
const {file}=require('./reply-limits.cjs');
const check=ok=>{if(!ok)throw Error('Room orbit unavailable')};
const round=x=>{
  check(Number.isFinite(x)&&Math.abs(x)<=512);
  return Math.round(x*10000)/10000;
};
function xyz(p){
  check(Array.isArray(p)&&p.length===3);
  return p.map(round);
}
function index(list,max){
  const ids=new Map();
  return value=>{
    const key=value.join(',');
    if(!ids.has(key)){
      check(list.length<max);
      ids.set(key,list.push(value)-1);
    }
    return ids.get(key);
  };
}
function encode(faces,points,lights=[],pieceStarts){
  check(points.length>0&&points.length<=4096&&lights.length<=32);
  const data={v:1,xyz:[],rgb:[],tri:[],cuts:[],points:points.map(xyz),
    lights:lights.map(({at,radius,warm})=>{
      check(radius>0&&radius<=1024&&typeof warm==='boolean');
      return [...xyz(at),round(radius),Number(warm)];
    })};
  const vertex=index(data.xyz,12000),color=index(data.rgb,256),normal=index(data.cuts,1024);
  const materials=new Map();
  let piece=0;
  for(const [i,{points:p,material,cut}] of faces.entries()){
    // Translate the start of each nonempty source piece to an encoded
    // triangle index. Rounded duplicate vertices can discard a face.
    if(pieceStarts?.[piece]===i)pieceStarts[piece++]=data.tri.length;
    check(p.length===3&&data.tri.length<20000);
    if(!materials.has(material)){
      check(Object.hasOwn(colors,material));
      materials.set(material,color(colors[material].match(/../g).map(s=>parseInt(s,16))));
    }
    let wall=-1;
    if(cut){
      check(cut.length===2&&Math.abs(Math.hypot(...cut)-1)<1e-5);
      wall=normal(cut.map(round));
    }
    const [a,b,c]=p.map(row=>vertex(xyz(row)));
    if(a!==b&&b!==c&&a!==c)data.tri.push([a,b,c,materials.get(material),wall]);
  }
  check(data.tri.length);
  pieceStarts?.push(data.tri.length);
  return data;
}

// Keep both exact fallback projections. A camera may not force a previously
// valid response to drop UI, actions, or effects to make room for geometry.
function attach(frame,orbit,limit=file.frame){
  check(frame.views.length===2&&frame.views.every(v=>v.points.length===orbit.points.length));
  if(Buffer.byteLength(JSON.stringify({...frame,orbit}))<=limit)frame.orbit=orbit;
  return frame;
}

function tileAnchors({points,actor,exits}){
  const anchors=points.map(c=>[c.q-actor.q,c.r-actor.r,.04]);
  for(const portal of exits){
    const [x,y]=anchors[portal.at];
    check(portal.point===anchors.length);
    anchors.push([x,y,.78]);
  }
  return anchors;
}
const neighbors=[[1,0],[0,1],[-1,0],[0,-1]];
function tiles(frame,model,original,limits=file){
  try{
    const anchors=tileAnchors(model);
    const {cells,actor,targets}=model;
    if(!cells.some(c=>c.wall)&&original.faces.length<3000){
      attach(frame,encode(original.faces,anchors),limits.frame);
      if(frame.orbit)return;
    }
    // A larger floor uses one plinth per cell and exposed sides only. Its
    // horizontal footprint and movement anchors stay identical at every LOD.
    const known=new Map(cells.map(c=>[[c.q,c.r].join(','),c]));
    const at=(q,r)=>known.get(q+','+r);
    for(const sparse of [false,true]){
      const mesh={faces:[]}, {poly,box}=shapes(mesh);
      for(const {q,r,wall} of cells){
        const x=q-actor.q,y=r-actor.r;
        const top=(l,t,u,v,z,m)=>poly([[x+l,y+t,z],[x+u,y+t,z],[x+u,y+v,z],[x+l,y+v,z]],m,'top');
        const kind=targets.get(q+','+r);
        top(-.5,-.5,.5,.5,0,wall?'slate':kind?'inlay':sparse?((x+y)%2?'plank':'floor'):'oak');
        for(const [u,v] of neighbors)if(!at(q+u,r+v)){
          const a=x+(u-v)*.5,b=y+(v+u)*.5,c=a+v,d=b-u;
          poly([[a,b,0],[c,d,0],[c,d,-.26],[a,b,-.26]],'lead','edge');
        }
        if(wall){
          const adjacent=neighbors.filter(([u,v])=>{const n=at(q+u,r+v);return n&&!n.wall});
          const start=mesh.faces.length;
          box(x,y,0,.98,.98,.55,'stone','wall');
          if(!sparse)top(-.48,-.48,.48,.48,.551,'plaster');
          // A divider with playable neighbors on both sides has no unique inward face.
          if(adjacent.length===1)for(let j=start;j<mesh.faces.length;j++)mesh.faces[j].cut=adjacent[0];
        }else if(kind){
          top(-.44,-.44,.44,.44,.012,'velvet');
          if(kind==='door'){
            top(-.27,-.33,.27,.33,.02,'walnut');
            top(.08,0,.18,.1,.03,'glass');
          }else if(kind!=='shared'){
            for(let j=0;j<4;j++){
              const y0=(j-2)*.18*(kind==='up'?1:-1);
              top(-.3,y0,.3,y0+.155*(kind==='up'?1:-1),.02+j*.046,j%2?'stone':'plaster');
            }
          }
        }else if(!sparse){
          for(let k=0;k<3;k++)top(-.47,k*.31-.46,.47,k*.31-.165,.009,
            ['plank','floor','wood'][(k+Math.abs(x+2*y))%3]);
        }
      }
      attach(frame,encode(mesh.faces,anchors),limits.frame);
      if(frame.orbit)return;
    }
  }catch{/* A refused enhancement keeps the original two views. */}
}
module.exports={tiles,encode,attach};
