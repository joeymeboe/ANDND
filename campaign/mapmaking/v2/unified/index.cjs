'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {align,assemble,index}=require('../../../continuous-space.cjs');
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const check=(condition,message)=>{if(!condition)throw Error(message)};
const key=String,int=Number.isSafeInteger;
const valid=id=>typeof id==='string'&&/^[\w.-]+$/.test(id)&&!(id in Object.prototype);
const inside=([i,j],[a,b,c,d])=>i>=a&&j>=b&&i<=c&&j<=d;
const dirs=[[0,1],[1,0],[0,-1],[-1,0]];
const dictionary=()=>Object.create(null);
function atomic(file,value){
  const temp=file+'.'+process.pid+'.tmp';
  fs.writeFileSync(temp,JSON.stringify(value),{mode:0o600});
  fs.renameSync(temp,file);
}
function sheet(f){
  const {id,rows,rotation=0,layer,height}=f;
  check(valid(id)&&int(layer)&&int(height)&&[0,90,180,270].includes(rotation),'invalid sheet '+id);
  const h=rows.length,w=rows[0]?.length;
  check(h&&w&&rows.every(r=>typeof r==='string'&&r.length===w),'ragged sheet '+id);
  const cells=[];
  for(let i=0;i<h;i++)for(let j=0;j<w;j++){
    check('.#'.includes(rows[i][j]),'unknown symbol '+id+' '+i+','+j);
    if(rows[i][j]==='.')cells.push([i,j]);
  }
  check(cells.length,'empty sheet '+id);
  return {h,w,cells};
}
function transform(f,[i,j]){
  const {h,w}=f;
  check(int(i)&&int(j)&&inside([i,j],[0,0,h-1,w-1]),'outside '+f.id+' '+[i,j]);
  const [s,e]=[[i,j],[j,h-1-i],[h-1-i,w-1-j],[w-1-j,i]][f.rotation/90];
  return [f.layer,s,f.fit.extent[1]-1-e];
}
function measure(requested,generated,waived=0){
  return {requested,generated,checked:generated,missing:requested-generated-waived,waived};
}
function compile(src,options={}){
  const report={source:hash(src),errors:[],waived:[],blocked:[],failures:[],checkpoints:[],reused:0,retries:0,providerCalls:0,
    journeys:{checked:0,status:'runtime review pending'}};
  try{
    const geo=build(src,report,options);
    if(!report.errors.length)return {ok:true,geo,report};
    // A disconnected draft can still be inspected. Never return it in the
    // candidate field or label its unexplained islands as intentionally sealed.
    if(options.inspection && report.errors.every(e=>e.startsWith('unreachable ')))
      return {ok:false,geo:null,inspection:geo,report};
  }catch(e){report.errors.push(e.message)}
  return {ok:false,geo:null,report};
}
function build(src,r,{cacheDir,afterStage}){
  const {floors:plans,doors=[],stairs=[],inventory=[],actions=[],occupants=[],sealed=[]}=src;
  check(src.version===1&&src.feet===5&&Array.isArray(plans)&&plans.length,'unsupported source or scale');
  const floors=dictionary(),places=dictionary(),endpoints=dictionary(),marks=new Map(),cells=new Map();
  const dependencies=dictionary(),reserved=new Set(),cuts=new Set(),ids=new Set();
  const version=hash([fs.readFileSync(__filename,'utf8'),fs.readFileSync(require.resolve('../../../continuous-space.cjs'),'utf8'),
    fs.readFileSync(require.resolve('../../../../game/room-travel.js'),'utf8')]);
  if(cacheDir)fs.mkdirSync(cacheDir,{recursive:true,mode:0o700});
  function stage(name,input,run){
    const pin=hash([version,name,input]);
    dependencies[name]=pin;
    const file=cacheDir&&path.join(cacheDir,pin+'.json');
    let result;
    if(file&&fs.existsSync(file)){
      try{
        const rec=JSON.parse(fs.readFileSync(file,'utf8'));
        if(rec.pin===pin&&hash([pin,rec.data])===rec.digest){result=rec.data;r.reused++}
      }catch{/* A partial checkpoint is a miss. */}
    }
    if(result===undefined){
      result=run();
      if(file)atomic(file,{pin,data:result,digest:hash([pin,result])});
    }
    r.checkpoints.push(name);
    afterStage?.(name);
    return result;
  }
  const unique=id=>{check(valid(id)&&!ids.has(id),'invalid or duplicate id '+id);ids.add(id)};
  for(const plan of plans){
    const {id,layer,height,rotation=0,marks:points={},regions=[]}=plan;
    check(!floors[id]&&!Object.values(floors).some(f=>layer===f.layer||height===f.height),'duplicate floor '+id);
    const {h,w,cells:points2}=stage('sheet.'+id,{id,layer,height,rotation,rows:plan.rows},()=>sheet(plan));
    const f=floors[id]={id,layer,height,rotation,h,w,frame:id,fit:{feet:5,extent:rotation%180?[w,h]:[h,w]}};
    for(const [name,p] of Object.entries(points)){
      check(valid(name)&&p.length===2,'invalid mark '+name);
      if(!marks.has(name))marks.set(name,[]);
      marks.get(name).push(transform(f,p));
    }
    for(const region of regions){
      unique(region.id);
      const a=region.rect;
      check(a.length===4&&a.every(int)&&inside(a,a),'invalid rectangle '+region.id);
      transform(f,a);transform(f,a.slice(2));
    }
    for(const point of points2){
      const tags=regions.filter(t=>inside(point,t.rect));
      check(tags.length<=1,'overlapping regions '+id+' '+point);
      const place=tags[0]?.id??'floor:'+id;
      const p=places[place]??={floor:id,layer,source:id,status:'measured',cells:[],barriers:[]};
      const at=transform(f,point),c={id:key(at),at,neighbors:[]};
      p.cells.push(c);
      cells.set(c.id,{c,place,point,floor:id});
    }
  }
  const transforms=stage('alignment',[floors,[...marks]],()=>{
    align(floors,marks,plans[0].layer);
    return Object.fromEntries(Object.entries(floors).map(([id,f])=>[id,f.anchor]));
  });
  for(const f of Object.values(floors))f.anchor=transforms[f.id];
  const resolve=(addr,reserve=true)=>{
    check(Array.isArray(addr)&&addr.length===3&&floors[addr[0]],'invalid address '+addr);
    const at=transform(floors[addr[0]],addr.slice(1));
    check(cells.has(key(at)),'not open '+addr);
    if(reserve)reserved.add(key(at));return at;
  };
  const entry=resolve(src.entry),closed=sealed.map(q=>resolve(q));
  const actors=occupants.map(({id,at})=>{unique(id);return {id,at:resolve(at)}});
  check(new Set(actors.map(a=>key(a.at))).size===actors.length,'overlapping occupants');
  function connect(id,a,b,oneWay,feet,shot={}){
    unique(id);
    const token=id+':forward',back=id+':reverse';
    function add(t,at,landing,reverse){
      const pair=key(at)+'/'+key(landing);
      check(!cuts.has(pair),'duplicate crossing '+id);
      endpoints[t]={origin:cells.get(key(at)).place,destination:cells.get(key(landing)).place,
        route:id,reverse,status:'measured',at,landing,alternatives:[],mode:feet?'stair':'door',
        ...(feet?{stairLengthFeet:feet,...shot}:{})};
      cuts.add(pair);
    }
    add(token,a,b,oneWay?null:back);
    if(!oneWay)add(back,b,a,token);
    cuts.add(key(b)+'/'+key(a));
  }
  for(const {a,b} of src.walls??[]){
    const u=resolve(a,false),v=resolve(b,false);
    check(u[0]===v[0]&&Math.abs(u[1]-v[1])+Math.abs(u[2]-v[2])===1,'invalid partition');
    check(!cuts.has(key(u)+'/'+key(v)),'duplicate partition');
    cuts.add(key(u)+'/'+key(v));cuts.add(key(v)+'/'+key(u));
    for(const owner of new Set([cells.get(key(u)).place,cells.get(key(v)).place]))
      places[owner].barriers.push([u.slice(1),v.slice(1)]);
  }
  for(const {id,a,b,oneWay=false} of doors){
    const u=resolve(a),v=resolve(b);
    check(typeof oneWay==='boolean'&&u[0]===v[0]&&Math.abs(u[1]-v[1])+Math.abs(u[2]-v[2])===1,'invalid door '+id);
    connect(id,u,v,oneWay);
  }
  const groups=Map.groupBy(stairs,s=>s.id);
  for(const [id,pair] of groups){
    const [a,b]=pair.map(s=>({...s,point:resolve(s.at)}));
    const both=a.direction==='both'&&b?.direction==='both';
    if(pair.length!==2||a.point[0]===b.point[0]||!Number.isFinite(a.feet)||a.feet<=0||a.feet!==b.feet||
       !both&&pair.map(s=>s.direction).sort().join()!=='in,out'){
      r.errors.push('check stair '+id+' marks '+JSON.stringify(pair.map(s=>s.at)));continue;
    }
    const shot={};
    if(pair.some(s=>s.shotFeet!==undefined||s.shotCover!==undefined)){
      check(Number.isFinite(a.shotFeet)&&a.shotFeet>0&&a.shotFeet===b.shotFeet&&
        a.shotCover===b.shotCover&&[undefined,0,2,5].includes(a.shotCover),'check shot evidence '+id);
      shot.shotFeet=a.shotFeet;shot.shotCover=a.shotCover??0;
    }
    const reverse=a.direction==='in';
    connect(id,reverse?b.point:a.point,reverse?a.point:b.point,!both,a.feet,shot);
  }
  for(const {c} of cells.values()){
    const [l,i,j]=c.at;
    for(const [di,dj] of dirs){
      const b=[l,i+di,j+dj];
      if(cells.has(key(b))&&!cuts.has(c.id+'/'+key(b)))c.neighbors.push(b);
    }
  }
  const geo=assemble({floors,places,endpoints,entry,occupants:actors,dependencies,revision:r.source});
  const world=index(geo);
  for(const {c} of cells.values())check(key(world.unproject(world.point(c.at,entry),entry))===c.id,'bad transform '+c.id);
  r.surfaces=measure(cells.size,world.cellCount);
  r.connections=measure(doors.length+groups.size,new Set(Object.values(endpoints).map(e=>e.route)).size);
  const adjacency=new Map([...cells.keys()].map(k=>[k,[]]));
  for(const e of geo.edges)adjacency.get(key(e.at)).push(key(e.landing));
  function reach(start,blocked){
    const seen=new Set([key(start)]);
    for(const k of seen)for(const next of adjacency.get(k))if(!blocked.has(next))seen.add(next);
    return seen;
  }
  const isolated=new Set();
  for(const start of closed)for(const k of reach(start,new Set()))isolated.add(k);
  const open=reach(entry,new Set());
  if([...isolated].some(k=>open.has(k)))r.errors.push('sealed area connected');
  const missing=[...cells.keys()].filter(k=>!open.has(k)&&!isolated.has(k));
  const cause=r.errors.filter(e=>e.startsWith('check stair '));
  if(missing.length){
    const details='unreachable '+missing.join(' ');
    if(cause.length)r.blocked.push({surfaces:missing,cause});
    else{r.errors.push(details);cause.push(details)}
  }
  const blockedIds=new Set();
  function defer(id,dependsOn){
    blockedIds.add(id);r.blocked.push({id,dependsOn,cause});
  }
  const refs=actions.map(({id,prop,at,named,encounter})=>{
    unique(id);
    check([prop!=null,at!=null,named===true].filter(Boolean).length===1,'ambiguous action '+id);
    check(encounter===undefined||valid(encounter)&&at,'invalid encounter '+id);
    return prop!=null?{id,prop}:named?{id,named}:{id,at:resolve(at),...(encounter?{encounter}:{})};
  });
  const requests=inventory.map(({id,kind,floor,zone,optional=false})=>{
    unique(id);
    check(floors[floor]&&typeof optional==='boolean','invalid inventory '+id);
    if(zone){
      check(zone.length===4&&zone.every(int)&&inside(zone,zone),'invalid zone '+id);
      transform(floors[floor],zone);transform(floors[floor],zone.slice(2));
    }
    const supported=['chest','table','chair','rug'].includes(kind);
    const area=[...cells.values()].filter(x=>x.floor===floor&&(!zone||inside(x.point,zone)));
    if(supported&&area.length&&area.every(x=>missing.includes(x.c.id))){
      defer(id,floor);return null;
    }
    const choices=supported?area.filter(x=>open.has(x.c.id)&&!reserved.has(x.c.id))
      .map(x=>x.c).sort((a,b)=>a.neighbors.length-b.neighbors.length):[];
    return {id,kind,optional,choices};
  }).filter(Boolean).sort((a,b)=>a.optional-b.optional||a.choices.length-b.choices.length);
  const fit=stage('placement',[[...adjacency],entry,[...reserved],requests],()=>{
    const blocked=new Set(),used=new Set(),placed=[],waived=[];
    let retries=0;
    function fits(c,solid,others){
      if(used.has(c.id))return false;
      if(solid)blocked.add(c.id);
      const seen=reach(entry,blocked);
      const accessible=cell=>cell.neighbors.some(n=>seen.has(key(n)));
      if(seen.size===open.size-blocked.size&&(!solid||accessible(c))&&
        others.every(p=>!p.solid||accessible(cells.get(key(p.at)).c)))return true;
      blocked.delete(c.id);return false;
    }
    function solve(i){
      if(i===requests.length)return true;
      const {id,kind,optional,choices}=requests[i],solid=kind!=='rug';
      for(const c of choices){
        if(retries>=10000)return false;
        if(fits(c,solid,placed)){
          used.add(c.id);placed.push({id,kind,at:c.at,solid});
          if(solve(i+1))return true;
          used.delete(c.id);placed.pop();
        }
        blocked.delete(c.id);retries++;
      }
      if(optional){waived.push(id);if(solve(i+1))return true;waived.pop()}
      return false;
    }
    const complete=solve(0);
    if(!complete){
      // No promotion on a partial fit. Retain independent evidence even
      // if a required request had no candidates or exhausted search.
      blocked.clear();used.clear();placed.length=0;
      for(const {id,kind,optional,choices} of requests){
        const solid=kind!=='rug';
        const fit=choices.find(c=>fits(c,solid,placed));
        if(fit){used.add(fit.id);placed.push({id,kind,at:fit.at,solid})}
        else if(optional)waived.push(id);
      }
    }
    return {placements:placed,waived,retries};
  });
  geo.placements=fit.placements;r.waived=fit.waived;r.retries=fit.retries;
  const byId=new Map(geo.placements.map(p=>[p.id,p]));
  const blocked=new Set(geo.placements.filter(p=>p.solid).map(p=>key(p.at)));
  const final=reach(entry,blocked);
  check(final.size===open.size-blocked.size,'placement isolated a goal');
  for(const q of requests)if(!byId.has(q.id)&&!r.waived.includes(q.id)){
    r.failures.push(q.id);r.errors.push('unplaced '+q.id);
  }
  geo.actions=[];
  for(const ref of refs){
    if(blockedIds.has(ref.prop)||ref.at&&missing.includes(key(ref.at))){
      defer(ref.id,ref.prop??key(ref.at));continue;
    }
    if(ref.prop!=null){
      const p=byId.get(ref.prop);
      if(!p){r.errors.push('missing prop for '+ref.id);continue}
      ref.at=p.at;ref.approach=p.solid?world.cell(p.at).neighbors.find(n=>final.has(key(n))):p.at;
    }
    if(!ref.named&&!final.has(key(ref.approach??ref.at))){r.errors.push('unreachable action '+ref.id);continue}
    geo.actions.push(ref);
  }
  // Rebuild the index against the final occupied surfaces. Never retain
  // pre-placement adjacency in either the serialized graph or the WeakMap.
  const furnished=dictionary();
  for(const [id,p] of Object.entries(places)){
    furnished[id]={...p,cells:p.cells.map(c=>blocked.has(c.id)?
      {...c,solid:true,neighbors:[]}:{...c,solid:false,neighbors:c.neighbors.filter(n=>!blocked.has(key(n)))})};
  }
  const candidate=assemble({...geo,places:furnished});
  r.placements=measure(inventory.length,geo.placements.length,r.waived.length);
  r.bindings=measure(actions.length,geo.actions.length);
  r.results={
    inventory:inventory.map(({id})=>({id,status:byId.has(id)?'placed':blockedIds.has(id)?'blocked':r.waived.includes(id)?'waived':'missing'})),
    actions:actions.map(({id})=>({id,status:geo.actions.some(a=>a.id===id)?'bound':blockedIds.has(id)?'blocked':'missing'}))
  };
  r.gameplay=hash([transforms,candidate.edges,entry,actors,geo.actions,[...blocked]]);
  r.scenery=hash(geo.placements);
  r.digest=hash(candidate);
  return candidate;
}
module.exports={compile};

function house(){
  const T=require('../../../dm-house-crossings43.cjs'),G=require('../../../room-geometry43.cjs');
  const raw=G.load(G.full),geo=T.floorPlan(raw),world=index(geo);
  const cells=Object.values(geo.places).flatMap(p=>p.cells);
  for(const place of Object.values(geo.places))for(const {at} of place.cells){
    const base=place.cells[0].at;
    check(key(world.unproject(world.point(at,base),base))===key(at),'registration changed');
  }
  const links=Object.keys(raw.endpoints).map(token=>{
    const e=world.edge(token);
    check(e&&key(e.at)===key(raw.endpoints[token].at)&&key(e.landing)===key(raw.endpoints[token].landing),'transfer changed');
    return e;
  });
  const walkable=cells.filter(c=>world.cell(c.at).walkable).length;
  const vertical=links.filter(e=>e.vertical),named=links.filter(e=>e.status==='named');
  return {ok:true,geo,report:{source:hash(raw),digest:hash(geo),errors:[],providerCalls:0,
    surfaces:measure(cells.length,world.cellCount),connections:measure(links.length,world.linkCount),
    walkable,vertical:vertical.length,unmeasured:vertical.filter(e=>e.measuredFeet===null).length,
    named:named.length,steps:geo.edges.length}};
}
module.exports.house=house;
if(require.main===module){
  const [source,dir]=process.argv.slice(2);
  check(source&&dir,'usage: node index.cjs plan.json|--house staging-directory');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  let result;
  try{
    result=source==='--house'?house():compile(JSON.parse(fs.readFileSync(source,'utf8')),{cacheDir:path.join(dir,'cache')});
  }catch(e){result={ok:false,report:{errors:[e.message]}}}
  const {ok,geo,report}=result;
  const file=ok?report.digest+'.json':null;
  if(ok)atomic(path.join(dir,file),geo);
  const receipt={ok,file,report};
  atomic(path.join(dir,'run-'+hash(receipt)+'.json'),receipt);
  atomic(path.join(dir,'last.json'),receipt);
  console.log(JSON.stringify({ok,file,errors:report.errors.length}));
  if(!ok)process.exitCode=1;
}
