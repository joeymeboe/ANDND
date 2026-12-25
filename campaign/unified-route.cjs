'use strict';
// No search state is retained between decisions. The survey is immutable,
// while occupancy, knowledge, gates and incident references belong to a head.
const same=(a,b)=>String(a)===String(b);
const compare=(a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2];
const shift=([z,i,j],di,dj)=>[z,i+di,j+dj];
const yes=()=>true;
// A visible subset may have no floor registration of its own. Its
// ordinary neighbors share a sheet, so the same north-up basis suffices.
const localCenter=([,i,j])=>[.5-j,i+.5,0];
function localSegment(from,to){
  if(from[0]!==to[0])throw Error('Missing floor registration');
  return require('../game/room-travel.js').traverse(localCenter(from),localCenter(to));
}
function access(s,x,k,{enemy=false,revealed=new Set()}={}){
  const T=require('./dm-house-crossings43.cjs');
  return edge=>{
    const gate=x.rules.gates[edge.route];
    if(!gate||gate.requires&&!s.journey?.flags?.[gate.requires])return false;
    if(enemy){
      const door=s.doors[edge.route];
      switch(gate.mode){
        case 'free':case 'trap':return true;
        case 'spring':return !!(door?.open&&door.supported&&s.support===edge.route);
        case 'contact':return !!s.cleared.copy;
        case 'guard':return !!(door?.open&&s.cleared.spirit);
        case 'access':case 'hidden':case 'lock':case 'slab':case 'lift':case 'latch':return !!door?.open;
        default:return false;
      }
    }
    const m=s.members[k];
    if(!m||!(m.known.includes(edge.token)||revealed.has(edge.token)))return false;
    return T.admits({...s,members:{...s.members,[k]:{...m,place:edge.origin}}},x,edge,k);
  };
}
function graph(space,{size=1,occupied,allow=yes,known=yes,terrain=at=>space.cell(at).costFeet??5,events=()=>[],diagonal=false,sourceOrder=false,revision}){
  if(!Number.isSafeInteger(size)||size<1)throw RangeError('Invalid footprint');
  const blocked=typeof occupied==='function'?occupied:p=>occupied?.has(String(p));
  const ordinary=(p,q)=>space.cell(p)?.neighbors.some(v=>same(v,q));
  const edges=p=>space.edges(space.cell(p)?.place).filter(e=>e.traversable&&e.landing&&same(e.at,p));
  const joins=(p,q)=>ordinary(p,q)||edges(p).some(e=>same(e.landing,q)&&allow(e));
  const refused=new Map();
  function fit(at,start=false){
    for(let i=0;i<size;i++)for(let j=0;j<size;j++){
      const p=shift(at,i,j),c=space.cell(p);
      if(!c?.walkable)return 'wall';
      if(revision!=null&&c.revision!==revision)return 'revision';
      if(!start&&blocked(p))return 'occupied';
      // Every internal seam must be open in both directions. A footprint
      // cannot straddle a one-way transfer or bridge a partition wall.
      for(const q of [i&&shift(p,-1,0),j&&shift(p,0,-1)]){
        if(q&&(!joins(q,p)||!joins(p,q)))return 'width';
      }
    }
  }
  function sweep(a,b){
    for(let i=0;i<size;i++)for(let j=0;j<size;j++){
      if(!ordinary(shift(a,i,j),shift(b,i,j)))return false;
    }
    return true;
  }
  function next(from){
    const cells=space.cell(from),out=[];
    if(!cells?.walkable)return out;
    function offer(at,edge){
      const deny=reason=>refused.set(String(at),reason);
      const permitted=known(at,edge);
      if(!permitted)return deny('unknown');
      const failure=fit(at);
      if(failure)return deny(failure);
      if(edge){
        if(!allow(edge))return deny('gate');
        if(size>(edge.widthSquares??1))return deny('width');
      }else{
        const di=at[1]-from[1],dj=at[2]-from[2];
        if(at[0]!==from[0]||Math.max(Math.abs(di),Math.abs(dj))!==1)return deny('wall');
        if(di&&dj){
          for(const mid of [shift(from,di,0),shift(from,0,dj)]){
            if(fit(mid)||known(mid,null)!==true||!sweep(from,mid)||!sweep(mid,at))return deny('corner');
          }
        }else if(!sweep(from,at))return deny('width');
      }
      let price=0;
      for(let i=0;i<size;i++)for(let j=0;j<size;j++){
        const value=terrain(shift(at,i,j),edge,from);
        if(!Number.isFinite(value)||value<=0)return deny('terrain');
        price=Math.max(price,value);
      }
      const cost=edge?edge.costFeet+price-5:price;
      if(!(cost>0&&Number.isFinite(cost)))return deny('cost');
      const geometry=edge?.geometry??(space.segment??localSegment)(from,at);
      out.push({from,at,edge,cost,total:cost,geometry,events:events(at,edge),terminal:permitted==='threshold'});
    }
    for(const at of cells.neighbors)offer(at,null);
    if(diagonal)for(const i of [-1,1])for(const j of [-1,1]){
      const at=shift(from,i,j);
      if(!ordinary(from,at)&&space.cell(at)?.walkable)offer(at,null);
    }
    for(const edge of edges(from))offer(edge.landing,edge);
    return sourceOrder?out:out.sort((a,b)=>compare(a.at,b.at)||a.cost-b.cost||
      (a.edge?.token<b.edge?.token?-1:a.edge?.token>b.edge?.token?1:0));
  }
  return {fit,next,refused};
}
function steps(space,opts){
  const g=graph(space,opts);
  return g.fit(opts.from,true)?[]:g.next(opts.from).filter(step=>step.cost<=(opts.budget??Infinity));
}
function query(space,opts){
  const {from,to,budget=Infinity}=opts,g=graph(space,opts);
  const invalid=g.fit(from,true);
  // The optional projection receives precisely the priced, permitted
  // directional steps that this search expanded, including non-tree edges.
  const expand=opts.inspectSteps?at=>{
    const steps=g.next(at);
    opts.inspectSteps(steps);
    return steps;
  }:g.next;
  const {best,reachable,route}=require('./game-runtime.cjs').RouteTree.search(from,expand,{
    compare:opts.sourceOrder?undefined:compare,budget,invalid,goal:to?at=>same(at,to):undefined
  });
  const path=to?route(to):[],cost=to?best.get(String(to))?.total??Infinity:0;
  const reason=invalid??(!path?g.refused.get(String(to))??g.fit(to)??'unreachable':cost>budget?'budget':null);
  // Dijkstra settles every positive-cost predecessor before its children.
  // Expose just that edge for compact waypoint projections.
  const predecessor=id=>best.get(id)?.prev?.at;
  const depth=id=>best.get(id)?.depth;
  return {path:path??[],cost,reason,prefix:path?.filter(p=>p.total<=budget)??[],reachable,route,predecessor,depth};
}
// Replay only the caller's selected path. Recompute all authority, events
// and prices at the moment of the step. The writer owns the operation/head,
// effects and state changes. A reaction can invalidate the intended step.
function commit(space,opts){
  const {path,current,apply,before,stop,budget=Infinity}=opts;
  const prefix=[];
  let at=opts.from,cost=0;
  const done=reason=>({prefix,cost,reason,at});
  for(const expected of path){
    if(stop?.())return done('stop');
    function select(){
      const live={...opts,from:at,...current?.()};
      if(!same(live.from,at))return null;
      const step=steps(space,{...live,budget:Infinity}).find(p=>
        same(p.at,expected.at)&&p.edge?.token===expected.edge?.token);
      if(!step)return null;
      step.total=cost+step.cost;
      return {step,over:step.total>budget||current&&step.cost>(live.budget??Infinity)};
    }
    let choice=select();
    if(!choice)return done('invalidated');
    if(choice.over)return done('budget');
    if(before){
      const interrupt=before(choice.step);
      if(interrupt)return done(interrupt);
      if(stop?.())return done('stop');
      choice=select();
      if(!choice)return done('invalidated');
      if(choice.over)return done('budget');
    }
    const {step}=choice;
    const interrupt=apply(step);
    prefix.push(step);
    at=step.at;cost=step.total;
    if(interrupt)return done(interrupt);
  }
  return done(null);
}
module.exports={steps,query,access,commit};
