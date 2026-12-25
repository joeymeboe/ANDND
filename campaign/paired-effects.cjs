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
module.exports=Object.freeze({mindLine,messageLine});
