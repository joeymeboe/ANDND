'use strict';
// Offline furnishing adapter. All final output, including holds and reader
// projections, passes through the v1 mapmaker. Proposals grant no authority.
const fs=require('node:fs');
const runner=require('../../runner/index.cjs');
const v1=require('../../index.cjs');
const stock=require('../../stock/index.cjs');
const {roles}=require('./roles.cjs');
const {flexibleGroups,supportRequest,planner}=require('./plan.cjs');
const {digest}=runner;
const renderer=digest([v1.renderer,...[__filename,require.resolve('./roles.cjs'),require.resolve('./plan.cjs'),
  require.resolve('../../stock/furniture/index.cjs')].map(f=>fs.readFileSync(f,'utf8'))]);
const open=(api,options)=>{
  const result=api.open(options);
  return result.value??result;
};
function refused(e,trace){
  return {version:1,value:null,dress:trace,findings:[{code:e.code,severity:'hold',subject:e.id,
    cause:e.code,owner:2,evidenceRef:'dress',suggestedChange:'Restore a compatible design for this role.'}]};
}
function sourceIntent(input){
  const source=input.instruction??input.entry;
  // v1 expands the extra visual templates after validating the original
  // inventory. Apply the same split to semantic locks on original markers.
  if(!Object.hasOwn(source,'packet')&&Array.isArray(source.groups)){
    const groups=source.groups.filter(g=>['dining','tabletop','fireplace'].includes(g?.template)&&
      typeof g.seats!=='number'&&g.parts===undefined);
    return runner.normalize({...source,groups},input.entry).value;
  }
  return runner.normalize(source,input.entry).value;
}
async function processRoom(input,providers,options,lib){
  const trace={version:2,roles:[],generated:[],probes:[],rooms:[]};
  const {register,revision}=options;
  let stockOptions=options.stockOptions??{};
  async function compile(row){
    const built=await v1.buildBatch([row],providers,{register,revision,stockOptions,concurrency:1});
    return built.value.rows[0].result;
  }
  // Respect v1's pinned-scene fast path. Only refits may change designs.
  const pinned=input.scene&&!input.observation&&!input.instruction&&!input.policy&&
    !input.arrangements&&!input.fixed&&!input.preferred&&!input.refit;
  const frozen=register.rooms[input.id];
  if(!input.entry||frozen?.status!=='measured'||!v1.sameAuthority(frozen,input.entry.room,register)||
      (pinned&&!input.semanticModels))return {...await compile(input),dress:trace};
  const intent=sourceIntent(input);
  if(!intent)return {...await compile(input),dress:trace};
  const fixed={...input.fixed};
  let active;
  if(input.observation){
    const observed=runner.observe(intent,input.observation);
    if(!observed.value)return {...await compile(input),dress:trace};
    active=new Set(observed.value.objects.map(m=>m.id));
  }
  trace.sourceRevision=intent.sourceRevision;
  try{trace.roles=roles(input,intent,lib,active)}
  catch(e){if(e.code==='semantic-role')return refused(e,trace);throw e}
  if(pinned){
    const mismatch=trace.roles.find(r=>input.scene.placements.some(p=>p.id===r.id&&!r.choices.includes(p.model)));
    if(mismatch)return refused({code:'semantic-role',id:mismatch.id},trace);
    return {...await compile(input),dress:trace};
  }
  for(const r of trace.roles)fixed[r.id]=r.choices[0];
  const groups=flexibleGroups(input,intent,fixed);
  if(!providers.stock){
    const extra=new Map();
    for(const group of groups){
      const request=supportRequest(group,lib);
      if(!request)continue;
      if(!extra.has(request.model)&&extra.size+(stockOptions.furniture?.length??0)>=64)continue;
      extra.set(request.model,request.request);
      fixed[group[0].id]=request.model;
      trace.generated.push({id:group[0].id,...request});
    }
    if(extra.size){
      stockOptions={...stockOptions,furniture:[...stockOptions.furniture??[],...extra.values()]};
      lib=open(stock,stockOptions);
    }
  }
  const plan=planner(input,intent,groups,lib,fixed,trace);
  for(let n=0;n<6;n++){
    const row=plan.candidate();
    const candidate=Object.keys(fixed).length?{...row,fixed:{...fixed}}:row;
    const result=await compile(candidate);
    const value=result.value;
    const failure=result.findings.find(f=>f.evidenceRef==='repair');
    trace.rooms.push({edits:Object.fromEntries(plan.edits),fixed:{...fixed},source:digest(row.entry.brief),
      placed:value?.placed??0,attempts:value?.fitAttempts??0,
      ...(failure?{reject:failure.code,marker:failure.subject}:{}),
      findings:result.findings.map(f=>f.code)});
    if(n<5&&failure&&failure.code!=='search-limit'&&value?.kind==='unbuilt'&&!input.observation&&!providers.project){
      const binding=trace.roles.find(r=>r.id===failure.subject);
      const next=binding?.choices[binding.choices.indexOf(fixed[binding.id])+1];
      if(next){fixed[binding.id]=next;continue}
      if(plan.retry(failure.subject))continue;
    }
    return {...result,dress:trace};
  }
}
function summarize(batch){
  const {rows,queue,reviews,rebuilt,reused}=batch;
  const count=fn=>rows.filter(fn).length;
  const summary={rooms:rows.length,rebuilt,reused,reviewGroups:queue.length,newReviews:reviews.length,
    held:count(r=>r.held),matchedSources:count(r=>r.result.value?.authority==='unchanged'),
    priorScenes:count(r=>r.result.value?.reused),attempts:0,dispositions:{},
    dress:{probes:0,groupFits:0,roomRetries:0,generated:0,translatedGroups:0,semanticRoles:0,firstPlaced:0,placed:0}};
  const d=summary.dress;
  for(const {cached,result:{dress:t,value:v}} of rows){
    const k=v?.kind??'held';
    summary.dispositions[k]=(summary.dispositions[k]??0)+1;
    const rooms=t?.rooms??[];
    d.placed+=v?.placed??0;
    d.firstPlaced+=rooms[0]?.placed??v?.placed??0;
    d.semanticRoles+=t?.roles.length??0;
    if(cached)continue;
    summary.attempts+=rooms.length?rooms.reduce((n,r)=>n+r.attempts,0):v?.fitAttempts??0;
    d.probes+=t?.probes.length??0;
    d.groupFits+=t?.probes.reduce((n,p)=>n+(p.attempts??0),0)??0;
    d.roomRetries+=Math.max(0,rooms.length-1);
    d.generated+=t?.generated.length??0;
    d.translatedGroups+=Object.keys(rooms.at(-1)?.edits??{}).length;
  }
  return summary;
}
async function buildBatch(inputs,providers={},options={}){
  const {register,cache,concurrency=2,revision,stockOptions={}}=options;
  if(register?.version!==1||!register.rooms||!Array.isArray(inputs))throw Error('Expected frozen register and room list');
  if(Object.keys(providers).length&&!revision)throw Error('External provider revision required');
  const lib=open(providers.stock??stock,stockOptions);
  const key=digest([renderer,revision??null,stockOptions]);
  const jobs=inputs.map(input=>{
    const {id}=input,room=register.rooms[id];
    const links=room?.contacts?.map(c=>register.rooms[c.destination]?.contacts?.find(o=>o.token===c.reverse)??null);
    return {id,input,deps:{renderer:key,input:digest(input),shape:digest([room,links,register.floors?.[room?.registration?.floor]]),
      families:lib.catalog.revision??digest(lib.catalog),style:input.style??{},state:digest(input.observation??null)}};
  });
  const batch=await runner.batch(jobs,job=>processRoom(job.input,providers,options,lib),{cache,concurrency});
  batch.value.summary=summarize(batch.value);
  return batch;
}
module.exports={buildBatch,renderer,disk:runner.disk};
