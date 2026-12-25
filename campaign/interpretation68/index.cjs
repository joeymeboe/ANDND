'use strict';
const fs=require('node:fs'),path=require('node:path');
const {recognize}=require('./rules.cjs');
const tables=require('./tables.cjs'),events=require('./events.cjs'),encounters=require('./encounters.cjs');
const {assemble}=require('./build.cjs');
const {hash}=require('./source.cjs');
const rules=hash(['native','source','layout','facts','meaning','vocabulary','rules','tables','events','encounters','build','index'].map(f=>fs.readFileSync(path.join(__dirname,f+'.cjs'),'utf8')));
function interpret(input,{sheet=null,review=null}={}){
  const d=recognize(input);
  tables.apply(d);
  events.apply(d);
  encounters.apply(d);
  const {source,spans,passages,facts,candidates,issues,sha256,intake}=d;
  const revision=hash([rules,sha256,spans,passages,facts,candidates,issues,sheet]);
  const current=review?.revision===revision;
  const questions=[],grouped=new Map();
  for(const {reason,refs,choices,group,clause,ranges} of issues){
    const id=hash([reason,group||refs,choices]);
    if(!grouped.has(id)){
      const q={id,reason,refs:[],choices:[...choices,'unresolved']};
      grouped.set(id,q);questions.push(q);
    }
    const q=grouped.get(id);
    if(clause)(q.claims??=[]).push({clause,ranges});
    for(const ref of refs)if(!q.refs.includes(ref))q.refs.push(ref);
    if(current&&review.answers?.[id]==='unresolved')q.deferred=true;
  }
  const byRef=new Map(spans.map(s=>[s.id,[]]));
  for(const c of candidates)for(const ref of c.refs)byRef.get(ref).push(c.id);
  for(const [ref,ids] of byRef)if(!ids.length&&!questions.some(q=>q.refs.includes(ref)))
    questions.push({id:hash([ref]),reason:'Unbound source',refs:[ref],choices:['unresolved']});
  const approval=current&&review.approve===true;
  let pack;
  if(!questions.length){
    if(!sheet)questions.push({id:'geometry',reason:'Supply surveyed placement sheet',refs:[],choices:['unresolved']});
    else{
      try{
        const checked=assemble({source,spans,candidates},sheet);
        if(approval)pack=checked;
        else questions.push({id:'approval',reason:'Review candidate records and geometry',refs:[],choices:['approve','unresolved']});
      }catch(e){
        if(!e.holds)throw e;
        for(const {path,reason} of e.holds){
          const refs=spans.filter(s=>'raw:'+s.raw===path).map(s=>s.id);
          questions.push({id:hash([path,reason]),path,reason,refs,choices:['unresolved'],stage:'67'});
        }
      }
    }
  }
  const dispositions=spans.map(s=>{
    const holds=questions.filter(q=>q.refs.includes(s.id)).map(q=>q.id);
    return {ref:s.id,records:byRef.get(s.id),holds,status:holds.length?'held':pack?'accepted':'candidate'};
  });
  const labels=candidates.filter(c=>['area','attachment','entity','connection'].includes(c.kind));
  for(const f of facts){
    if(f.candidate&&f.status!=='held')f.status=pack?'validated':'linked-candidate';
    f.executable=!!pack&&!!f.candidate&&candidates.some(c=>c.id===f.candidate&&c.kind==='action');
  }
  const placement={version:1,revision,labels,facts,questions,spans:spans.map(({text,...ref})=>ref),approved:!!pack};
  const faults=questions.map(q=>({
    key:q.id,stage:q.stage||'68',revision,location:q.path||q.refs,reason:q.reason,
    reproduction:q.refs.map(id=>spans.find(s=>s.id===id).raw),dependencies:[sha256,rules],
    remedy:q.choices,before:'held',after:'Reinterpret and verify under new review',status:q.deferred?'deferred':'open'
  }));
  return {version:1,rules,revision,sha256,source,intake,spans,passages,facts,candidates,dispositions,placement,
    questions,faults,stale:!!review&&!current,loadable:!!pack,...(pack?{pack}:{})};
}
module.exports={interpret};
if(require.main===module){
  const [file,out,sheet,review,...extra]=process.argv.slice(2);
  if(!file||!out||extra.length)throw Error('Expected input.txt|input.json private/fresh [sheet.json [review.json]]');
  const root=fs.realpathSync('private')+path.sep;
  const dir=path.resolve(out);
  if(!fs.realpathSync(path.dirname(dir)).concat(path.sep).startsWith(root))throw Error('Use private output');
  const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
  const input=file.endsWith('.json')?read(file):fs.readFileSync(file,'utf8');
  const result=interpret(input,{sheet:sheet&&read(sheet),review:review&&read(review)});
  fs.mkdirSync(dir,{mode:0o700});
  for(const [name,value] of Object.entries({result,placement:result.placement,issues:result.faults,pack:result.pack}))
    if(value)fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
  console.log(JSON.stringify({revision:result.revision,records:result.candidates.length,questions:result.questions.length,loadable:result.loadable}));
  if(!result.loadable)process.exitCode=2;
}
