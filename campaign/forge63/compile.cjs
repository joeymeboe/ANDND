'use strict';
const {isDeepStrictEqual:eq}=require('node:util');
const {pin,sha,verify}=require('../compiler64/verify.cjs');
const {problem}=require('../compiler64/validate.cjs');
const {survey}=require('./compile/survey.cjs');

function fields(obj,path,keys){
  if(!obj||typeof obj!=='object'||Array.isArray(obj))problem(path,'expected record');
  for(const key of Object.keys(obj))if(!keys.includes(key))problem(path+'.'+key,'unsupported field');
}
function list(value,path,min=0){
  if(!Array.isArray(value)||value.length<min)problem(path,'expected array of length >= '+min);
  return value;
}
function point(value,path){
  if(list(value,path,3).length!==3||typeof value[0]!=='string')problem(path,'expected [area,x,y]');
  return value;
}
function protect(pack,sources,banned){
  // Copy no document, claim or review payload into reader data. Additionally
  // detect long copied passages, exact source lines and author exclusions.
  const normalize=s=>s.toLowerCase().replace(/\s+/g,' ').trim();
  const docs=[...sources.values()].map(normalize);
  const lines=new Set([...sources.values()].flatMap(s=>s.split(/\r?\n/).map(normalize)));
  const terms=list(banned,'exclude').map(normalize);
  function check(v,path){
    if(typeof v==='string'){
      const s=normalize(v);
      if(terms.some(t=>s.includes(t))||s.length>=12&&lines.has(s))
        problem(path,'excluded or copied source text');
      for(let i=0;i+48<=s.length;i++)if(docs.some(d=>d.includes(s.slice(i,i+48))))
        problem(path,'copied source passage');
    }else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v)){
      if(!Array.isArray(v))check(k,path);
      check(x,path+'.'+k);
    }
  }
  const {areas,...rest}=pack;
  check(rest,'pack');
  areas.forEach(({grid,...a},i)=>check(a,'rooms.'+i));
}

// Typed claims are evidence about the author draft, never executable instructions.
function binding(spec,claim,rows,path){
  const v=claim.value, norm=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const same=(a,b)=>typeof a==='string'&&norm(a)===norm(b)&&!!norm(a);
  const names=(s,name)=>typeof name==='string'&&norm(name)&&(' '+norm(s)+' ').includes(' '+norm(name)+' ');
  const action=row=>spec.actions.find(a=>a.id===row.id);
  const matches=row=>{
    const a=action(row);
    switch(claim.kind){
      case 'area': return rows.length===1&&row.grid&&same(row.id,v.key)&&same(row.name,v.title);
      case 'connection': return rows.length===1&&same(row.from,v.from)&&same(row.to,v.to);
      case 'encounter': return rows.length===v.count&&a?.kind==='fight'&&same(row.foe?.name,v.name);
      case 'entity': return rows.length===v.count&&['item','talk','inspect'].includes(a?.kind)&&same(row.name,v.name);
      case 'action': {
        // A literal pickup is supported. Broader phrases still need author review.
        const pickup=/^take (?:the |a |an )?(.+?)[.!]?$/i.exec(v.effects.join(' '));
        return rows.length===1&&v.id===row.id&&a?.kind==='item'&&pickup&&same(pickup[1],row.name)&&
          !v.prerequisites.length&&!row.requires.length&&row.when===undefined&&!a.choice&&!row.effects;
      }
      case 'requirement': return names(v.text,row.name)||names(v.text,row.id);
      default:return false;
    }
  };
  if(!rows.every(matches))problem(path,'unsupported or inconsistent claim-to-record mapping');
}

function evidence(spec,sources,records,cite){
  let claims;
  if(Object.hasOwn(spec,'resolution')){
    fields(spec.resolution,'resolution',['input','answers','options']);
    const {input,answers,options}=spec.resolution;
    const result=require('./resolve.cjs').resolve(input,answers,options);
    if(result.holds.length)problem('resolution','unresolved evidence ('+result.holds.length+')');
    if(!sources.has('raw')||result.source!==sources.get('raw'))problem('resolution','source mismatch');
    claims=new Map(result.claims.map(c=>[c.id,c]));
  }
  const seen=new Set(),covered=new Set();
  for(const [i,r] of list(spec.requirements,'requirements',1).entries()){
    const path='requirements.'+i;
    fields(r,path,claims?['id','kind','value','records']:['id','source','records']);
    if(typeof r.id!=='string'||!r.id.trim()||seen.has(r.id))problem(path,'missing or duplicate requirement');
    seen.add(r.id);
    const claim=claims?.get(r.id);
    if(claims){
      if(!claim||r.kind!==claim.kind||!eq(r.value,claim.value))problem(path,'unverified claim or changed value');
    }else cite(r.source,path);
    const ids=list(r.records,path+'.records',1);
    if(new Set(ids).size!==ids.length)problem(path,'duplicate record binding');
    for(const id of ids){
      covered.add(id);
      const row=records.get(id);
      if(!row)problem(path+'.records','missing required record '+id);
      if(claim?!claim.lines.some(n=>row.source==='raw:'+n):row.source!==r.source)
        problem(path+'.records','record citation differs from requirement');
    }
    if(claim)binding(spec,claim,ids.map(id=>records.get(id)),path);
  }
  for(const [id,row] of records)if(!spec.rooms.some(room=>room.id===id)&&!covered.has(id))problem('requirements','unmapped gameplay record '+id);
  if(claims&&seen.size!==claims.size)problem('requirements','unmapped interpreted claim');
}

function measured(spec,sources,records){
  const owner=new Map(),joins=new Set(),used=new Set();
  for(const [i,s] of list(spec.surveys,'surveys').entries()){
    const path='surveys.'+i;
    fields(s,path,['id','bindings']);
    if(!sources.has(s.id)||used.has(s.id))problem(path,'missing or duplicate survey');
    used.add(s.id);
    const map=survey(s.id,sources.get(s.id));
    for(const a of map.rooms){
      const row=spec.rooms.find(r=>r.id===a.id);
      if(!eq(a.grid,row?.grid)||!eq(a.spawn,row.spawn))problem(path,'modified or absent measured room '+a.id);
      owner.set(a.id,s.id);
    }
    for(const l of map.links){
      const row=spec.links.find(r=>r.id===l.id);
      if(!eq(l.from,row?.from)||!eq(l.to,row.to)||row.reverse!==false)problem(path,'missing or altered crossing '+l.id);
      joins.add(l.id);
    }
    fields(s.bindings,path+'.bindings',map.actions.map(a=>a.id));
    const bound=new Set();
    for(const a of map.actions){
      const row=records.get(s.bindings[a.id]);
      if(!row||!eq([row.area||row.from,...(row.at||[])],a.at))problem(path+'.bindings.'+a.id,'missing or displaced action');
      const action=spec.actions.find(x=>x.id===row.id);
      if(!action||bound.has(row.id)||!(a.verb===action.kind||a.verb==='inspect'&&['talk','item','fight'].includes(action.kind)))
        problem(path+'.bindings.'+a.id,'duplicate or incompatible action');
      bound.add(row.id);
    }
  }
  for(const l of spec.links){
    const id=owner.get(l.from[0]);
    if(id&&id===owner.get(l.to[0])&&!joins.has(l.id))problem(l.id,'unmeasured internal crossing');
  }
}

// verify(p) already checked every spawn, link arrival, encounter cell and
// rule reference. Count only walkable cells in the connected component.
function checkRooms(p){
  const capacity=new Map();
  for(const room of p.areas){
    const seen=new Set([room.spawn.join()]),queue=[room.spawn];
    for(const [x,y] of queue)for(const xy of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){
      if(room.grid[xy[1]]?.[xy[0]]==='.'&&!seen.has(xy.join())){
        seen.add(xy.join());queue.push(xy);
      }
    }
    if(seen.size!==room.grid.join('').split('.').length-1)problem(room.source,'disconnected grid '+room.id);
    capacity.set(room.id,seen.size);
  }
  const need=(id,at,n)=>{
    if(!(capacity.get(id)>=n))problem('rooms',id+' at '+at+' needs '+n+' connected floor tiles');
  };
  const party=2;
  need(p.start,p.areas.find(room=>room.id===p.start).spawn,party);
  for(const link of p.links)need(link.to,link.arrival,party);
  for(const fight of p.encounters)need(fight.area,fight.at,party+1);
}

function build(spec){
  fields(spec,'spec','version id title start sources rooms links actions facts actors inventory triggers surveys requirements resolution exclude'.split(' '));
  if(spec.version!==1)problem('version','expected forge version 1');
  const sources=new Map(), lines=new Map(),records=new Map();
  const p={version:1,id:spec.id,title:spec.title,start:spec.start,areas:[],links:[],items:[],npcs:[],events:[],encounters:[],sources:[]};
  for(const [i,s] of list(spec.sources,'sources',1).entries()){
    fields(s,'sources.'+i,['id','text','sha256']);
    if(typeof s.id!=='string'||!(/^[a-z][a-z0-9_]{0,63}$/.test(s.id))||typeof s.text!=='string'||!s.text.trim()||sha(s.text)!==s.sha256||sources.has(s.id))problem('sources.'+i,'invalid or duplicate source pin');
    sources.set(s.id,s.text);
    lines.set(s.id,s.text.split(/\r?\n/));
    p.sources.push({id:s.id,sha256:s.sha256});
  }
  function cite(source,path){
    const match=typeof source==='string'&&/^(\w+):([1-9]\d*)$/.exec(source);
    if(!match||!lines.get(match[1])?.[match[2]-1]?.trim())problem(path+'.source','citation absent or out of range');
  }
  function add(row,path){
    cite(row.source,path);
    if(records.has(row.id))problem(path,'duplicate ID');
    records.set(row.id,row);
    return row;
  }
  for(const [i,r] of list(spec.rooms,'rooms',1).entries())p.areas.push(add({...r},'rooms.'+i));
  const common=['id','name','cost','requires','source','when','effects'];
  function crossing(data,a,b,path){
    const [from,...at]=point(a,path+'.from'),[to,...arrival]=point(b,path+'.to');
    p.links.push(add({cost:1,requires:[],...data,from,at,to,arrival},path));
  }
  for(const [i,l] of list(spec.links,'links').entries()){
    const path='links.'+i;
    fields(l,path,[...common,'from','to','reverse']);
    const {from,to,reverse,...row}=l;
    crossing(row,from,to,path);
    if(reverse!==false){
      fields(reverse,path+'.reverse',common);
      crossing({source:l.source,...reverse},to,from,path+'.reverse');
    }
  }
  const gameplay={version:1,actions:[],sources:{},inventory:spec.inventory===undefined?{}:spec.inventory};
  const rules={facts:spec.facts===undefined?{}:spec.facts,events:{}};
  const kinds={item:'items',talk:'npcs',inspect:'events',fight:'encounters',goal:'objective'};
  for(const [i,a] of list(spec.actions,'actions',1).entries()){
    const path='actions.'+i;
    fields(a,path,[...common,'at','kind','text','foe','choice']);
    const {kind,at,choice,...data}=a;
    if(typeof kind!=='string'||!Object.hasOwn(kinds,kind))problem(path+'.kind','unsupported action');
    const [area,...xy]=point(at,path+'.at');
    const row=add({cost:1,requires:[],...data,area,at:xy},path);
    if(choice!==undefined){
      fields(choice,path+'.choice',['actor','repeat','visible','cost','check','effects','failure']);
      gameplay.actions.push({id:a.id,actor:'active',repeat:'once',...choice});
    }
    if(kind==='goal'){
      if(p.objective)problem(path,'duplicate goal');
      p.objective=row;
    }else p[kinds[kind]].push(row);
  }
  if(!p.objective)problem('actions','missing goal');
  for(const [i,t] of list(spec.triggers,'triggers').entries()){
    add(t,'triggers.'+i);
    const {id,source,...event}=t;
    if(typeof id!=='string'||!/^([a-z][a-z0-9_-]*)$/.test(id))problem('triggers.'+i,'bad trigger ID');
    rules.events[id]=event;
    gameplay.sources[id]=source;
  }
  if(gameplay.actions.length){
    p.version=2;
    p.gameplay=gameplay;
    if(spec.actors!==undefined)rules.actors=spec.actors;
  }else if(spec.inventory!==undefined||spec.actors!==undefined)problem('actions','inventory or actors need a gameplay choice');
  p.rules=rules;
  evidence(spec,sources,records,cite);
  measured(spec,sources,records);
  p.revision=pin(p);
  verify(p);
  checkRooms(p);
  protect(p,sources,spec.exclude);
  return structuredClone(p);
}

function compile(spec){
  try{return {pack:build({surveys:[],triggers:[],exclude:[],...spec}),holds:[]}}
  catch(e){return {pack:null,holds:e.holds||[{path:'spec',reason:'malformed data or unavailable dependency'}]}}
}
module.exports={compile,survey};

if(require.main===module){
  let result;
  try{result=compile(JSON.parse(require('node:fs').readFileSync(process.argv[2]||0,'utf8')))}
  catch{result={pack:null,holds:[{path:'input',reason:'expected JSON file or stdin'}]}}
  console.log(JSON.stringify(result,null,2));
  if(result.holds.length)process.exitCode=2;
}
