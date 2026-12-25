// The host supplies measured cells and approved connections. A missing edge
// is never an invitation to infer a route through a wall or between floors.
'use strict';
const key=p=>[p.q,p.r,p.z??0].join(',');
const check=x=>{if(!x)throw Error('Unmeasured spell geometry.')};
const distance=(a,b)=>5*Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs((a.z??0)-(b.z??0)));
function graph({cells,links}){
  const points=new Map(),paths=new Map();
  for(const p of cells){
    const k=key(p);
    check([p.q,p.r,p.z??0].every(Number.isSafeInteger)&&!points.has(k));
    points.set(k,p);paths.set(k,new Map());
  }
  for(const {from,to,feet,walk,spread} of links){
    const a=key(from),b=key(to);
    check(points.has(a)&&points.has(b)&&a!==b&&distance(from,to)===5&&
      Number.isSafeInteger(feet)&&feet>=5&&typeof walk==='boolean'&&typeof spread==='boolean'&&!paths.get(a).has(b));
    paths.get(a).set(b,{feet,walk,spread});
  }
  function position(p){
    const cell=points.get(key(p));check(cell);return cell;
  }
  function edge(a,b){return paths.get(key(position(a))).get(key(position(b)))}
  function burst(origin,radius){
    check(Number.isSafeInteger(radius)&&radius>=0&&radius<=10000);
    const start=key(position(origin)),cost=new Map([[start,0]]),queue=[start];
    for(let i=0;i<queue.length;i++){
      const k=queue[i];
      for(const [to,step] of paths.get(k)){
        const sum=cost.get(k)+step.feet;
        if(!step.spread||sum>radius||sum>=(cost.get(to)??Infinity))continue;
        cost.set(to,sum);queue.push(to);
      }
    }
    return cells.filter(p=>cost.has(key(p))).map(p=>({...p}));
  }
  return {edge,burst,position};
}
module.exports={graph,distance,key};
