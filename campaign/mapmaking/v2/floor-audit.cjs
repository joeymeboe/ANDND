'use strict';
// Offline only. Keep coordinates, routes and revisions in private evidence.
// Check the effective registration before promotion, never mutate the input.
const fs=require('node:fs'),path=require('node:path');
const C=require('./release/catalog.cjs'),A=require('./floor-coverage.cjs');
const T=require('../../dm-house-crossings43.cjs'),R=require('./floor-readers.cjs');
const space=require('../../combat-space.cjs');
const continuous=require('../../continuous-space.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const plans=new WeakMap();
function transfers(data){
  const {geo,x}=data;
  if(plans.has(data))return plans.get(data);
  const world=continuous.index(geo),issues=world.issues.slice(),rows=[];
  const tokens=new Set([...Object.keys(x.inventory.endpoints),...Object.keys(geo.endpoints)]);
  for(const token of tokens){
    const claim=x.inventory.endpoints[token],source=geo.endpoints[token],e=world.edge(token);
    const {origin,destination,route}=claim??source;
    const gate=x.rules.gates[route];
    const bad=reason=>issues.push({reason,token,places:[origin,destination]});
    if(!claim||!source||['origin','destination','reverse','route'].some(k=>source[k]!==claim[k]))
      bad('transfer-identity');
    if(!e)continue;
    if(!gate||e.source!==gate.source||e.mode!==x.inventory.routes[route]?.mode)bad('transfer-gate');
    if((e.pair==='adjacent')!==!!e.alternatives.length)bad('transfer-companion');
    const span=e.at&&e.landing?world.offset(e.at,e.landing):null;
    let residual=null;
    if(span){
      const to=world.point(e.landing,e.at),back=world.point(e.at,e.landing);
      residual=Math.max(...to.map((v,i)=>Math.abs(v+back[i]-(i===2?0:1))));
      if(residual||!equal(world.unproject(to,e.at),e.landing)||
         !equal(world.unproject(back,e.landing),e.at))bad('transfer-transform');
    }
    rows.push({token,origin,destination,reverse:e.reverse,route,gate:gate?.mode,
      status:e.status,mode:e.mode,at:e.at,landing:e.landing,pair:e.pair,vertical:e.vertical,
      span,residual,sourceOffsets:e.reference?.offsets,measuredFeet:e.measuredFeet,costFeet:e.costFeet});
  }
  const result={rows,issues};
  plans.set(data,result);
  return result;
}
function registration(r,data){
  const {geo}=data,world=continuous.index(geo),id=r.id,p=geo.places[id];
  const issues=transfers(data).issues.filter(i=>i.places.includes(id));
  const bad=(reason,at)=>issues.push({reason,at});
  if(p.status!=='measured')return issues;
  if(r.registration?.floor!==p.floor||r.reference!==p.source){bad('wrong-floor');return issues}
  const ref=require('../../room-build/placement/coordinates.cjs').reference(geo.floors[p.floor],r.registration.bounds);
  const base=p.cells[0].at;
  for(const s of r.samples){
    const cell=world.cell(s.at),point=world.point(s.at,base);
    if(cell?.place!==id||s.solid!==cell.solid||!point||!equal(world.unproject(point,base),s.at)){
      bad('world-center',s.at);continue;
    }
    try{
      const xyz=ref.center(s.at);
      if(!equal(xyz.slice(0,2),s.point)||!equal(ref.cell(xyz),s.at))bad('room-center',s.at);
    }catch{bad('room-center',s.at)}
  }
  const remaining=new Set(world.at(id));
  for(const c of r.contacts){
    const e=world.edge(c.token),s=r.samples.find(v=>equal(v.at,c.at));
    if(!remaining.delete(c.token)||!e||['route','reverse','mode','origin','destination','at'].some(k=>!equal(c[k],e[k]))||
       c.at&&(!s||s.solid||!equal(s.point,c.point)))bad('transfer-contact',c.at);
  }
  for(const token of remaining)bad('missing-contact',world.edge(token).at);
  return issues;
}
function seams(id,rooms,data){
  const {geo,x}=data,ids=new Set([id]);
  const links=transfers(data).rows.filter(e=>e.origin===id||e.destination===id).map(e=>{
    ids.add(e.origin);ids.add(e.destination);
    return [e.token,geo.endpoints[e.token],x.rules.gates[e.route]];
  });
  const inputs=[...ids].map(k=>[k,rooms[k],geo.places[k],geo.floors[geo.places[k]?.floor]]);
  return C.hash([T.version(),inputs,links,transfers(data).issues.filter(i=>i.places.includes(id))]);
}
const group=rows=>rows.reduce((a,{reason})=>{a[reason]=(a[reason]||0)+1;return a},{});
function evaluate(record,data=space.read()){
  const registered=T.registeredFloor(record.registered),id=registered.id;
  const surface=A.audit({...record,registered});
  const known=Object.hasOwn(data.geo.places,id);
  const issues=known?registration(registered,data):[];
  const graph=known&&!issues.length?R.compare({...record,registered},data,surface):null;
  if(graph)issues.push(...graph.issues);
  if(surface.reason&&surface.reason!=='provisional-registration')issues.push({reason:surface.reason});
  for(const at of surface.missing)issues.push({reason:'missing-sample',at});
  for(const at of surface.conflicts)issues.push({reason:'conflicting-sample',at});
  if(!known&&!surface.reason){
    // New independent maps have no House world key yet. Check their own
    // declared edges now and defer the two runtime readers until registration.
    const rows=registered.samples.filter(c=>!c.solid);
    const want=R.topology(rows.map(c=>c.at),registered.barriers??[]);
    const d=A.diff(want,rows);
    for(const k of ['missingEdges','extraEdges'])for(const [at,to] of d[k])
      issues.push({reason:k,at,to});
  }
  const warnings=group(surface.cells.filter(c=>c.kind==='review'));
  if(!known)warnings['awaiting-world-registration']=1;
  if(graph?.reason)warnings[graph.reason]=1;
  const reached=new Set(graph?.modes.exploration?.entries.flatMap(e=>e.actual.map(String)));
  const isolated=surface.cells.filter(c=>c.kind==='floor'&&!reached.has(String(c.at)));
  if(graph?.entries.length&&isolated.length)warnings['no-inbound-path']=isolated.length;
  const summary={status:issues.length?'hold':!known||surface.reason?'review':'checked',
    issues:group(issues),warnings,entries:graph?.entries.length??0,
    routes:graph?.modes.exploration?.entries.reduce((n,e)=>n+(e.routes?.length||0),0)??0,
    cells:group(surface.cells)};
  return {summary,issues,isolated:isolated.map(c=>c.at),surface,graph};
}
function gate(record){return evaluate(record).summary}
function overlay({surface,issues,isolated}){
  const marks=new Set([...issues.map(i=>i.at),...isolated].map(String));
  const {cells}=surface,x=Math.max(0,...cells.map(c=>c.point[0]))+5,y=Math.max(0,...cells.map(c=>c.point[1]))+5;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+x+' '+y+'">'+
    cells.map(c=>{
      const color=marks.has(String(c.at))?'#dd415a':({floor:'#2d987e',outside:'#172230',blocked:'#6d6f76',review:'#e5b346'})[c.kind];
      return '<rect x="'+(c.point[0]-4.8)+'" y="'+(c.point[1]-4.8)+'" width="9.6" height="9.6" fill="'+color+'"/>';
    }).join('')+'</svg>';
}
function run(dir=C.home,out=path.resolve(__dirname,'../../../private/floor-coverage/r1/rooms')){
  fs.mkdirSync(out,{recursive:true,mode:0o700});
  const {rooms,head}=C.current(dir),lookup=C.lookup(dir),data=space.read();
  const code=C.hash(['./floor-audit.cjs','./floor-coverage.cjs','./floor-readers.cjs','../../continuous-space.cjs',
    '../../dm-house-crossings43.cjs','../../combat-space.cjs','../../encounter-placement.cjs',
    '../../room-walk.cjs','../../../game/room-travel.js','../../../game/square-map.js',
    '../../room-build/placement/coordinates.cjs'].map(f=>fs.readFileSync(require.resolve(f),'utf8')));
  const rows={},total={rooms:0,entrances:0,routes:0,held:0,rebuilt:0,issues:{},warnings:{},cells:{}};
  for(const [id,digest] of Object.entries(rooms)){
    const file=path.join(out,id+'.json'),svg=path.join(out,id+'.svg');
    const key=C.hash([code,digest,seams(id,rooms,data)]);
    let row;
    try{const old=C.read(file);if(old.key===key&&fs.existsSync(svg))row=old.summary}catch{}
    if(!row){
      const record=lookup(id);
      if(!record||C.describe(record).digest!==digest)throw Error('Stale catalog input');
      const evidence=evaluate(record,data);
      C.atomic(file,{key,...evidence});
      fs.writeFileSync(svg,overlay(evidence),{mode:0o600});
      row=evidence.summary;total.rebuilt++;
    }
    rows[id]=row;total.rooms++;total.entrances+=row.entries;total.routes+=row.routes;
    if(row.status==='hold')total.held++;
    for(const k of ['issues','warnings','cells'])for(const [why,n] of Object.entries(row[k]))
      total[k][why]=(total[k][why]||0)+n;
  }
  if(C.current(dir).head!==head)throw Error('Catalog changed during audit');
  C.atomic(path.join(out,'_transfers.json'),{head,code,...transfers(data)});
  C.atomic(path.join(out,'_summary.json'),{head,code,total,rows});
  return total;
}
module.exports={evaluate,gate,run,registration,transfers,seams};
if(require.main===module){
  const totals=run();console.log(JSON.stringify(totals));if(totals.held)process.exitCode=1;
}
