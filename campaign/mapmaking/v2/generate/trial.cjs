'use strict';
// One disposable copy for all drafts. These attempts have a separate evidence
// store. They cannot appear in the release manager as reviewed visits.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const C=require('../release/catalog.cjs'),M=require('../release/manage.cjs'),R=require('../release/rehearse.cjs');
const P=require('../review/reconcile/proof.cjs');
const G=require('./index.cjs');
const {read,save}=G;
const captureDir=name=>{
  assert(/^render-[a-zA-Z0-9]{6}$/.test(name));
  return path.join(P.base,name);
};
const reader='campaign/room-orbit-furnished.cjs';
const local=path.resolve(__dirname,'../../../..',reader);
function inputs(dir,study){
  const cohort=G.verify(dir),out=path.join(dir,study),build=read(out,'build');
  assert.equal(build.cohort,C.hash(cohort));
  assert.deepEqual(build.ids,build.rows.map(row=>row.id));
  assert(build.ids.length&&new Set(build.ids).size===build.ids.length&&build.ids.every(id=>cohort.names.includes(id)));
  const changes={},pins={};
  for(const row of build.rows){
    if(!row.digest)continue;
    assert(/^[a-f0-9]{64}$/.test(row.digest));
    const record=read(out,row.digest);
    const {id,digest}=C.describe(record);
    assert(record.review.preview&&id===row.id&&digest===row.digest);
    changes[id]=record;pins[id]=digest;
  }
  return {cohort,build,out,changes,pins};
}
function play(dir,study){
  const {cohort,build,out,changes,pins}=inputs(dir,study);
  const original=M.release(cohort.stage);
  const program=path.join(__dirname,'../batch');
  const explorer=C.hash(fs.readdirSync(program,{recursive:true}).sort().filter(f=>
    f.endsWith('.cjs')&&(f.startsWith('explore')||f==='journey.cjs')).map(f=>[f,P.sum(path.join(program,f))]));
  const log={version:22,build:C.hash(build),stage:cohort.stage,reader:P.sum(local),explorer,rows:[]};
  const file=path.join(out,'visits.json');
  if(fs.existsSync(file)){
    const prior=read(out,'visits');
    const {rows,host,...meta}=prior;
    assert.deepEqual({...meta,rows:[]},log,'Cannot mix changed inputs in a resumed run');
    log.rows=rows;log.host=host;
  }
  if(!Object.keys(changes).length){save(out,'visits',log);return}
  R.isolate(original,(snapshot,store)=>{
    fs.copyFileSync(local,path.join(snapshot,reader));
    fs.copyFileSync(require.resolve('../runtime/projection.cjs'),path.join(snapshot,'campaign/mapmaking/v2/runtime/projection.cjs'));
    const host=P.host(snapshot);
    if(log.host)assert.equal(log.host,host);
    log.host=host;
    C.publish(store,changes,pins,cohort.head);
    const run=require('../batch/explore.cjs').open({previous:original,snapshot});
    try{
      for(const row of build.rows){
        if(!row.digest)continue;
        const prior=log.rows.find(r=>r.id===row.id);
        if(prior){assert.equal(prior.digest,row.digest);continue}
        const item={id:row.id,digest:row.digest};
        try{
          const v=run.visit(row.id);
          item.metrics=v.metrics;
          if(!v.ok){
            item.stage=v.stage||'gameplay';item.reason=v.reason;
            if(v.partial?.entry)save(out,row.id+'.partial',v.partial);
          }
          else{
            const folder=fs.mkdtempSync(path.join(P.base,'render-'));
            C.atomic(path.join(folder,'frames.json'),[v.entry,v.after]);
            const frame=P.frames(folder);
            assert(frame.triangles===v.metrics.triangles&&frame.markers===v.metrics.markers&&v.metrics.steps>0);
            assert(v.metrics.digest===row.digest&&v.metrics.returnVerified&&v.metrics.restoreVerified&&v.metrics.reentryVerified);
            Object.assign(item,{capture:path.basename(folder),frame,stage:'render'});
          }
        }catch(e){item.stage='exception';item.error=G.reason(e)}
        log.rows.push(item);
        save(out,'visits',log);
        console.log('Visit',log.rows.length,'of',Object.keys(pins).length,item.stage);
      }
    }finally{run.close()}
  });
  G.verify(dir);
}
async function render(dir,study){
  const {out,build,cohort}=inputs(dir,study),log=read(out,'visits');
  assert.equal(log.build,C.hash(build));
  for(const item of log.rows){
    if(item.stage!=='render')continue;
    const folder=captureDir(item.capture);
    assert.deepEqual(P.frames(folder),item.frame);
    try{
      await require('../release/render.cjs').render(item.capture,cohort.stage);
      item.images=P.images(folder);
      item.stage='passed';
      delete item.error;
    }catch(e){item.error=G.reason(e)}
    save(out,'visits',log);
  }
  G.verify(dir);
}
function results(dir,study){
  const out=path.join(dir,study),build=read(out,'build'),visits=read(out,'visits');
  assert.equal(visits.build,C.hash(build));
  assert.deepEqual(visits.rows.map(v=>v.id),build.rows.filter(r=>r.digest).map(r=>r.id));
  return build.rows.map(r=>{
    if(!r.digest)return r;
    const v=visits.rows.find(x=>x.id===r.id);
    assert.equal(v.digest,r.digest);
    assert(/^[a-f0-9]{64}$/.test(r.digest));
    const record=C.describe(read(out,r.digest));
    assert.equal(record.digest,r.digest);assert.equal(record.id,r.id);
    if(v.stage==='passed'){
      const folder=captureDir(v.capture);
      assert.deepEqual(P.frames(folder),v.frame);
      assert.deepEqual(P.images(folder,v.images.script),v.images);
    }
    return {...r,...v};
  });
}
function score(dir,studies){
  const cohort=read(dir,'cohort'),original=results(dir,studies[0]);
  assert.deepEqual(original.map(r=>r.id),cohort.names);
  const first=read(path.join(dir,studies[0]),'build').cohort;
  const current=new Map(original.map(r=>[r.id,r]));
  let repeats=0;
  for(const study of studies.slice(1)){
    assert.equal(read(path.join(dir,study),'build').cohort,first);
    for(const row of results(dir,study)){
      assert(current.has(row.id));
      current.set(row.id,row);repeats++;
    }
  }
  const rows=[...current.values()],events=read(dir,'events');
  for(const e of events)assert(e.kind&&e.description&&(!e.id||current.has(e.id)));
  const part=list=>({...G.summary(list),gameplay:list.filter(r=>r.frame).length,
    furnishedPasses:list.filter(r=>r.stage==='passed'&&r.placements>0).length,
    visibleFurnishings:list.filter(r=>r.stage==='passed'&&r.metrics.pieces>0).length,
    requested:list.reduce((n,r)=>n+(r.population?.requested??0),0),
    structural:list.reduce((n,r)=>n+(r.population?.structural??0),0),
    actions:list.reduce((n,r)=>n+(r.population?.actions??0),0),
    bound:list.reduce((n,r)=>n+(r.population?.bound??0),0),
    inspections:list.reduce((n,r)=>n+(r.stage==='passed'?r.metrics.inspections:0),0)});
  const counted=events.reduce((counts,e)=>{counts[e.kind]=(counts[e.kind]??0)+1;return counts},{});
  const summary={original:part(original),final:part(rows),repeats,interventions:counted};
  save(dir,'score',{studies,rows,summary,events});
  return summary;
}
async function main(command,name,study='first',...args){
  const safe=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(s);
  assert(safe(name)&&safe(study)&&args.every(safe),'Use one private batch name and simple run labels');
  const dir=path.join(P.base,name);
  if(command==='freeze')return G.freeze(dir,study==='first'?'unbuilt':study);
  if(command==='score')return score(dir,[study,...args]);
  assert(['build','play','render','run'].includes(command));
  if(!fs.existsSync(path.join(dir,'events.json')))save(dir,'events',[]);
  if(['build','run'].includes(command)){
    const subset=args.length?args.map(v=>read(dir,'cohort').names[Number(v)-1]):undefined;
    const summary=await G.prepare(dir,study,subset);
    if(command==='build')return summary;
    console.log(JSON.stringify(summary));
  }
  if(['play','run'].includes(command))play(dir,study);
  if(['render','run'].includes(command))await render(dir,study);
  return G.summary(results(dir,study));
}
module.exports={inputs,play,render,score,results};
if(require.main===module){
  process.umask(0o077);
  main(...process.argv.slice(2)).then(summary=>console.log(JSON.stringify(summary)))
    .catch(e=>{console.error(e.message.slice(0,240),e.stack.split('\n')[1]);process.exitCode=1});
}
