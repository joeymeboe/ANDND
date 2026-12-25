'use strict';
const {inSquares}=require('../../placement/coordinates.cjs');
const {read,check}=require('./surfaces.cjs');
const {build,base}=require('./joinery.cjs');
const {shade}=require('./lighting.cjs');

// The trusted surface names the wall to face. Both rotations share this
// static bearing and the same indices for imagery, actors and markers.
const height=276,pitch=.76;
const bearings={south:Math.PI,north:0,east:-Math.PI/2,west:Math.PI/2};
const corners={northwest:Math.PI/4,northeast:-Math.PI/4,southwest:3*Math.PI/4,southeast:-3*Math.PI/4};
function cameras(preview,edges,width,bearing){
  // A reviewed corner keeps both focal walls on the far side of the
  // camera. Preserve the existing angles for single-wall compositions.
  const corner=Object.hasOwn(corners,bearing);
  const center=corner?corners[bearing]:bearings[bearing],offset=corner ? .33 : .62;
  const angles=[center+offset,center-offset];
  // Same public envelope and zoom for both rotations. No observer, model,
  // route, light or projected marker may translate or resize either camera.
  const envelope={faces:edges.map(({x,y})=>({points:[[x,y,base],[x,y,1.8]]}))};
  const views=angles.map(angle=>({
    sin:Math.sin(angle),cos:Math.cos(angle),pitch,
    fit:preview.fit(envelope,{angle,pitch,width,height,pad:15})
  }));
  const scale=Math.min(...views.map(v=>v.fit.scale));
  return views.map(({sin,cos,pitch,fit})=>{
    function project(p){
      const [x,y,d]=fit.project(p);
      return [width/2+(x-width/2)*scale/fit.scale,height/2+(y-height/2)*scale/fit.scale,d];
    }
    return {sin,cos,pitch,scale,project,width};
  });
}

function projector(camera,contains){
  return function project(position){
    const p=inSquares(position);
    check(contains(p)&&p[2]>=0&&p[2]<=1.8);
    const [x,y]=camera.project(p);
    check(x>=0&&x<camera.width&&y>=0&&y<height);
    return [x,y].map(n=>Math.round(n*100)/100);
  };
}

// Closely grouped candles should give separate pools of warm light rather
// than one clipped highlight. Preserve the footprint of isolated sources.
function separateLights(lamps){
  return lamps.map(l=>{
    let overlap=0;
    for(const other of lamps){
      if(other===l||other.warm!==l.warm)continue;
      const d=Math.hypot(...l.at.map((n,i)=>n-other.at[i]));
      const reach=Math.min(l.radius,other.radius);
      overlap+=Math.max(0,1-d/reach);
    }
    return {...l,radius:l.radius/Math.sqrt(1+3.5*overlap)};
  });
}

function create({art=require('../../../room-art31.cjs'),preview=require('../../../room-preview31.cjs'),
                 indexed=require('../indexed-png.cjs')}={}){
  function render(visible,width){
    check(width===320||width===390);
    const slice=read(visible,art.colors);
    slice.lamps=separateLights(slice.lamps);
    const pair=cameras(preview,slice.edges,width,slice.bearing).map(camera=>{
      const mesh=build(art,slice,camera);
      const view={width:width*2,height:height*2,scale:camera.scale*2,project(p){
        const [x,y,d]=camera.project(p);return [2*x,2*y,d];
      }};
      const rgba=shade(preview.raster(mesh,view),view,camera,slice,mesh.standing);
      const image=indexed.image(width,rgba);
      // The phone never sees wall geometry. Let the host use the cutaway
      // actually drawn, including lowered returns around a concave corner.
      const runs=new Set(mesh.standing.map(w=>[w.x,w.y,w.u,w.v].join(',')));
      const raised=edge=>runs.has(edge.flatMap(p=>inSquares([...p,0]).slice(0,2)).join(','));
      return Object.freeze({image,project:projector(camera,slice.contains),raised});
    });
    // Retain only projection functions and the encoded pair for reuse.
    // The host owns actions, point indices, badges and the final byte check.
    return Object.freeze({width,height,cameras:Object.freeze(pair),views(anchors){
      check(Array.isArray(anchors)&&anchors.length>0&&anchors.length<=8192);
      return pair.map(({image,project})=>({image,points:anchors.map(project)}));
    }});
  }
  return Object.freeze({render});
}
module.exports=Object.freeze({create,render:(visible,width)=>create().render(visible,width)});
