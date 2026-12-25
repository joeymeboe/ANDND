'use strict';
const {align}=require('../continuous-space.cjs');
const key=String;
const xy=([,y,x])=>[x,y];
const at=(id,[x,y])=>[id,y,x];
const adjacent=(a,b)=>a[0]===b[0]&&Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])===1;
const edge=(a,b)=>[key(a),key(b)].sort().join('/');
const neighbors=([id,y,x])=>[[id,y+1,x],[id,y-1,x],[id,y,x+1],[id,y,x-1]];
function project(g,[x,y]){
  const t=(g.rotation??0)*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
  return [g.x+x*g.dx*c-y*g.dy*s,g.y+x*g.dx*s+y*g.dy*c];
}
function calibrate(grids,anchors){
  const trials=grids.map(g=>{
    const finite=[g.x,g.y,g.dx,g.dy,g.rotation??0].every(Number.isFinite)&&g.dx>0&&g.dy>0;
    const t=-(g.rotation??0)*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
    const errors=anchors.map(({pixel:[u,v],cell:[x,y]})=>[
      ((u-g.x)*c-(v-g.y)*s)/g.dx-x-.5,((u-g.x)*s+(v-g.y)*c)/g.dy-y-.5]);
    return {grid:g,errors,valid:finite&&errors.flat().every(n=>Math.abs(n)<.5)};
  });
  const valid=trials.filter(t=>t.valid);
  return {trials,grid:valid.length===1?valid[0].grid:null};
}
function register(plan,holds){
  const frames=Object.create(null),marks=new Map();
  function local([id,y,x]){
    const {rows,rotation=0}=frames[id],w=rows[0].length,h=rows.length;
    return [[x-w+1,y],[-y,x],[-x,h-1-y],[y-h+1,w-1-x]][rotation/90];
  }
  for(const f of plan.floors){
    frames[f.id]={...f};
    for(const [name,p] of Object.entries(f.marks??{})){
      const [x,y]=local([f.id,...p]);
      if(!marks.has(name))marks.set(name,[]);
      marks.get(name).push([f.layer,y,-x]);
    }
  }
  try{align(frames,marks,plan.floors[0].layer)}
  catch(e){holds.push({reason:e.message});return ()=>null}
  return p=>{
    const [x,y]=local(p),[u,v,z]=frames[p[0]].anchor;
    return [x+u,y+v,z];
  };
}
function measure(source,{layers={},placement,trustedDoors=[]}={}){
  const plan=structuredClone(source),holds=[],sheets={},links=[],labels=[],props=[],cuts=new Set();
  const common=register(plan,holds);
  for(const f of plan.floors){
    const id=f.id,l=layers[id]??{},grids=l.grids??(l.grid?[l.grid]:[]);
    const calibration=calibrate(grids,l.anchors??[]);
    if(grids.length&&!calibration.grid)holds.push({floor:id,reason:'ambiguous or invalid calibration'});
    for(const reason of l.holds??[])holds.push({floor:id,reason});
    const sheet=sheets[id]={calibration,rows:f.rows.slice(),wall:l.wall??[],void:l.void??[],
      floor:l.floor??[],decoration:[],collision:[],sight:l.sight??[],outline:l.outline??[]};
    for(const prop of l.props??[]){
      const p={...prop,floor:id};
      props.push(p);
      if(typeof p.solid!=='boolean')holds.push({floor:id,reason:'unknown collision',cells:p.cells});
      sheet[p.solid===false?'decoration':'collision'].push(...p.cells);
    }
  }
  for(const item of plan.inventory??[]){
    const [r,c,y,x]=item.zone??[];
    if(r===undefined||r!==y||c!==x){holds.push({floor:item.floor,reason:'unmeasured inventory',id:item.id});continue}
    const p={floor:item.floor,id:item.id,solid:item.kind!=='rug',cells:[[c,r]],inventory:true,
      alternatives:(item.alternatives??[]).map(v=>[v])};
    props.push(p);
    sheets[item.floor][p.solid?'collision':'decoration'].push(...p.cells);
  }
  if(placement){
    const refs=new Set(placement.spans.map(s=>s.id));
    if(placement.version!==1||placement.approved!==true||!placement.revision||
        !placement.labels.every(l=>l.refs.length&&l.refs.every(r=>refs.has(r))&&Object.hasOwn(sheets,l.area??l.key)))
      holds.push({reason:'unapproved or unmatched placement'});
    else labels.push(...placement.labels);
  }
  const routes=labels.filter(l=>l.kind==='connection'),used=new Set();
  function link(id,a,b,oneWay){
    const points=[common(a),common(b)];
    if(points.includes(null))return;
    const gate={id,a,b,oneWay,points,requires:[],reverseRequires:[]};
    if(a[0]!==b[0]&&placement){
      for(const [from,to,field] of [[a,b,'requires'],...oneWay?[]:[[b,a,'reverseRequires']]]){
        const matches=routes.filter(l=>l.from===from[0]&&l.to===to[0]);
        if(matches.length!==1||used.has(matches[0])){holds.push({reason:'ambiguous placement connection',id});return}
        gate[field]=matches[0].requires;
        used.add(matches[0]);
      }
    }
    links.push(gate);
  }
  for(const {a,b} of plan.walls??[])cuts.add(edge(a,b));
  for(const [k,doors] of Map.groupBy(plan.doors??[],d=>edge(d.a,d.b))){
    const [{a,b,id,oneWay=false}]=doors;
    const valid=doors.length===1&&!cuts.has(k)&&adjacent(a,b)&&
      (!layers[a[0]]?.evidence||trustedDoors.includes(id));
    cuts.add(k);
    if(valid)link(id,a,b,oneWay);
    else holds.push({reason:'unconfirmed door',floor:a[0],id,cells:[xy(a),xy(b)]});
  }
  for(const [id,pair] of Map.groupBy(plan.stairs??[],s=>s.id)){
    const [a,b]=pair.toSorted((x,y)=>Number(x.direction==='in')-Number(y.direction==='in'));
    const both=a.direction==='both'&&b?.direction==='both';
    if(pair.length!==2||a.at[0]===b.at[0]||a.feet!==b.feet||!(a.feet>0)||
        !(both||a.direction==='out'&&b.direction==='in')){
      holds.push({reason:'ambiguous stair',id,endpoints:pair.map(p=>p.at)});continue;
    }
    link(id,a.at,b.at,!both);
  }
  for(const l of routes)if(!used.has(l))holds.push({reason:'unmatched connection',id:l.id});
  return {version:1,plan,holds,sheets,props,links,labels,cuts,revision:placement?.revision};
}
module.exports={measure,project,at,xy,key,edge,neighbors};
