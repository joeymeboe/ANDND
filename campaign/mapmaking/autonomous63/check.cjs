'use strict';
// Check source rows and partitions independently, without consulting the
// compiler's adjacency, route builder or rendered geometry for expectations.
const {hash,same}=require('./world.cjs');
const {replay}=require('../v2/unified/reader.cjs');
const {hooks}=require('./journey.cjs');
const {index}=require('../../continuous-space.cjs');
function difference(expected,actual){
  const left=new Set(expected),missing=new Set(expected),extra=[];
  for(const id of actual)if(!missing.delete(id))extra.push(id);
  return {expected:left.size,matched:left.size-missing.size,missing:[...missing],extra};
}
const edgeKey=(a,b,cost,gate)=>a+'/'+b+'@'+cost+'#'+(gate??'');
function source(plan,solids){
  const point=new Map(),squares=[],transitions=new Set(),edges=[];
  for(const f of plan.floors)for(const [r,row] of f.rows.entries())for(const [c,v] of [...row].entries()){
    if(v!=='.')continue;
    let i=r,j=c,h=f.rows.length,w=row.length;
    for(let turn=0;turn<f.rotation;turn+=90)[i,j,h,w]=[j,h-1-i,w,h];
    const p=[f.layer,i,w-j-1];point.set(String([f.id,r,c]),p);squares.push(p);
  }
  const at=a=>point.get(String(a));
  const cut=(a,b)=>{transitions.add(a+'/'+b);transitions.add(b+'/'+a)};
  for(const {a,b} of plan.walls??[])cut(at(a),at(b));
  for(const d of plan.doors??[]){
    cut(at(d.a),at(d.b));
    edges.push(edgeKey(at(d.a),at(d.b),5,d.id));
    if(!d.oneWay)edges.push(edgeKey(at(d.b),at(d.a),5,d.id));
  }
  for(const s of plan.stairs??[])if(s.direction!=='in'){
    const peer=plan.stairs.find(t=>s.id===t.id&&t!==s);
    edges.push(edgeKey(at(s.at),at(peer.at),s.feet,s.id));
  }
  for(const [cell,a] of point){
    if(solids.has(String(a)))continue;
    const [id,r,c]=cell.split(',');
    for(const [di,dj] of [[1,0],[-1,0],[0,-1],[0,1]]){
      const b=at([id,+r+di,+c+dj]);
      if(b&&!solids.has(String(b))&&!transitions.has(a+'/'+b))edges.push(edgeKey(a,b,5));
    }
  }
  return {cells:squares.map(String),edges,entry:at(plan.entry)};
}
const prop=p=>JSON.stringify([p.id,p.doc,p.floor,p.variant,p.room,p.kind,p.details??[]]);
const target=a=>JSON.stringify([a.id,a.prop,a.person,a.control,a.verb,a.encounter]);
function verify(plan,b,world,j,visual,reference){
  const g=world.geo,holds=[...world.holds,...j.holds,...visual.holds],counts={};
  const expected=source(plan,new Set(world.blocked));
  const cells=Object.values(g.places).flatMap(p=>p.cells);
  const checks=(id,exp,seen)=>{
    const d=counts[id]=difference(exp,seen);
    if(d.missing.length||d.extra.length)holds.push('mismatch '+id);
  };
  checks('props',b.objects.map(prop),g.placements.map(prop));
  checks('cells',expected.cells,cells.map(c=>String(c.at)));
  checks('solids',world.blocked,cells.filter(c=>c.solid).map(c=>String(c.at)));
  checks('edges',expected.edges,g.edges.map(e=>edgeKey(e.at,e.landing,e.costFeet,e.gate)));
  const required=[...b.actions,...(plan.actions??[])];
  checks('controls',required.map(target),g.actions.map(target));
  checks('decisions',required.map(a=>a.id),[...j.final.used,...j.final.fired]);
  checks('encounters',required.filter(a=>a.encounter).map(a=>a.encounter),
    j.trace.flatMap(x=>x.events.filter(e=>e.type==='resolved').map(e=>e.encounter)));
  const triggers=j.trace.flatMap(x=>x.events.filter(e=>e.type==='trigger').map(e=>e.id));
  checks('triggers',required.filter(a=>a.encounter).map(a=>a.id),triggers);
  checks('visits',required.filter(a=>!a.encounter).map(a=>a.id),j.proof.map(p=>p.id));
  const checkpoints=j.trace.flatMap((t,i)=>t.command.type==='act'?[i+1]:[]).concat(j.trace.length);
  checks('recovery',checkpoints.map((n,i)=>i+'/'+n),j.recovery.map(({index:n},i)=>i+'/'+n));
  if(!same(j.final.at,expected.entry)||!same(g.entry,expected.entry))holds.push('entry discrepancy');
  const legal=new Set(expected.edges.map(k=>k.split('#')[0]));
  for(const [a,z,cost] of j.steps)if(!legal.has(a+'/'+z+'@'+cost))holds.push('illegal step '+a+'/'+z);
  try{
    const reader=replay(g,j.save,hooks(g));
    if(reader.head!==j.head||hash(reader.state)!==hash(j.final))holds.push('reload differs');
    for(const {index:i,head} of j.recovery)if(i&&head!==j.trace[i-1]?.head)holds.push('incorrect reload head');
    if(index(g).issues.length)holds.push('invalid geometry');
  }catch{holds.push('could not restore')}
  if(!visual.ok||!visual.frames.length)holds.push('unverified visuals');
  for(const width of [320,390]){
    const frames=visual.frames.filter(f=>f.width===width);
    checks('frames'+width,j.views.map(v=>v.name),frames.map(f=>f.name));
  }
  if(!reference)holds.push('independent source check unavailable');
  else{
    for(const k of ['cells','edges','props','actions','encounters'])if(reference[k]==null)holds.push('missing reference '+k);
    checks('sourceTiles',reference.cells??[],cells.map(c=>String(c.at)));
    checks('sourceRoutes',reference.edges??[],g.edges.map(e=>edgeKey(e.at,e.landing,e.costFeet,e.gate)));
    checks('sourceProps',reference.props??[],g.placements.map(p=>p.floor+'/'+p.room+'/'+p.kind+'/'+p.id));
    checks('sourceActions',reference.actions??[],g.actions.map(a=>a.id+'/'+(a.prop??a.control??a.encounter??a.person??a.at)));
    checks('sourceEncounters',reference.encounters??[],triggers);
    for(const [name,expected] of Object.entries(reference.states??{})){
      const v=j.views.find(v=>v.name===name);
      if(!v){holds.push('missing state '+name);continue}
      checks(name+' visible',expected.visible,v.geo.placements.filter(p=>p.at[0]===v.at[0]).map(p=>p.id));
      checks(name+' markers',expected.markers,v.geo.actions.filter(a=>a.prop&&a.at[0]===v.at[0]).map(a=>a.id));
    }
    if(!Object.keys(reference.states??{}).length)holds.push('missing state reference');
  }
  return {verified:holds.length===0,holds,counts,unverified:holds.length,omitted:world.fits.flatMap(x=>x.omissions),
    source:hash(plan),brief:hash(b),candidate:hash(g),journey:j.head,captures:visual.output};
}
module.exports={verify,difference,source,edgeKey};
