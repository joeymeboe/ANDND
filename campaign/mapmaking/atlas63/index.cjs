'use strict';
// Private authoring only. No game catalog writes or campaign access.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {createHash}=require('node:crypto'),{spawnSync}=require('node:child_process');
const {compile}=require('../v2/unified/index.cjs');
const {create,replay}=require('../v2/unified/reader.cjs');
const {preview}=require('./preview.cjs');
const root=path.resolve(__dirname,'../../..');
const hash=data=>createHash('sha256').update(data).digest('hex');
function version(){
  const files=[...fs.readdirSync(__dirname).filter(n=>/\.(py|cjs|js|html)$/.test(n)),
    '../source63/__init__.py','../source63/extract.py','../v2/unified/index.cjs',
    '../v2/unified/reader.cjs','../../continuous-space.cjs','../../unified-route.cjs',
    '../../../game/room-orbit.js','../../../game/room-travel.js'];
  return hash(JSON.stringify(files.sort().map(name=>[name,hash(fs.readFileSync(path.join(__dirname,name)))])));
}
function regions(geo){
  // Separate islands are evidence, never a request to cut new openings.
  const cells=new Map(Object.values(geo.places).flatMap(p=>p.cells.filter(c=>!c.solid).map(c=>[String(c.at),c.at])));
  const adj=new Map([...cells.keys()].map(k=>[k,[]]));
  for(const e of geo.edges)adj.get(String(e.at)).push(e.landing);
  const parts=[];
  for(const start of [geo.entry,...cells.values()]){
    if(!cells.delete(String(start)))continue;
    const part=[start];
    for(const p of part)for(const q of adj.get(String(p)))if(cells.delete(String(q)))part.push(q);
    parts.push(part);
  }
  return parts;
}
function rehearse(geo,start=geo.entry){
  // Choose a long reversible journey by reachability. Actual steps must still
  // pass the same route query, move, and saved-decision replay as other drafts.
  function distances(inverse){
    const adj=new Map();
    for(const edge of geo.edges){
      const [u,v]=inverse?[edge.landing,edge.at]:[edge.at,edge.landing];
      const id=String(u);
      if(!adj.has(id))adj.set(id,[]);
      adj.get(id).push(v);
    }
    const seen=new Map([[String(start),{at:start,n:0}]]);
    for(const {at,n} of seen.values())for(const next of adj.get(String(at))??[])
      if(!seen.has(String(next)))seen.set(String(next),{at:next,n:n+1});
    return seen;
  }
  const forward=distances(false),back=distances(true);
  const options=[...forward.values()].filter(s=>back.has(String(s.at)));
  const goal=options.reduce((a,b)=>b.n>a.n?b:a).at;
  const result={reachable:forward.size,returnable:options.length,start,goal,
    transitions:geo.edges.length,steps:0,costFeet:0,path:[start],replay:false,roundTrip:false};
  if(String(goal)===String(start))return result;
  const speed=geo.edges.reduce((s,e)=>s+Math.ceil(e.costFeet),1);
  const reader=create(geo,{speed,at:start});
  const links=new Set(geo.edges.map(e=>e.at+'/'+e.landing));
  for(const to of [goal,start]){
    const step=reader.dispatch({type:'move',to});
    if(String(step.at)!==String(to))throw Error('Walk stopped before destination');
    for(const at of step.path){
      if(!links.has(result.path.at(-1)+'/'+at))throw Error('Walk left the source graph');
      result.path.push(at);
    }
    result.steps+=step.path.length;
    result.costFeet+=step.cost;
  }
  result.roundTrip=String(reader.state.at)===String(start);
  result.replay=replay(geo,JSON.parse(JSON.stringify(reader.save()))).head===reader.head;
  return result;
}
function run(files,output){
  const start=performance.now();
  if(!files.length)throw Error('Supply original images or PDFs');
  files=files.map(f=>fs.realpathSync(f));
  if(new Set(files).size!==files.length)throw Error('Repeated source');
  const out=path.resolve(output);
  fs.mkdirSync(path.dirname(out),{recursive:true,mode:0o700});
  fs.mkdirSync(out,{mode:0o700}); // immutable attempt, including failed runs
  const write=(name,value)=>fs.writeFileSync(path.join(out,name),typeof value==='string'?value:JSON.stringify(value),
    {flag:'wx',mode:0o600});
  const ticket={engine:version(),sources:files.map(f=>hash(fs.readFileSync(f)))};
  write('attempt.json',ticket);
  const summary={...ticket,authority:'authoring-only',permissions:[],status:'held',providerCalls:0};
  try{
    const local=path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3');
    const file=path.join(out,'observations.json');
    const r=spawnSync(process.env.ANDND_MAP_PYTHON||(fs.existsSync(local)?local:'python3'),
      ['-B','-m','campaign.mapmaking.atlas63.intake','--out',file,'--',...files],{cwd:root,encoding:'utf8'});
    if(r.error||r.status!==0)throw r.error||Error(r.stderr.slice(-1400)||'No source observations');
    const observations=fs.readFileSync(file);
    summary.observationHash=hash(observations);
    const observed=JSON.parse(observations),plan=observed.plan;
    if(ticket.engine!==version() || observed.sheets.some(s=>!ticket.sources.includes(s.source.sha256)))
      throw Error('Inputs changed during analysis');
    summary.holds=observed.holds;
    summary.startMethod=observed.startMethod;
    summary.sheets=observed.sheets.map(s=>({id:s.id,grid:s.calibration.grid,feet:s.calibration.feet,
      height:s.calibration.height,rotation:s.calibration.rotation,
      outlineMethod:s.outline?.method,outlinePixels:s.outline?.floorPixels,
      floor:s.surface?.rows.join('').split('.').length-1||0,uncertain:s.surface?.uncertain.length,
      wallEdges:s.surface?.walls.length,doorEdges:s.passages?.doors.length,stairEnds:s.passages?.stairs.length}));
    if(plan){
      write('plan.json',plan);
      const result=compile(plan,{inspection:true});
      write('compile.json',result.report);
      summary.compiled=result.ok;
      summary.holds.push(...result.report.errors.map(e=>e.startsWith('unreachable ')?'disconnected floor cells, see compile.json':e));
      const geo=result.geo??result.inspection;
      if(geo){
        summary.cells=result.report.surfaces.generated;
        summary.connections=result.report.connections.generated;
        summary.geometry=result.ok?'geometry.json':'disconnected-draft.json';
        write(summary.geometry,geo);
        const parts=regions(geo);
        summary.regions=parts.map(p=>p.length);
        write('regions.json',parts.map(p=>({size:p.length,sample:p[0]})));
        const trip=rehearse(geo);
        write('journey.json',trip);
        const {path:steps,...stats}=trip;
        summary.journey=stats;
        if(!trip.roundTrip||!trip.replay)summary.holds.push('no reversible journey verified');
        const islands=parts.slice(1).filter(p=>p.length>1).sort((a,b)=>b.length-a.length);
        if(islands.length){
          // A second, independently seeded reader only. No teleport in a route.
          const separate=rehearse(geo,islands[0][0]);
          write('separate-journey.json',separate);
          summary.separateTest={size:islands[0].length,steps:separate.steps,
            roundTrip:separate.roundTrip,replay:separate.replay};
        }
        const {html,stats:mesh}=preview(geo,steps,!result.ok,parts.slice(1).flat());
        write('preview.html',html);
        summary.mesh=mesh;
        summary.status=result.ok&&trip.roundTrip&&trip.replay?'rehearsed':'inspection-only';
      }
    }
  }catch(e){summary.failure=e.message;summary.status='failed'}
  summary.seconds=+( (performance.now()-start)/1000 ).toFixed(3);
  write('result.json',summary);
  return summary;
}
function cli(argv){
  const out=argv.indexOf('--out');
  if(out<=0||out!==argv.length-2)throw Error('Usage: trace IMAGE_OR_PDF ... --out NEW_PRIVATE_FOLDER');
  const r=run(argv.slice(0,out),argv[out+1]);
  const {holds,...other}=r;
  console.log(JSON.stringify({...other,holdCount:holds?.length,firstHolds:holds?.slice(0,4)}));
  if(r.status!=='rehearsed')process.exitCode=2;
}
module.exports={run,cli,version,rehearse,regions};
if(require.main===module){process.umask(0o077);cli(process.argv.slice(2))}
