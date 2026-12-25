'use strict';
// Offline diagnostics only. Never write survey, movement or visibility data.
const {unitsPerSquare:step}=require('../../room-build/placement/coordinates.cjs');
const key=String;
const tuple=(p,n)=>Array.isArray(p)&&p.length===n&&p.every(Number.isSafeInteger);
function index(rows){
  const m=new Map();
  for(const row of rows){
    if(!tuple(row.at,3)||m.has(key(row.at)))throw Error('Invalid or duplicate world cell');
    m.set(key(row.at),row);
  }
  return m;
}

// Scan the even-odd interior in horizontal strips. Split at every source
// vertex so a narrow recess or interior hole cannot pass a center test.
function areaReader(loops){
  const sides=[],levels=new Set();
  for(const loop of loops){
    if(loop.length<4)throw Error('Invalid floor contour');
    for(const [i,a] of loop.entries()){
      const b=loop[(i+1)%loop.length];
      if(!tuple(a,2)||a[0]!==b[0]&&a[1]!==b[1])throw Error('Expected orthogonal registration');
      levels.add(a[1]);
      if(a[1]!==b[1])sides.push([a[0],Math.min(a[1],b[1]),Math.max(a[1],b[1])]);
    }
  }
  const rows=new Map();
  return (x,y)=>{
    if(!rows.has(y)){
      const cuts=[y,...[...levels].filter(v=>v>y&&v<y+step).sort((a,b)=>a-b),y+step];
      rows.set(y,cuts.slice(1).map((top,i)=>{
        const xs=sides.filter(([,lo,hi])=>lo<=cuts[i]&&hi>=top).map(([v])=>v).sort((a,b)=>a-b);
        return {xs,height:top-cuts[i]};
      }));
    }
    let area=0;
    for(const {xs,height} of rows.get(y))for(let i=0;i<xs.length;i+=2)
      area+=height*Math.max(0,Math.min(xs[i+1],x+step)-Math.max(xs[i],x));
    return area;
  };
}
const solid=new Set(('bed bed-large canopy-bed bunk crib chair armchair rocking-chair table desk stove wardrobe '+
  'nightstand cabinet stool hearth shelf chest toy-chest footlocker vanity crate coffin coffin-small pillar '+
  'post well bath oven harpsichord bench trestle worktable draped-furniture slab').split(' '));
function material(m){
  if(m.kind==='rug'||m.layer==='high'||m.layer==='rug')return 'clear';
  if(typeof m.solid==='boolean')return m.solid?'solid':'clear';
  if(m.layer==='floor'&&solid.has(m.kind)&&(!m.at||m.at[2]===0))return 'solid';
  return 'unknown';
}
function overlaps([a,b,w,h],x,y,r){
  return a<x+r&&b<y+r&&a+w>x-r&&b+h>y-r;
}
function audit({registered:r,scene,verified=[],id=r?.id}={}){
  const out={id,revision:scene?.revision??null,source:r?.registration?.floor??null,
    entries:(r?.contacts??[]).map(c=>({id:c.token,at:c.at,mode:c.mode})),
    reason:null,cells:[],missing:[],conflicts:[],review:[]};
  const stop=reason=>({...out,reason});
  if(!r)return stop('missing-registration');
  if(!r.registration)return stop('no-grid');
  const o=r.outline,{layer,bounds}=r.registration;
  if(!o)return stop('missing-outline');
  if(!tuple(bounds,4)||!Number.isSafeInteger(layer))return stop('invalid-registration');
  const [south,west,nc,nr]=bounds;
  if(nc<=0||nr<=0||nc>512||nr>512||o.width!==nr*step||o.depth!==nc*step||
     !o.loops?.length||scene?.room&&scene.room!==r.id)return stop('misaligned-registration');
  const samples=index(r.samples??[]);
  for(const {at:[z,c,b],point} of samples.values())
    if(z!==layer||c<south||c>=south+nc||b<west||b>=west+nr||
      !tuple(point,2)||point[0]!==step*(west+nr-b-.5)||point[1]!==step*(c-south+.5))
      return stop('misaligned-sample');
  const provisional=r.status!=='measured'||r.hold||o.basis!=='reviewed-mask'||Object.hasOwn(o,'preview');
  if(provisional)out.reason='provisional-registration';
  const area=areaReader(o.loops),marked=new Set((o.solids??[]).map(key));
  const confirmed=new Set(verified.map(key));
  const props=(scene?.placements??[]).filter(m=>material(m)!=='clear');
  for(let j=0;j<nc;j++)for(let i=0;i<nr;i++){
    const at=[layer,south+j,west+nr-1-i],point=[(i+.5)*step,(j+.5)*step];
    const sample=samples.get(key(at)),sampled=!!sample&&!sample.solid;
    const covered=area(i*step,j*step);
    const touch=props.filter(m=>overlaps(m.rect,...point,step/2));
    // Match the two-unit approach clearance in placement/clearance.
    const blockers=touch.filter(m=>material(m)==='solid'&&overlaps(m.rect,...point,1)).map(m=>m.id);
    let kind,reason;
    if(provisional)[kind,reason]=['review','provisional-registration'];
    else if(!covered)[kind,reason]=['outside','outside-outline'];
    else if(covered<step*step)[kind,reason]=['review','partial-boundary'];
    else if(blockers.length)[kind,reason]=['blocked','solid-footprint'];
    else if(confirmed.has(key(at)))[kind,reason]=['floor',sampled?'verified-floor':'missing-sample'];
    else if(sample?.solid)[kind,reason]=['review','survey-solid'];
    else if(marked.has(key(point)))[kind,reason]=['review','outline-solid'];
    else if(!sampled&&touch.length)[kind,reason]=['review','uncertain-footprint'];
    else [kind,reason]=['floor',sampled?'registered-floor':'missing-sample'];
    out.cells.push({at,point,kind,reason,sampled,blockers,covered,touching:touch.map(m=>m.id)});
    if(kind==='review')out.review.push(at);
    else if(kind==='floor'&&!sampled)out.missing.push(at);
    else if(kind!=='floor'&&sampled)out.conflicts.push(at);
  }
  return out;
}
function manifest(ids,lookup){
  const seen=new Set();
  return Array.from(ids,id=>{
    if(seen.has(id))throw Error('Duplicate catalog identity');
    seen.add(id);
    const record=lookup(id);
    if(record&&record.registered?.id!==id)throw Error('Mismatched catalog identity');
    return audit({...record,id});
  });
}

// Only traverse directed edges whose endpoints exist. Retain dangling
// declarations in the edge diff so an absent node is separately diagnosable.
function graph(rows){
  const nodes=index(rows),edges=new Map();
  for(const {at,neighbors} of nodes.values())for(const to of neighbors){
    if(!tuple(to,3))throw Error('Invalid edge');
    edges.set(key(at)+'/'+key(to),[at,to]);
  }
  return {nodes,edges};
}
function reach({nodes},start){
  const tree=new Map();
  if(nodes.has(key(start)))tree.set(key(start),{at:start,parent:null});
  for(const node of tree.values())for(const at of nodes.get(key(node.at)).neighbors)
    if(nodes.has(key(at))&&!tree.has(key(at)))tree.set(key(at),{at,parent:node});
  return tree;
}
const difference=(a,b)=>[...a].filter(([k])=>!b.has(k)).map(([,v])=>v);
const locations=rows=>Array.from(rows,n=>n.at);
function witness(node,reason){
  const path=[];
  for(let n=node;n;n=n.parent)path.push(n.at);
  return {reason,at:node.at,path:path.reverse()};
}
function diff(expected,actual,entries=[]){
  const a=graph(expected),b=graph(actual);
  return {missing:locations(difference(a.nodes,b.nodes)),extra:locations(difference(b.nodes,a.nodes)),
    missingEdges:difference(a.edges,b.edges),extraEdges:difference(b.edges,a.edges),
    entries:entries.map(({id,at})=>{
      const x=reach(a,at),y=reach(b,at),lost=difference(x,y),added=difference(y,x);
      return {id,at,missing:locations(lost),extra:locations(added),expected:locations(x.values()),actual:locations(y.values()),
        witnesses:[...lost.map(n=>witness(n,b.nodes.has(key(n.at))?'unreachable':'missing-node')),
          ...added.map(n=>witness(n,a.nodes.has(key(n.at))?'unexpected-route':'extra-node'))]};
    })};
}
module.exports={audit,manifest,diff};
