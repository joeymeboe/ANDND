'use strict';
const {compile}=require('./compile.cjs');
const {search}=require('./repair/search.cjs');
const {draftReview}=require('../playtesting70/model.cjs');
const {sha}=require('../compiler64/verify.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const digest=x=>sha(JSON.stringify(x)??'undefined');

function records(spec){
  const rows=[];
  for(const group of ['actions','links','rooms','triggers']){
    if(!Array.isArray(spec?.[group]))continue;
    spec[group].forEach((row,i)=>{
      if(!row||typeof row!=='object')return;
      const path=group+'.'+i;
      rows.push({row,path});
      if(group==='links'&&row.reverse)rows.push({row:{source:row.source,...row.reverse},path:path+'.reverse'});
    });
  }
  return rows;
}

function locate(rows,hold){
  const {path,reason}=hold;
  const scoped=rows.filter(r=>r.row.source===path);
  const out=[];
  for(const {row,path:base} of scoped){
    const issue=field=>out.push({...hold,source:path,path:base+'.'+field});
    if(Array.isArray(row.requires)){
      if(reason==='invalid cost or prerequisites'&&row.requires.length!==new Set(row.requires).size)
        issue('requires');
      row.requires.forEach((id,i)=>{
        if(reason==='unknown prerequisite '+id)issue('requires.'+i);
      });
    }
    if(reason==='unknown area or blocked location for '+row.id)
      issue(row.from?'from':'at');
    if(reason==='unknown destination or blocked arrival for '+row.id)issue('to');
    if(reason==='unreachable or circular requirement for '+row.id)issue('requires');
    if(reason==='disconnected grid '+row.id)issue('grid');
  }
  return out.length?out:[hold];
}

function diagnose(spec,{budget=64,traces=[]}={}){
  const {pack,holds}=compile(spec),rows=records(spec);
  const result={spec,base:digest(spec),pack,attempts:0,trace:null,holds:holds.flatMap(h=>locate(rows,h))};
  if(!pack)return result;
  const {authoring,hold}=draftReview(pack);
  result.authoring=authoring;
  if(!Number.isSafeInteger(budget)||budget<0||!Array.isArray(traces)){
    result.holds.push({path:'options',reason:'invalid search budget or traces'});
    return result;
  }
  if(hold){
    result.holds.push(hold);
    return result;
  }
  try{
    const trace=search(pack,budget,traces);
    result.trace=trace;
    result.holds.push(...trace.holds);
    const reason=trace.unknown?'unverified in bounded search':'not reached';
    for(const id of trace.missing){
      const {path,row}=rows.find(r=>r.row.id===id);
      result.holds.push({path:path+(row.when?'.when':''),source:row.source,id,reason});
    }
    for(const id of trace.missingEndings)result.holds.push({path:'endings',id,reason});
  }catch{result.holds.push({path:'runtime',reason:'runtime or restore failure'})}
  return result;
}

// Only compiler-detected duplicate conjuncts are interchangeable without review.
// Reviewer decisions are supplied by the trusted caller, never by the spec.
function proposal(before,patch){
  const rows=records(before.spec);
  if(patch===undefined){
    const h=before.holds.find(h=>h.reason==='invalid cost or prerequisites'&&h.path.endsWith('.requires'));
    if(!h)return;
    const value=rows.find(r=>r.path+'.requires'===h.path).row.requires;
    if(!value.every(id=>typeof id==='string'))return;
    return {path:h.path,old:value,value:[...new Set(value)],source:h.source,method:'deduplicate'};
  }
  if(!patch||patch.base!==before.base||patch.reviewed!==true||
    typeof patch.reason!=='string'||!patch.reason.trim()||
    Object.keys(patch).some(k=>!['path','base','old','value','reviewed','source','reason'].includes(k)))return;
  const h=before.holds.find(h=>h.path===patch.path&&h.source&&h.source===patch.source);
  if(!h)return;
  const {path,old,value}=patch;
  const rec=rows.find(r=>path.startsWith(r.path+'.')&&!path.startsWith(r.path+'.reverse.'));
  if(!rec)return;
  const field=path.slice(rec.path.length+1);
  if(/^requires\.\d+$/.test(field)){
    if(typeof value!=='string'||!value||h.reason!=='unknown prerequisite '+old)return;
  }else if(['at','from','to'].includes(field)){
    if(!Array.isArray(old)||!Array.isArray(value)||value.length!==3||old[0]!==value[0]||
      !value.slice(1).every(Number.isSafeInteger)||!h.reason.includes('blocked'))return;
  }else if(field==='when'){
    if(!h.id||!old||!value||!equal(Object.keys(old).sort(),['eq','fact'])||
       !equal(Object.keys(value).sort(),['eq','fact'])||value.fact!==old.fact||typeof value.eq!==typeof old.eq)return;
  }else return;
  return {...patch,method:'reviewed'};
}

function repair(spec,options={}){
  const {budget=64,traces=[],patch,previous,maxAttempts=1}=options;
  const before=diagnose(spec,{budget,traces});
  const key=digest([before.base,budget,traces,patch,maxAttempts,before.holds,before.pack?.revision]);
  const reject=reason=>({...before,key,holds:[...before.holds,{path:'patch',reason}]});
  if(!Number.isSafeInteger(maxAttempts)||maxAttempts<0)return reject('invalid attempt budget');
  const fix=proposal(before,patch);
  if(!fix)return patch===undefined?{...before,key}:reject('stale, unreviewed or unrelated patch');
  if(!maxAttempts)return reject('attempt budget exhausted');
  const parts=fix.path.split('.'),name=parts.pop();
  const owner=x=>parts.reduce((obj,p)=>obj?.[p],x);
  if(!equal(owner(spec)?.[name],fix.old)||equal(fix.old,fix.value))return reject('expected value mismatch or no change');
  // Reuse only the exact candidate. Verify it again against current reader code.
  const retry=previous?.key===key&&equal(previous.fix,fix);
  if(retry&&previous.rolledBack)return {...reject('previous attempt rolled back'),fix,rolledBack:true,
    rejected:previous.rejected};
  let candidate;
  if(retry&&previous.rolledBack===false&&equal(owner(previous.spec)?.[name],fix.value)){
    const reverted=structuredClone(previous.spec);
    owner(reverted)[name]=fix.old;
    if(equal(reverted,spec))candidate=structuredClone(previous.spec);
  }
  const attempts=candidate?0:1;
  if(!candidate){
    candidate=structuredClone(spec);
    owner(candidate)[name]=structuredClone(fix.value);
  }
  const after=diagnose(candidate,{budget,traces});
  const audit={key,fix,attempts,before:{base:before.base,holds:before.holds,trace:before.trace}};
  if(after.holds.length)return {...before,...audit,rolledBack:true,
    rejected:{holds:after.holds,trace:after.trace,authoring:after.authoring}};
  return {...after,...audit,rolledBack:false};
}
module.exports={diagnose,repair,route:require('./repair/route.cjs').route};
