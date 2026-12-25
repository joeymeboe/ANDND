'use strict';
// Desktop only. These are book references, never permission to cast.
// Old sessions pin a content digest. Keep schema and content versions distinct.
const {createHash}=require('node:crypto');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const slug=value=>value.normalize('NFKD').toLowerCase().replace(/['’]/g,'')
  .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function check(ok,msg){if(!ok)throw new Error('Spell library: '+msg)}
const valid=id=>typeof id==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
function freeze(value){
  if(value&&typeof value==='object'){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
function open(bytes,{aliases={},expected}={}){
  const raw=JSON.parse(bytes);
  check(raw?.revision===1&&Array.isArray(raw.sources)&&Array.isArray(raw.spells),'unsupported revision');
  const hash=digest(bytes);
  const names=new Map(),sources=new Set(),spells=new Map();
  const add=(name,id)=>{
    check(valid(name)&&(!names.has(name)||names.get(name)===id),'ambiguous name '+name);
    names.set(name,id);
  };
  for(const {id} of raw.sources){
    check(valid(id)&&!sources.has(id),'invalid or duplicate source '+id);
    sources.add(id);
  }
  for(const s of raw.spells){
    check(valid(s.id)&&!spells.has(s.id),'invalid or duplicate id '+s.id);
    check(sources.has(s.source)&&typeof s.name==='string'&&Number.isInteger(s.level)&&s.level>=0&&s.level<=7,'source or level '+s.id);
    check(typeof s.school==='string'&&s.school&&Array.isArray(s.tags)&&s.tags.every(t=>typeof t==='string')&&
      Array.isArray(s.classes)&&s.classes.every(valid)&&new Set(s.classes).size===s.classes.length,'invalid metadata '+s.id);
    add(s.id,s.id);
    add(slug(s.name),s.id);
    spells.set(s.id,freeze(s));
  }
  // Only reviewed aliases map reprints to their canonical definition.
  for(const [from,id] of Object.entries(aliases)){
    check(spells.has(id),'unknown alias destination '+id);
    add(slug(from),id);
  }
  const edition=digest(JSON.stringify([hash,[...names].sort()]));
  if(expected!==undefined)check(edition===expected,'different rules edition');
  function lookup(id){
    return typeof id==='string'?spells.get(names.get(slug(id))):undefined;
  }
  function reference(id){
    const row=lookup(id);
    check(row,'unknown spell '+id);
    return {edition,id:row.id};
  }
  function resolve(ref){
    check(ref?.edition===edition&&spells.has(ref.id),'wrong edition or unknown key');
    return spells.get(ref.id);
  }
  return Object.freeze({hash,edition,lookup,reference,resolve,entries:Object.freeze([...spells.values()])});
}
module.exports={open};
