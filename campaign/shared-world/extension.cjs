'use strict';
// Companion geography is signed with the reader. The original pack identity
// and [layer,south,west] keys remain valid for historical journals.
const {check}=require('../rules-expansion/record.cjs');
const same=(a,b)=>String(a)===String(b);
function attach(data){
  const {pack,environment}=data;
  const env=environment.areas['village-1'];
  if(!env||pack.id!=='pool-road-preview')return;
  const land=require('../mapmaking/open-world/world.json');
  const {west,entry,continuation}=land.anchors;
  const edge=pack.links.find(l=>l.id==='leg-1'),back=pack.links.find(l=>l.id==='back-leg-1');
  check(land.village.pin===env.pin&&same(edge.at,west)&&same(back.arrival,west)&&
    same(env.anchors[edge.id].at,west)&&land.tiles[entry].walk&&land.tiles[continuation].walk);
  // The old named journey now starts only after the measured crossing.
  edge.at=back.arrival=env.anchors[edge.id].at=continuation;
  const [x,y,w,h]=env.land.bounds;
  env.land={...env.land,...land,bounds:[Math.min(x,land.bounds[0]),Math.min(y,land.bounds[1]),w,h]};
  env.cells.push(...land.cells);
  env.walls.push(...land.walls);
  check(new Set(env.cells.map(String)).size===env.cells.length);
  return land;
}
// A ray may pass above non-walkable open water. Tree crowns and lot
// footprints block it. Only the extension supplies this independent mask.
function sight(land,xy){
  if(!land?.tiles)return null;
  return (a,b)=>{
    const [x,y]=xy(a),[u,v]=xy(b),nx=Math.abs(u-x),ny=Math.abs(v-y);
    const dx=Math.sign(u-x),dy=Math.sign(v-y);
    const clear=(i,j)=>land.tiles[[x+i*dx,y+j*dy]]?.sight===true;
    if(!land.tiles[[x,y]]||!land.tiles[[u,v]])return null;
    let i=0,j=0;
    while(i<nx||j<ny){
      const d=(2*i+1)*ny-(2*j+1)*nx;
      if(d===0&&(!clear(i+1,j)||!clear(i,j+1)))return false;
      if(d<=0)i++;
      if(d>=0)j++;
      if(!clear(i,j))return false;
    }
    return true;
  };
}
module.exports={attach,sight};
