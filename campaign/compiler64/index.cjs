'use strict';
const {sha,pin,verify}=require('./verify.cjs');
const kinds={Talk:'npcs',Take:'items',Inspect:'events',Fight:'encounters',Door:'links'};
function hold(path,reason){
  const err=Error(path+' — '+reason);
  err.holds=[{path,reason}];
  throw err;
}
function parse(text){
  const p={version:1,areas:[],links:[],items:[],npcs:[],events:[],encounters:[]};
  let room;
  const unresolved=[];
  text.split(/\r?\n/).forEach((line,i)=>{
    line=line.trim();
    if(!line)return;
    const cite=line.match(/ @([1-9]\d*)$/);
    if(cite)line=line.slice(0,cite.index);
    const source=cite?'raw:'+cite[1]:'notes:'+(i+1);
    if(/<[^>]+>/.test(line))hold(source,'replace draft placeholder');
    if(room && /^[.#]+$/.test(line)){room.grid.push(line);return}
    const fields=line.split(/\s*\|\s*/);
    const [head,name,detail,last]=fields;
    const [verb,...args]=head.split(/\s+/);
    const xy=s=>/^\d+,\d+$/.test(s)?s.split(',').map(Number):null;
    const [id,pos,a,b,c,d]=args;
    const count={Adventure:1,Start:1,Room:2,Talk:2,Take:2,Inspect:2,Fight:6,Door:4,Goal:1};
    const columns={Adventure:2,Start:1,Room:3,Talk:3,Take:2,Inspect:3,Fight:3,Door:2,Goal:2};
    if(!Object.hasOwn(count,verb)||args.length!==count[verb]||fields.length<columns[verb]||
       fields.length>columns[verb]+Number(!['Adventure','Start','Room'].includes(verb))){
      unresolved.push({path:source,reason:'unsupported line or missing fields'});return;
    }
    if(verb==='Adventure'&&!p.id){p.id=id;p.title=name;return}
    if(verb==='Start'&&!p.start){p.start=id;return}
    if(verb==='Room'){
      room={id,name,text:detail,spawn:xy(pos),grid:[],source};
      p.areas.push(room);return;
    }
    if(!room||(!Object.hasOwn(kinds,verb)&&verb!=='Goal'))hold(source,'expected a room or unique header');
    const requires=(columns[verb]===3?last:detail)?.split(/\s*,\s*/)||[];
    const obj={id,name,area:room.id,at:xy(pos),requires,cost:1,source};
    if(verb==='Goal'){
      if(p.objective)hold(source,'duplicate goal');
      p.objective={...obj,id:'goal',at:xy(id)};return;
    }
    if(verb==='Door'){
      delete obj.area;
      Object.assign(obj,{from:room.id,to:a,arrival:xy(b)});
    }
    if(columns[verb]===3)obj.text=detail;
    if(verb==='Fight')obj.foe={name,hp:Number(a),ac:Number(b),attack:Number(c),damage:d};
    p[kinds[verb]].push(obj);
  });
  if(unresolved.length)throw Object.assign(Error('unsupported notes'),{holds:unresolved});
  return p;
}
function compile(text,{source,survey}={}){
  const p=text.trimStart().startsWith('{')?JSON.parse(text):parse(text);
  if(Object.hasOwn(p,'revision')||Object.hasOwn(p,'sources'))hold('pack','expected author records without revision and sources');
  p.sources=[{id:'notes',sha256:sha(text)}];
  if(source!==undefined)p.sources.push({id:'raw',sha256:sha(source)});
  if(survey!==undefined)p.sources.push({id:'survey',sha256:sha(survey)});
  p.revision=pin(p);
  verify(p);
  const lines={notes:text.split(/\r?\n/),raw:source?.split(/\r?\n/),survey:survey?.split(/\r?\n/)};
  for(const record of [...p.areas,...p.items,...p.events,...p.npcs,...p.links,...p.encounters,p.objective,
    ...Object.values(p.gameplay?.sources||{}).map(source=>({source}))]){
    const [file,line]=record.source.split(':');
    if(!lines[file]?.[line-1]?.trim())hold(record.source,'citation is empty or out of range');
  }
  if(survey!==undefined)require('./intake.cjs').matchSurvey(p,survey);
  return p;
}
function scan(text,survey){
  try{return {pack:compile(text,{survey}),holds:[]}}
  catch(error){
    const result=require('./intake.cjs').intake(text,survey);
    result.attempt=error.holds||[{path:'source',reason:error.message}];
    return result;
  }
}
module.exports={compile,scan};
if(require.main===module){
  const fs=require('node:fs');
  const read=file=>fs.readFileSync(file,'utf8');
  try{
    const args=process.argv.slice(2),scanning=args[0]==='--scan';
    if(scanning)args.shift();
    if(!args.length)hold('arguments','[--scan] input [--survey plan.json] [--source raw.txt]');
    const text=read(args.shift()),options={};
    while(args.length){
      const flag=args.shift();
      if(!args.length||!['--survey','--source'].includes(flag)||Object.hasOwn(options,flag.slice(2))||scanning&&flag==='--source')
        hold('arguments','unexpected flag or missing file '+flag);
      options[flag.slice(2)]=read(args.shift());
    }
    const result=scanning?scan(text,options.survey):compile(text,options);
    console.log(JSON.stringify(result,null,2));
    if(result.holds?.length)process.exitCode=2;
  }catch(e){console.error(JSON.stringify({holds:e.holds||[{reason:e.message}]}));process.exitCode=1}
}
