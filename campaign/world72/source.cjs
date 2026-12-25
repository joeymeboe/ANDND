'use strict';
// Extract only the signed geospatial inputs the compiler needs. The reader
// never sees source documents, unpublished text, evidence, or source paths.
const {createHash}=require('node:crypto');
const sha=text=>createHash('sha256').update(text).digest('hex');
const check=(ok,reason)=>{if(!ok)throw Error('World input · '+reason)};
function extract(pack,draft){
  check(pack.id===draft.id,'adventure mismatch');
  const source=id=>{
    const row=draft.sources.find(r=>r.id===id);
    check(row&&sha(row.text)===pack.sources.find(r=>r.id===id)?.sha256,'wrong source '+id);
    return row.text;
  };
  const surveys=(draft.surveys||[]).map(({id,bindings})=>({id,bindings,text:source(id)}));
  const furniture=surveys.length&&draft.sources.some(r=>r.id==='furniture')?source('furniture'):undefined;
  if(surveys.length)return {version:1,revision:pack.revision,surveys,...(furniture?{furniture}:{})};
}
function resolve(pack,data){
  if(!data)return {surveys:[],fittings:[]};
  check(data.version===1&&data.revision===pack.revision,'stale layout');
  check(Object.keys(data).every(k=>['version','revision','surveys','furniture'].includes(k)),'unknown field');
  check(Array.isArray(data.surveys)&&data.surveys.length,'missing surveys');
  const parse=(id,t)=>{
    check(typeof t==='string'&&sha(t)===pack.sources.find(s=>s.id===id)?.sha256,'stale survey '+id);
    return JSON.parse(t);
  };
  const surveys=data.surveys.map(({id,text,bindings})=>({id,source:parse(id,text),bindings}));
  const raw=data.furniture===undefined?[]:parse('furniture',data.furniture);
  check(Array.isArray(raw),'fittings must be an array');
  const fittings=raw.map(({map,floor,x,y,label,blocks,corner},i)=>{
    const sheet=surveys.find(s=>s.id===map)?.source.floors.find(f=>f.id===floor);
    check(sheet&&Number.isInteger(x)&&Number.isInteger(y)&&sheet.rows[y]?.[x]&&
      typeof blocks==='boolean'&&typeof label==='string'&&label.trim()&&label.length<=96&&
      (corner===undefined||['NE','NW','SE','SW'].includes(corner)), 'invalid fitting '+i);
    check(!blocks||sheet.rows[y][x]==='#','obstruction on a traversable square at '+map+'/'+floor+'/'+x+','+y);
    return {map,floor,x,y,label,blocks,...(corner?{corner}:{})};
  });
  return {surveys,fittings};
}
module.exports={extract,resolve};
