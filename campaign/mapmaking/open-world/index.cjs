'use strict';
const load=()=>require('./world.json');
const defaults=require('./ivlis.cjs').registration;
const address=([x,y],frame=defaults)=>[frame.layer,y,frame.east-x];
function local([layer,y,column],frame=defaults){
 if(layer!==frame.layer)throw Error('Unexpected surface');
 return [frame.east-column,y];
}
module.exports={load,address,local};

// Read-only effective surfaces. Permission is local to a surface. The water
// plane and bed are present under the span but grant no standard walking.
function surfaces(world,xy){
 const t=world.tiles[xy];
 if(!t)return [];
 const top={id:t.surface,z:t.z,walk:t.walk,sight:t.sight,material:t.material,corners:t.corners};
 if(t.waterZ===undefined)return [top];
 const bed={id:'bed:'+xy,z:t.bedZ,walk:false,sight:false,material:'bed',corners:t.bedCorners};
 return t.material==='deck'?[top,{id:'water:'+xy,z:t.waterZ,walk:false,sight:true,material:'water',corners:Array(4).fill(t.waterZ)},bed]:[top,bed];
}
function canStep(world,from,to){
 const tile=id=>world.tiles[id.slice(id.indexOf(':')+1)];
 const a=tile(from),b=tile(to);
 if(!a?.walk||!b?.walk||a.surface!==from||b.surface!==to)return false;
 const dx=b.x-a.x,dy=b.y-a.y;
 if(Math.abs(dx)+Math.abs(dy)!==1)return false;
 if((a.material==='deck')!==(b.material==='deck')){
  if(dy||a.y<world.crossing.first||a.y>world.crossing.last)return false;
  const end=a.material==='deck'?b:a;
  if(![world.anchors.near[0],world.anchors.far[0]].includes(end.x))return false;
 }
 return !world.walls.some(w=>String(w)===String([a.x,a.y,dx,dy])||String(w)===String([b.x,b.y,-dx,-dy]));
}
module.exports.surfaces=surfaces;
module.exports.canStep=canStep;
