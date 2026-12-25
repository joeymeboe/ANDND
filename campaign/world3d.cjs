'use strict';
// Authoring fixture for two stacked, opaque, square floors. World coordinates
// and query results use feet. A location is [floor ID, column, row].
const {Square}=require('./game-runtime.cjs');
const check=(ok,reason)=>{if(!ok)throw new Error(reason)};
const key=a=>a.join('/');
const point=(o,x,y,z)=>[o[0]+x,o[1]+y,o[2]+z];

// Clip an eye segment to the interior of one box. A single vertex touch
// does not block sight, matching the square compiler's corner convention.
function intersects(a,b,box){
  let enter=0,leave=1;
  for(let k=0;k<3;k++){
    const d=b[k]-a[k],lo=box.min[k]-a[k],hi=box.max[k]-a[k];
    if(!d){
      if(lo>=0||hi<=0)return false;
      continue;
    }
    enter=Math.max(enter,Math.min(lo/d,hi/d));
    leave=Math.min(leave,Math.max(lo/d,hi/d));
    if(leave-enter<=1e-9)return false;
  }
  return true;
}

function build(source,{closed=false}={}){
  check(source.format==='andnd.world3d.1'&&typeof closed==='boolean','Expected a registered map and boolean hatch.');
  const {map,origins}=structuredClone(source);
  const compiled=Square.map(map),ft=map.feet;
  check(map.floors.length===2&&origins&&Object.keys(origins).length===2,'Expected two registered floors.');
  const sites=new Map();
  for(const floor of map.floors){
    const o=origins[floor.id];
    check(Array.isArray(o)&&o.length===3&&o.every(v=>Number.isInteger(v)&&Math.abs(v)<=1e5),'Invalid origin.');
    check(floor.links.length===1&&!/[~lf]/.test(floor.rows.join('')),'Only one flight and solid or open cells are supported.');
    const [link]=floor.links;
    check(!link.hidden&&!link.locked&&!link.disabled,'Unsupported passage state.');
    for(const c of compiled.get(floor.id).cells){
      if(c.block)continue;
      const at=Object.freeze([floor.id,c.q,c.r]);
      sites.set(key(at),{at,xyz:Object.freeze(point(o,(c.q+0.5)*ft,(c.r+0.5)*ft,0))});
    }
  }
  function site(at){
    check(Array.isArray(at)&&at.length===3&&typeof at[0]==='string'&&
          Number.isInteger(at[1])&&Number.isInteger(at[2])&&sites.has(key(at)),'Expected a walkable address.');
    return sites.get(key(at));
  }
  const [low,high]=map.floors.slice().sort((a,b)=>origins[a.id][2]-origins[b.id][2]);
  const [up]=low.links,[down]=high.links;
  check(up.kind==='up'&&down.kind==='down','Invalid stair direction.');
  const bottom=site([low.id,...up.from]),top=site([high.id,...down.from]);
  const dx=up.via[0]-up.from[0],dy=up.via[1]-up.from[1];
  const run=2*ft,rise=top.xyz[2]-bottom.xyz[2];
  check(rise>=8&&rise<=12,'Unsupported floor height.');
  check(down.via[0]-down.from[0]===-dx&&down.via[1]-down.from[1]===-dy&&
        top.xyz[0]-bottom.xyz[0]===3*ft*dx&&top.xyz[1]-bottom.xyz[1]===3*ft*dy,'Misaligned flight.');
  const holes=new Set();
  for(const [f,sign] of [[low,1],[high,-1]]){
    const [q,r]=f.links[0].from;
    for(const n of [1,2]){
      const x=q+n*sign*dx,y=r+n*sign*dy;
      check(f.rows[y]?.[x]==='#','Both decks must reserve the stairwell.');
      holes.add(key([f.id,x,y]));
    }
  }
  const solids=[];
  function box(kind,floor,min,max){
    solids.push(Object.freeze({kind,floor,min:Object.freeze(min),max:Object.freeze(max)}));
  }
  // Finish each wall at the underside of the next deck. The upper opening
  // alone receives a hatch. Keep the base slab below the solid stair stringer.
  const thickness=0.5;
  for(const f of [low,high]){
    for(const c of compiled.get(f.id).cells){
      const p=point(origins[f.id],ft*c.q,ft*c.r,0);
      const shaft=holes.has(key([f.id,c.q,c.r]));
      if(!shaft||f===low)box('slab',f.id,point(p,0,0,-thickness),point(p,ft,ft,0));
      else if(closed)box('hatch',f.id,p,point(p,ft,ft,thickness));
      if(!shaft&&c.block)box('wall',f.id,p,point(p,ft,ft,rise-thickness));
    }
  }
  const count=12;
  for(let i=0;i<count;i++){
    const d=ft/2+i*run/count;
    const x=dx?dx>0?d:-d-run/count:-ft/2;
    const y=dy?dy>0?d:-d-run/count:-ft/2;
    const p=point(bottom.xyz,x,y,0);
    const height=(i+1)*rise/count;
    box('step',low.id,p,point(p,dx?run/count:ft,dy?run/count:ft,height));
  }
  // Include the half-cell approach and departure, and round up to whole
  // squares. Occupancy, turn budgets and party placement belong to the game.
  const cost=ft*Math.ceil((Math.hypot(run,rise)+ft)/ft);
  const steps=Object.freeze({bottom:bottom.at,top:top.at,rise,run,cost});
  const across=p=>closed?null:p===bottom?top:p===top?bottom:null;
  function move(a,b){
    const from=site(a),to=site(b);
    if(a[0]!==b[0])return across(from)===to?cost:Infinity;
    const legal=compiled.get(a[0]).neighbors({q:a[1],r:a[2]});
    return legal.some(c=>c.q===b[1]&&c.r===b[2])?ft:Infinity;
  }
  function visible(a,b){
    const start=point(site(a).xyz,0,0,4),end=point(site(b).xyz,0,0,4);
    return !solids.some(s=>intersects(start,end,s));
  }
  // Local sound uses 4-way paths through open cells, independent of sight.
  // Cache shortest distances per source, scoped to this immutable scene.
  const paths=new Map();
  function soundDistance(a,b){
    const from=site(a),to=site(b);
    if(!paths.has(from)){
      const distance=new Map([[from,0]]),queue=[from];
      while(queue.length){
        queue.sort((p,q)=>distance.get(q)-distance.get(p));
        const p=queue.pop(),[floor,q,r]=p.at;
        function add(n,weight){
          if(!n)return;
          const d=distance.get(p)+weight;
          if(d>=(distance.get(n)??Infinity))return;
          distance.set(n,d);
          queue.push(n);
        }
        for(const [x,y] of [[q-1,r],[q+1,r],[q,r-1],[q,r+1]])add(sites.get(key([floor,x,y])),ft);
        add(across(p),cost);
      }
      paths.set(from,distance);
    }
    return paths.get(from).get(to)??Infinity;
  }
  function audible(a,b,budget){
    check(Number.isFinite(budget)&&budget>=0,'Expected a nonnegative hearing budget.');
    return soundDistance(a,b)<=budget;
  }
  return Object.freeze({closed,steps,solids:Object.freeze(solids),move,visible,soundDistance,audible,
    addresses:Object.freeze([...sites.values()].map(p=>p.at)),center:at=>site(at).xyz});
}
module.exports={build};
