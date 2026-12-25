'use strict';
// Exercise private authoring fixtures only. No source strings in the report.
const {check,survey,validate,hash,load,arrival:place,expand,first,full}=require('../campaign/room-geometry43.cjs');
const {party}=require('../campaign/room-party31.cjs');
const fs=require('node:fs'),path=require('node:path'),{isDeepStrictEqual:eq}=require('node:util');
const dir=path.resolve(__dirname,'../private/campaigns/production-maps/house43');
function reject(f){
  let failed=false;
  try{f()}catch{failed=true}
  check(failed);
}
function proof(api,inventory,geometry){
  const notes=[],actors=['hero','ally'],planner=party(api);
  const sides=Object.entries(geometry.endpoints).filter(([,x])=>x.discovery);
  check(sides.length===2);
  for(const [token,e] of sides){
    const r=inventory.routes[e.route].control,b=geometry.endpoints[e.reverse];
    check(b.discovery&&e.at&&e.landing&&eq(b.landing,e.at)&&eq(b.at,e.landing));
    const allow=()=>new Set([r]),deny=()=>new Set();
    const first=api.scene.get(e.at),last=api.scene.get(e.landing);
    check(!first.solid&&!last.solid&&first.place===e.origin&&last.place===e.destination);
    check(e.at[0]===e.landing[0]&&Math.abs(e.at[1]-e.landing[1])+Math.abs(e.at[2]-e.landing[2])===1);
    check(e.alternatives.length===1&&b.alternatives.length===1);
    for(const who of actors){
      const other=actors.find(k=>k!==who);
      const from=at=>({place:e.origin,at}),to=at=>({place:e.destination,at});
      const make=(at,wait)=>({actor:who,revision:0,party:{[who]:from(at),[other]:wait}});
      function play(kind,s,mode,expected,seat){
        const before=structuredClone(s),action={mode,route:r,...(seat?{seat}:{})};
        const go=()=>planner.prepare(s,action,allow);
        if(!expected){
          reject(go);check(eq(s,before));notes.push({token,who,kind,accepted:false,before});return;
        }
        const plan=go(),after=planner.settle(s,plan,allow);
        check(eq(s,before)&&eq(after.party[who],to(e.landing))&&after.revision===1);
        if(mode==='together')check(eq(after.party[other],to(e.alternatives[0])));
        else check(eq(after.party[other],s.party[other]));
        reject(()=>planner.settle(after,plan,allow));
        reject(()=>planner.settle(s,plan,deny));
        reject(()=>planner.prepare(after,action,deny));
        const inverse=planner.prepare(after,action,allow),returned=planner.settle(after,inverse,allow);
        check(eq(returned.party[who],from(e.at))&&returned.revision===2);
        check(eq(returned.party[other],mode==='together'?from(b.alternatives[0]):s.party[other]));
        notes.push({token,who,kind,accepted:true,before,steps:plan.steps,after,returnSteps:inverse.steps,returned});
      }
      // Single traveler with the second seat outside both rooms. Exercise
      // every reachable origin, including manual approach from the doorway.
      const remote={place:api.scene.input.outside,at:null};
      for(const at of api.scene.places.get(e.origin).open)play('alone',make(at,remote),'wait',true);
      const pair=make(e.at,from(b.alternatives[0]));
      play('paired',pair,'together',true);
      play('separated',pair,'wait',true);
      play('waiting-beside',make(b.alternatives[0],to(e.alternatives[0])),'wait',true);
      play('occupied',make(e.at,to(e.landing)),'wait',false);
      play('reserved-return',make(b.alternatives[0],from(e.at)),'wait',false);
      play('collision',pair,'together',false,e.landing);
      play('separated-group',make(e.at,remote),'together',false);
      // Remove each supported landing independently. A free alternative is
      // never evidence that the threshold itself can be traversed.
      for(const obstruction of [e.landing,...e.alternatives]){
        const blocked=new Set([obstruction.join(',')]);
        const available=[e.landing,...e.alternatives].filter(x=>!blocked.has(x.join(',')));
        check(available.length<2);
        const before=structuredClone(pair);
        const denied=arrival(e,true,[obstruction]);check(!denied&&eq(before,pair));
        notes.push({token,who,kind:'blocked',accepted:false,obstruction,before});
      }
    }
  }
  return notes;
}
function arrival(e,grouped,occupied){return place(e,{grouped,occupied})}
function verifyFull(inventory){
  const g=expand(),bytes=JSON.stringify(g)+'\n';
  check(hash(bytes)===full);
  if(process.argv[2]==='--publish'){
    const temp=path.join(dir,'.full-'+process.pid);
    fs.writeFileSync(temp,bytes,{mode:0o600,flag:'wx'});
    fs.renameSync(temp,path.join(dir,'full.json'));
  }
  check(eq(load(full),JSON.parse(bytes)));
  check(eq(Object.keys(g.places).sort(),Object.keys(inventory.places).sort()));
  check(eq(Object.keys(g.endpoints).sort(),Object.keys(inventory.endpoints).sort()));
  let metric=0,paired=0,alternatives=0,cross=0,shared=0;
  for(const [t,e] of Object.entries(g.endpoints)){
    const inv=inventory.endpoints[t],b=g.endpoints[e.reverse];
    check(['origin','destination','route','reverse'].every(k=>e[k]===inv[k]));
    check(e.status!=='held'&&e.occupiedHold&&e.distance===null);
    if(e.status==='measured')metric++;
    if(e.at&&e.landing&&e.at[0]!==e.landing[0])cross++;
    if(e.reference?.marks&&!Array.isArray(e.reference.marks[0]))shared++;
    if(e.at)check(eq(arrival(b,false,[]),[e.at]));
    if(!e.landing){check(e.status==='named'&&!arrival(e,false,[]));continue}
    check(eq(arrival(e,false,[]),[e.landing]));
    for(const grouped of [true,false])check(!arrival(e,grouped,[e.landing]));
    const seq=arrival(e,true,[]);
    if(seq){check(!e.pairHold&&seq.length===2&&!eq(...seq));paired++}
    else check(e.pairHold&&!e.alternatives.length);
    check(!arrival(e,true,e.alternatives));
    for(const q of e.alternatives){
      check(eq(arrival(e,true,e.alternatives.filter(x=>!eq(x,q))),[e.landing,q]));
      alternatives++;
    }
  }
  const locations=Object.values(g.places),cells=locations.flatMap(p=>p.cells);
  check(locations.filter(p=>p.status==='measured').length===65&&metric===140);
  const reached=new Set([inventory.entry]);
  for(const id of reached)for(const x of Object.values(g.endpoints))if(x.origin===id)reached.add(x.destination);
  check(reached.size===66&&!locations.some(p=>p.status==='held'));
  console.log('PASS full SHA-256',full);
  console.log('65 surveyed spaces, one threshold and one nontraversable index,',cells.length,'centers,',cells.filter(x=>!x.solid).length,'open');
  console.log(metric,'measured directions, 4 named,',cross,'cross-layer,',shared,'new shared-wall checks');
  console.log(paired,'paired destinations,',alternatives,'adjacent options,',144-paired,'specific metric pair exclusions');
}
function main(){
  const {api,inventory,result:g}=survey();
  g.occupancy=proof(api,inventory,validate(g));
  let tested=0;
  for(const x of Object.values(g.endpoints)){
    if(x.status==='held'){check(arrival(x,false,[])===null);continue}
    tested++;
    if(!x.landing)continue;
    check(arrival(x,false,[])&&!arrival(x,false,[x.landing]));
    check(!arrival(x,true,x.alternatives));
    for(const seat of x.alternatives){
      const opt=arrival(x,true,x.alternatives.filter(y=>!eq(y,seat)));
      check(eq(opt,[x.landing,seat])&&!eq(...opt));
    }
  }
  const bytes=JSON.stringify(g)+'\n',pin=hash(bytes);
  check(pin===first);
  if(process.argv[2]==='--publish'&&!fs.existsSync(path.join(dir,'geometry.json'))){
    check(fs.realpathSync(dir)===dir&&!(fs.statSync(dir).mode&0o077));
    const temp=path.join(dir,'.review-'+process.pid);
    fs.writeFileSync(temp,bytes,{mode:0o600,flag:'wx'});
    fs.renameSync(temp,path.join(dir,'geometry.json'));
  }
  check(eq(JSON.parse(bytes),load(pin)));
  const tamper=f=>{const copy=JSON.parse(bytes);f(copy);reject(()=>check(hash(JSON.stringify(copy)+'\n')===pin))};
  for(const key of ['revision','edition','scene','inputs','authority'])tamper(g=>{g[key]=null});
  reject(()=>load('0'.repeat(64)));
  for(const mutate of [x=>{x.landing=x.at},x=>{x.alternatives=[x.at]},x=>{x.permissions.push(true)}]){
    const copy=JSON.parse(bytes);
    mutate(Object.values(copy.endpoints).find(x=>x.discovery));
    reject(()=>validate(copy));
  }
  const stats=a=>Object.fromEntries(Object.entries(Object.groupBy(a,p=>p.status)).map(([k,x])=>[k,x.length]));
  const places=Object.values(g.places),ends=Object.values(g.endpoints),cells=places.flatMap(p=>p.cells);
  console.log('PASS geometry SHA-256',pin);
  console.log('locations',stats(places),'directions',stats(ends),'floor frames',Object.keys(g.floors).length);
  console.log('staged',places.filter(p=>p.model).length,'reviewed directions',tested,'centers',cells.length,'open',cells.filter(c=>!c.solid).length);
  console.log('paired and solo return cases',g.occupancy.filter(r=>r.accepted).length,'denied without movement',g.occupancy.filter(r=>!r.accepted).length);
  verifyFull(inventory);
}
try{main()}catch(e){
  console.error('HALT authoring comparison',e.stack?.split('\n').filter(s=>/geometry43.cjs:\d+/.test(s)).map(s=>s.match(/geometry43.cjs:(\d+)/)[1]));
  process.exitCode=1;
}
