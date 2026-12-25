'use strict';
// Desktop-only geometric veto. Only the reader decides where an actor may go.
// All rectangles use local [left, top, width, depth] in half feet.
const {unitsPerSquare:step, inward} = require('../coordinates.cjs');
const overlaps = ([x,y,w,d],[a,b,u,v]) => x < a+u && x+w > a && y < b+v && y+d > b;
const pair = p => Array.isArray(p) && p.length===2 && p.every(Number.isFinite);
function check(ok) {
  if (!ok) throw new RangeError('Invalid clearance reference');
}
function box(a,b,r) {
  check(pair(a) && pair(b) && Number.isFinite(r) && r>0);
  return [Math.min(a[0],b[0])-r,Math.min(a[1],b[1])-r,
    Math.abs(a[0]-b[0])+2*r,Math.abs(a[1]-b[1])+2*r];
}
function clearance(room,{occupied=[],interactions=[]}={}) {
  const samples=new Map(room.samples.map(s=>[String(s.at),s]));
  check(samples.size===room.samples.length);
  const zones=[],sides=new Map();
  const add=(type,rect)=>zones.push(Object.freeze({type,rect:Object.freeze(rect)}));
  for (const at of occupied) {
    const s=samples.get(String(at));
    check(s && !s.solid);
    add('occupied',box(s.point,s.point,step/2));
  }
  for (const {action,side,point} of interactions) {
    check(typeof action==='string' && action && !sides.has(action));
    // A free-standing or supported object can derive its approach from the
    // fitted face. A surveyed point always needs a cardinal direction.
    check(side===undefined ? point===undefined : typeof side==='string' && Object.hasOwn(inward,side));
    sides.set(action,side);
    // Some readers bind only the usable side, without a surveyed position.
    // In that case the solver must reserve the approach at the chosen face.
    if (point!==undefined) {
      check(pair(point));
      add('interaction',box(point,point.map((v,i)=>v+2*inward[side][i]),1));
    }
  }
  for (const c of room.contacts) {
    if (!c.point) { check(c.measure.kind==='named'); continue; }
    const s=samples.get(String(c.at));
    check(s && !s.solid && pair(c.point) && s.point.every((v,i)=>v===c.point[i]));
    const {aperture,normal,kind}=c.measure;
    if (kind==='cardinal') {
      check(pair(normal));
      const edge=aperture?.center ?? c.point.map((n,i)=>n-normal[i]*step/2);
      const radius=(aperture?.span ?? step/2)/2;
      add('entrance',box(c.point,edge,radius));
    }
    add(c.mode==='stairs'?'stairs':'landing',box(c.point,c.point,2));
  }
  const visited=new Set();
  for(const s of samples.values()) {
    if(s.solid) continue;
    add('center',box(s.point,s.point,1));
    for(const at of s.neighbors) {
      const peer=samples.get(String(at));
      check(peer && !peer.solid && peer.neighbors.some(q=>String(q)===String(s.at)));
      const key=[String(s.at),String(at)].sort().join('/');
      if(!visited.has(key)) add('path',box(s.point,peer.point,1));
      visited.add(key);
    }
  }
  Object.freeze(zones);
  function why(rect,layer='floor') {
    check(Array.isArray(rect) && rect.length===4 && rect.every(Number.isFinite) &&
      rect[2]>0 && rect[3]>0 && ['floor','high','rug'].includes(layer));
    // Flush textiles may cross walking lines. High attachments may pass
    // above heads. Neither may cover an opening or a landing.
    for (const {type,rect:r} of zones) {
      if (layer!=='floor' && !['stairs','landing','entrance'].includes(type)) continue;
      if (overlaps(r,rect)) return type;
    }
    return null;
  }
  return Object.freeze({zones,why,permits:(action,side)=>!sides.has(action)||sides.get(action)===side});
}
module.exports={clearance,overlaps};
