// One cost search for world routes, tactical decisions and measured
// footprints. Adapters declare legal edges and tie order. A search
// returns facts only. It never moves a unit or pays a movement cost.
const RouteTree=(()=>{
  'use strict';
  function search(from,next,{key=String,compare,preferFewer=false,budget=Infinity,goal,invalid=false}={}){
    const best=new Map(),reachable=new Map(),open=[];
    let order=0;
    const tie=(x,y)=>(preferFewer?x.depth-y.depth:0)||
      (compare?compare(x.at,y.at):0)||x.order-y.order;
    function add(at,total,via,prev){
      const k=key(at),old=best.get(k),depth=prev?prev.depth+1:0;
      if(!Number.isFinite(total)||old&&(total>old.total||
          total===old.total&&(!preferFewer||old.depth<=depth)))return;
      const node={at,total,depth,order:order++,via,prev};
      best.set(k,node);
      open.push(node);
    }
    if(!invalid)add(from,0);
    while(open.length){
      open.sort((x,y)=>y.total-x.total||tie(y,x));
      const node=open.pop(),id=key(node.at);
      if(best.get(id)!==node)continue;
      if(node.total<=budget)reachable.set(id,node.total);
      if(goal?.(node.at))break;
      if(node.via?.terminal)continue;
      for(const edge of next(node.at)){
        if(!Number.isFinite(edge.cost)||edge.cost<=0)continue;
        add(edge.at,node.total+edge.cost,edge,node);
      }
    }
    function route(at){
      let row=best.get(key(at));
      if(!row)return null;
      const out=[];
      for(;row.prev;row=row.prev)out.push({...row.via,total:row.total});
      return out.reverse();
    }
    return {best,reachable,route};
  }
  function board(from,key,neighbors,cost,terminal){
    const tree=search(from,p=>neighbors(p).map(at=>({
      at,cost:cost(p,at),terminal:terminal?.(p,at)
    })),{key,preferFewer:true});
    const result=new Map();
    for(const [k,{at,total}] of tree.best)result.set(k,{at,cost:total,path:tree.route(at).map(p=>p.at)});
    return result;
  }
  return Object.freeze({search,board});
})();

// Bell Lane combat uses the same flat, pointy-top axial grid as the detour.
// Positions are plain {q,r} values. All movement and range queries use feet.
const TacticsMap=(()=>{
  'use strict';
  const dirs=[[0,1],[1,0],[1,-1],[0,-1],[-1,0],[-1,1]];
  const key=p=>p.q+','+p.r;
  const pos=p=>({q:p.q,r:p.r});
  const same=(a,b)=>a.q===b.q&&a.r===b.r;
  const distance=(a,b)=>5*Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
  const valid=p=>Number.isInteger(p?.q)&&Number.isInteger(p.r)&&Math.abs(p.r)<=3&&Math.abs(2*p.q+p.r)<=5;
  const neighbors=p=>dirs.map(([q,r])=>({q:p.q+q,r:p.r+r})).filter(valid);
  const terrain={
    open:{block:false,opaque:false,cover:0},
    rough:{block:false,opaque:false,cover:0},
    low:{block:true,opaque:false,cover:2},
    fence:{block:true,opaque:false,cover:5},
    wall:{block:true,opaque:true,cover:Infinity}
  };
  function validate(map){
    const check=ok=>{if(!ok)throw Error('Invalid encounter map.');};
    check(map?.revision===1&&['gate','yard'].includes(map.id)&&map.feet===5);
    check(Array.isArray(map.cells)&&map.cells.length===39);
    const cells=new Map();
    for(const c of map.cells){
      check(valid(c)&&!cells.has(key(c))&&Object.hasOwn(terrain,c.terrain));
      const t=terrain[c.terrain];
      check(c.block===t.block&&c.opaque===t.opaque&&c.cover===t.cover);
      cells.set(key(c),c);
    }
    const walkable=p=>valid(p)&&cells.get(key(p))?.block===false;
    const actors=['hero','ally','wolf'];
    if(map.id==='yard')actors.push('wolf2');
    check(map.starts&&Object.keys(map.starts).length===actors.length&&actors.every(id=>walkable(map.starts[id])));
    check(new Set(actors.map(id=>key(map.starts[id]))).size===actors.length);
    check(Array.isArray(map.exits)&&map.exits.length>0&&map.exits.every(walkable));
    return map;
  }
  function define(id,name,starts,tiles){
    const cells=[];
    for(let r=-3;r<=3;r++)for(let q=-4;q<=4;q++){
      if(!valid({q,r}))continue;
      const kind=tiles[q+','+r]||'open';
      cells.push(Object.freeze({q,r,terrain:kind,...terrain[kind]}));
    }
    for(const p of Object.values(starts))Object.freeze(p);
    return Object.freeze(validate({id,name,revision:1,feet:5,cells:Object.freeze(cells),
      starts:Object.freeze(starts),exits:Object.freeze([Object.freeze({q:-1,r:3})])}));
  }
  const maps={
    gate:define('gate','The Gate',{hero:{q:0,r:-2},ally:{q:1,r:-2},wolf:{q:0,r:1}},{}),
    yard:define('yard','Mill Yard',{
      hero:{q:0,r:-2},ally:{q:2,r:-2},wolf:{q:-2,r:2},wolf2:{q:1,r:2}
    },{
      '-2,1':'wall','-3,2':'wall','-1,0':'low','1,0':'fence',
      '0,0':'rough','0,1':'rough','-1,-1':'rough'
    })
  };
  function get(id,revision=1){
    if(!Object.hasOwn(maps,id)||maps[id].revision!==revision)throw Error('Unknown encounter map or revision.');
    return maps[id];
  }
  const indexes=new Map(Object.values(maps).map(m=>[m,new Map(m.cells.map(c=>[key(c),c]))]));
  const cell=(b,p)=>valid(p)?indexes.get(get(b.map)).get(key(p)):undefined;
  const present=u=>!u.dead&&(u.cls!=='wolf'||u.hp>0);
  const occupied=(b,p,exceptId)=>Object.values(b.units).find(u=>u.id!==exceptId&&present(u)&&same(p,u));
  const hostile=(a,b)=>(a.cls==='wolf')!==(b.cls==='wolf');

  // Allied spaces and rough ground both count as difficult terrain, only once.
  // An occupied tile may be crossed but it is never a legal destination.
  function stepCost(b,id,p){
    const c=cell(b,p), a=b.units[id];
    if(!c||c.block||!a)return Infinity;
    const other=occupied(b,p,id);
    if(other&&hostile(a,other))return Infinity;
    const difficult=!!other||c.terrain==='rough'&&!a.fly;
    return 5+(difficult?5:0)+(a.prone?5:0);
  }
  function paths(b,id){
    return RouteTree.board(pos(b.units[id]),key,neighbors,(_,at)=>stepCost(b,id,at));
  }
  function route(b,id,dest){
    const a=b.units[id];
    if(!a||a.hp<=0||!present(a)||!cell(b,dest)||same(a,dest)||occupied(b,dest))return null;
    const result=paths(b,id).get(key(dest));
    return result?{path:result.path,cost:result.cost}:null;
  }

  // Clip a centre-to-centre segment against the three pairs of hex faces.
  // Ignore a lone vertex touch. Along a shared edge use the clearer of the
  // two consistent sides for the whole ray, symmetrically in either direction.
  const axes=p=>[2*p.q+p.r,p.q+2*p.r,p.q-p.r];
  const rayCache=new Map();
  function rays(a,b){
    const k=key(a)+'/'+key(b);
    if(rayCache.has(k))return rayCache.get(k);
    const A=axes(a), B=axes(b);
    const rays=[1,-1].map(side=>maps.gate.cells.filter(c=>{
      if(same(a,c)||same(b,c))return false;
      let lo=0,hi=1;
      const C=axes(c);
      for(let i=0;i<3;i++){
        const x=A[i]-C[i], delta=B[i]-A[i];
        if(delta===0){
          // Test the limit from either side of a coincident face.
          if(Math.abs(x+side*(i===2?-1:1)*1e-7)>1)return false;
        }else{
          const t=(-1-x)/delta,u=(1-x)/delta;
          lo=Math.max(lo,Math.min(t,u));
          hi=Math.min(hi,Math.max(t,u));
          if(hi<=lo)return false;
        }
      }
      return true;
    }));
    rayCache.set(k,rays);
    return rays;
  }
  function sight(b,from,to){
    const source=cell(b,from),target=cell(b,to);
    if(!source||!target||source.opaque||target.opaque)return {visible:false,clear:false,cover:Infinity};
    let cover=Infinity;
    for(const ray of rays(from,to)){
      let grade=0;
      for(const p of ray){
        const c=cell(b,p),u=occupied(b,p);
        grade=Math.max(grade,c.cover,u&&!u.invisible?2:0);
      }
      cover=Math.min(cover,grade);
    }
    const clear=cover!==Infinity;
    return {visible:clear&&(!to.invisible||same(from,to)),clear,cover};
  }

  // Plan with perceived positions only. Test the chosen path against real
  // occupancy as it is walked, so an unseen unit cannot redirect pursuit.
  function ai(b,id){
    const wolf=b.units[id], hold={path:[],target:null,memory:null};
    if(!wolf||wolf.cls!=='wolf'||!present(wolf))return hold;
    const visible=Object.values(b.units).filter(u=>hostile(wolf,u)&&present(u)&&sight(b,wolf,u).visible);
    const seen={map:b.map,units:Object.fromEntries(Object.entries(b.units).filter(([,u])=>!hostile(wolf,u)||visible.includes(u)))};
    const best=paths(seen,id);
    const options=[];
    for(const u of visible){
      if(u.hp<=0)continue;
      for(const p of neighbors(u)){
        const plan=best.get(key(p));
        if(plan&&!occupied(seen,p,id))options.push({...plan,target:u});
      }
    }
    // A visible, badly wounded character within this turn's movement may
    // draw a wolf away from the fighter. Leaving reach costs a reaction.
    const priority=p=>Number(p.cost<=wolf.move&&p.target.hp*2<=p.target.maxHp);
    options.sort((a,b)=>priority(b)-priority(a)||a.cost-b.cost||
      (a.target.id<b.target.id?-1:a.target.id>b.target.id?1:0));
    const choice=options[0];
    let memory=choice?pos(choice.target):wolf.memory;
    if(!choice&&(!valid(memory)||same(memory,wolf)||visible.some(u=>same(memory,u)&&!u.hp)))return hold;
    const plan=choice||best.get(key(memory));
    if(!plan)return hold;
    let cost=0,end=0;
    for(const p of plan.path){
      cost+=stepCost(b,id,p);
      if(cost>wolf.move||!Number.isFinite(cost))break;
      end++;
    }
    while(end&&occupied(b,plan.path[end-1],id))end--;
    const path=plan.path.slice(0,end),dest=path.at(-1)||wolf;
    const target=choice&&distance(dest,choice.target)===5?choice.target.id:null;
    if(same(dest,memory))memory=null;
    return {path,target,memory:memory?pos(memory):null};
  }
  return {get,validate,cell,distance,occupied,stepCost,route,paths,sight,ai};
})();
