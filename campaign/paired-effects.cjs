'use strict';
// Supplemental measured party signals. The caller has already restricted
// both endpoints to present party members in the same measured room.
// Only the ordinary reciprocal geometry predicate may certify each edge.
const {isDeepStrictEqual:equal}=require('node:util');
const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isSafeInteger);
function line(sender,target,feet,linked,max){
  const a=sender.position,b=target.position;
  if(feet!==5||!point(a)||!point(b)||a[0]!==b[0]||sender.place!==target.place||
    !sender.seen?.includes(sender.place)||!Array.isArray(sender.cells))return false;
  const dx=b[1]-a[1],dy=b[2]-a[2],steps=Math.abs(dx)+Math.abs(dy);
  if(dx&&dy||steps<2||steps*feet>max)return false;
  let from=a;
  for(let n=1;n<=steps;n++){
    const to=[a[0],a[1]+n*Math.sign(dx),a[2]+n*Math.sign(dy)];
    if(n<steps&&!sender.cells.some(cell=>equal(cell,to)))return false;
    if(!linked(from,to)||!linked(to,from))return false;
    from=to;
  }
  return true;
}
const mindLine=(a,b,feet,linked)=>line(a,b,feet,linked,30);
// PHB 2014 p.259. Same cap as spell-build/integration/knowledge.cjs.
// Never infer wall penetration or permission from range alone.
const messageLine=(a,b,feet,linked)=>line(a,b,feet,linked,120);

// A spell crosses the surveyed grid directly. A walk around a corner
// cannot establish line of effect. Match combat-space's integer supercover
// and square distance, checking both sides of each crossed boundary.
function clearLine(a,b,feet,max,linked){
  if(!point(a)||!point(b)||a[0]!==b[0]||feet!==5||!Number.isSafeInteger(max))return false;
  const dx=b[1]-a[1],dy=b[2]-a[2],nx=Math.abs(dx),ny=Math.abs(dy);
  const range=feet*Math.max(nx,ny);
  if(!range||range>max)return false;
  const both=(p,q)=>linked(p,q)&&linked(q,p);
  const pos=(i,j)=>[a[0],a[1]+i*Math.sign(dx),a[2]+j*Math.sign(dy)];
  let i=0,j=0,p=a;
  while(i<nx||j<ny){
    const d=(2*i+1)*ny-(2*j+1)*nx;
    if(d<=0)i++;
    if(d>=0)j++;
    const next=pos(i,j);
    if(d===0){
      const u=pos(i-1,j),v=pos(i,j-1);
      if(!both(p,u)||!both(p,v)||!both(u,next)||!both(v,next))return false;
    }else if(!both(p,next))return false;
    p=next;
  }
  return true;
}
module.exports=Object.freeze({mindLine,messageLine,clearLine});
