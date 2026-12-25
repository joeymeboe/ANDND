'use strict';
// Desktop authoring only. Convert a registered space and source inventory to
// isolated V2 candidates. Never change the original survey or approval ledger.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const V=require('../index.cjs'),C=require('../release/catalog.cjs');
const P=require('../review/reconcile/proof.cjs'),M=require('../release/manage.cjs');
const source=path.join(P.base,'../v1/root/inputs.json'),assessment=path.join(V.output,'assessment.json');
const file=(dir,name)=>path.join(dir,name+'.json');
const read=(dir,name)=>C.read(file(dir,name));
const save=(dir,name,value)=>C.atomic(file(dir,name),value);
const directory=dir=>fs.mkdirSync(dir,{recursive:true,mode:0o700});
const unique=values=>[...new Set(values)];
function baseline(kind='unbuilt'){
  assert(['unbuilt','shell'].includes(kind));
  const stage=M.liveName(),original=M.release(stage),catalog=C.current(M.catalog(original));
  const names=C.read(assessment).rows.filter(r=>r.kind===kind&&!Object.hasOwn(catalog.rooms,r.id)).map(r=>r.id);
  const {inputs}=C.read(source);
  assert(names.length&&new Set(names).size===names.length);
  for(const name of names){
    const matches=inputs.filter(r=>r.id===name);
    assert(matches.length===1&&!catalog.rooms[name]);
    assert(kind==='unbuilt'?!matches[0].scene:matches[0].scene?.placements.length===0);
  }
  return {names,head:catalog.head,source:P.sum(source),assessment:P.sum(assessment),stage,host:P.host(original)};
}
function freeze(dir,kind){
  const cohort=baseline(kind);
  directory(dir);
  fs.writeFileSync(file(dir,'cohort'),JSON.stringify({...cohort,kind,when:new Date().toISOString()}),
    {flag:'wx',mode:0o600});
  return {frozen:cohort.names.length,stage:cohort.stage};
}
function verify(dir){
  const {when,kind='unbuilt',...pins}=read(dir,'cohort');
  assert.deepEqual(pins,baseline(kind),'Source, roster, stage or live catalog changed. Freeze a new batch.');
  return {...pins,kind};
}
function version(){
  const files=fs.readdirSync(__dirname,{recursive:true}).sort().filter(n=>n.endsWith('.cjs')&&n!=='trial.cjs');
  return C.hash(files.map(n=>[n,P.sum(path.join(__dirname,n))]));
}
const reason=e=>({message:String(e.message).slice(0,240),line:e.stack?.split('\n').slice(1,3)});
function session(){
  const architecture=require('./architecture.cjs'),contents=require('./population.cjs');
  const stock=contents.stock??require('../../stock/index.cjs');
  const base=stock.open(),lib=base.value??base,revision=version();
  async function generate(input,register,context={}){
    const {id}=input;
    const row={id,stage:'architecture',holds:[],placements:0};
    try{
      const g=architecture.derive(input,register,context);
      row.geometry=g.evidence;
      row.holds.push(...g.holds);
      if(!g.room)return {row};
      assert.equal(g.room.id,id);
      assert(require('../../index.cjs').sameAuthority(register.rooms[id],g.room,register));
      row.outline=g.room.outline?.preview?'preview':'source';
      row.stage='contents';
      const p=contents.populate(input,register,g,{...context,lib});
      row.population=p.evidence;
      row.holds.push(...p.holds);
      if(!p.entry)return {row};
      assert.deepEqual(p.entry.room,g.room);
      const job={id,entry:p.entry,prior:input.prior,fixed:p.fixed??{},policy:{flexibleDecor:true}};
      row.stage='fit';
      const built=await V.buildBatch([job],p.providers??{stock},{register,revision,
        cache:context.cache,concurrency:1});
      const {row:meta,record}=built.decisions[0],fit=built.fitting.rows[0].result;
      row.findings=fit.findings.map(({code,subject})=>({code,subject}));
      row.holds=unique([...row.holds,...meta.holds,'review-required']);
      row.automaticFits=built.fitting.summary.attempts;
      row.reused=!!built.fitting.summary.reused;
      if(!record)return {row,job};
      const {registered:r,scene,review}=record;
      row.placements=scene.placements.length;
      row.stage='candidate';
      // A named transfer or a proposed mask must not become a drawn doorway.
      if(r.outline.preview||r.outline.loops.length!==1||r.contacts.some(c=>
        c.measure.kind!=='cardinal'||!c.measure.aperture))review.sight='partial-room';
      // A narrowly labeled source note may suggest a preview material.
      // It cannot clear the note or authorize a disposition by itself.
      const noted=new Set((input.prior?.holds??[]).flatMap(t=>{
        const m=/^finish: (stone|earth)\b/i.exec(t);
        return m?[m[1].toLowerCase()]:[];
      }));
      // A blind landing never authorizes a wall cut. The released whole-room
      // projector can show a coherent interior from inside its visibility
      // kernel, even when furniture excludes a square from walking.
      const supported=scene.placements.length&&r.outline.loops.length===1&&
        !r.outline.internal.length&&!r.outline.preview&&
        !row.holds.some(code=>['partition-review','water-and-elevation-review',
          'conflicting-aperture','reverse-or-edge'].includes(code));
      if(supported){
        const loop=r.outline.loops[0],kernel=r.samples.filter(s=>!s.solid&&
          loop.every(([x,y],i)=>{
            const [u,v]=loop[(i+1)%loop.length];
            return (u-x)*(s.point[1]-y)>(v-y)*(s.point[0]-x);
          }));
        if(kernel.length===r.samples.filter(s=>!s.solid).length)review.sight='open-room';
        else if(kernel.length){review.sight='partial-room';review.kernel=true}
      }
      const finish=context.finish??p.finish??g.finish??(noted.size===1?[...noted][0]:undefined);
      if(['earth','stone'].includes(finish))review.finish=finish;
      review.preview=true;
      const draft=C.describe(record);
      row.digest=draft.digest;
      row.sight=review.sight;
      return {row,job,record};
    }catch(e){row.error=reason(e);return {row}}
  }
  return {generate,revision};
}
function summary(rows){
  const count=fn=>rows.filter(fn).length;
  const counts=xs=>{const out={};for(const x of xs)out[x]=(out[x]??0)+1;return out};
  return {total:rows.length,outline:counts(rows.map(r=>r.outline??'unresolved')),
    candidates:count(r=>!!r.digest),furnished:count(r=>r.placements>0),
    placements:rows.reduce((n,r)=>n+r.placements,0),errors:count(r=>r.error),
    stops:counts(rows.map(r=>r.stage)),holds:counts(rows.flatMap(r=>unique(r.holds)))};
}
async function prepare(dir,study,subset){
  const cohort=verify(dir),{inputs,register}=C.read(source);
  const {generate,revision}=session(),cache=require('../dress/index.cjs').disk(path.join(dir,'fit-cache'));
  const out=path.join(dir,study);
  fs.mkdirSync(out,{mode:0o700});
  const ids=subset??cohort.names;
  assert(ids.length>0&&ids.every(id=>cohort.names.includes(id))&&unique(ids).length===ids.length);
  const result={cohort:C.hash(cohort),revision,ids,rows:[]};
  for(const id of ids){
    const input=inputs.find(x=>x.id===id);
    const {row,job,record}=await generate(input,register,{cache});
    if(job)save(out,id+'.job',job);
    if(record)save(out,row.digest,record);
    result.rows.push(row);
    save(out,'build',result);
  }
  assert.equal(version(),revision,'Generator changed during execution');
  verify(dir);
  return summary(result.rows);
}
module.exports={session,summary,prepare,freeze,verify,read,save,version,reason};
