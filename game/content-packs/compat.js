// Shared, inert format 1. The transport supplies an approved ticket from
// outside the content itself. No command, path, URL or executable field.
function ContentPackCompat(A){
  'use strict';
  const limits={manifests:16,files:64,manifest:32768,object:65536,index:65536,total:1048576,depth:10};
  const capabilities={spell:['spell-v1','ranged-attack-v1'],map:['palette-v1','reciprocal-map-v1'],
    class:['class-v1','progression-v1'],background:['background-v1','background-v1']};
  const skills=['Acrobatics','Animal Handling','Arcana','Athletics','Deception','History','Insight',
    'Intimidation','Investigation','Medicine','Nature','Perception','Performance','Persuasion',
    'Religion','Sleight of Hand','Stealth','Survival'];
  function check(ok,code='schema'){
    if(!ok){const e=Error(code);e.code=code;throw e}
  }
  const record=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
  const fields=(o,names)=>check(record(o)&&Object.keys(o).length===names.split(' ').length&&
    names.split(' ').every(k=>Object.hasOwn(o,k)));
  const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
  const slug=s=>A.id(s)&&/^[a-z][a-z0-9-]{0,47}$/.test(s);
  const key=s=>typeof s==='string'&&s.split(':').length===2&&s.split(':').every(slug);
  const name=s=>typeof s==='string'&&s.trim()===s&&/^[A-Za-z][A-Za-z0-9 -]{0,47}$/.test(s);
  const unique=(a,valid,min,max)=>Array.isArray(a)&&A.integer(a.length,min,max)&&
    a.every(x=>valid(x))&&new Set(a).size===a.length;
  const sorted=(a,valid,min,max)=>unique(a,valid,min,max)&&a.every((x,i)=>!i||a[i-1]<x);
  const kind=k=>typeof k==='string'&&Object.hasOwn(capabilities,k);
  function read(raw,limit,digest,bytes){
    check(typeof raw==='string','missing');
    check(raw.length<=limit&&A.size(raw)<=limit,'size');
    if(bytes!==undefined)check(A.size(raw)===bytes,'length');
    check(sha(digest)&&A.hash(raw)===digest,'digest');
    let o;
    try{o=A.parse(raw,limit,limits.depth)}catch{check(false,'json')}
    check(A.canonical(o)===raw,'canonical');
    return o;
  }
  function entry(e){
    check(record(e)&&key(e.id)&&kind(e.kind)&&name(e.name)&&A.integer(e.page,1,9999));
    check(Array.isArray(e.levels)&&e.levels.length===2&&A.integer(e.levels[0],1,2)&&
      A.integer(e.levels[1],e.levels[0],2),'level');
  }
  function verifyManifest(raw,digest,policy){
    check(policy&&sha(digest)&&Object.hasOwn(policy.approved||{},digest)&&
      Array.isArray(policy.revoked)&&!policy.revoked.includes(digest),'unapproved');
    const m=read(raw,limits.manifest,digest);
    check(m?.format===1,'version');
    fields(m,'format publisher namespace id source revision campaigns client host dependencies limits files');
    check(slug(m.publisher)&&m.publisher===policy.approved[digest],'unapproved');
    check(slug(m.namespace)&&slug(m.id)&&name(m.source)&&A.integer(m.revision));
    check(sorted(m.campaigns,slug,1,16)&&m.campaigns.includes(policy.campaign),'campaign');
    check(sorted(m.dependencies,sha,0,limits.manifests-1),'dependencies');
    fields(m.limits,'objects bytes');
    check(Array.isArray(m.files)&&A.integer(m.files.length,1,limits.files)&&
      m.files.length===m.limits.objects&&A.integer(m.limits.bytes,1,limits.total),'size');
    let total=0;
    for(const [i,f] of m.files.entries()){
      fields(f,'id kind bytes sha256');
      check(key(f.id)&&f.id.startsWith(m.namespace+':')&&kind(f.kind)&&sha(f.sha256)&&
        A.integer(f.bytes,1,limits.object));
      check(!i||m.files[i-1].id<f.id,'collision');
      total+=f.bytes;
    }
    check(total===m.limits.bytes,'length');
    for(const [j,side] of ['client','host'].entries()){
      const base=j?'resolver-v1':'catalog-v1';
      const required=[...new Set([base,...m.files.map(f=>capabilities[f.kind][j])])].sort();
      check(Array.isArray(policy[side])&&A.canonical(m[side])===A.canonical(required)&&
        required.every(x=>policy[side].includes(x)),'capability');
    }
    return A.freeze(m);
  }
  function classData(data,levels){
    fields(data,'hitDie saves skills choose feature levels');
    check([6,8,10,12].includes(data.hitDie)&&data.choose===2&&
      unique(data.saves,x=>['str','dex','con','int','wis','cha'].includes(x),2,2)&&
      unique(data.skills,x=>skills.includes(x),2,8));
    const f=data.feature;
    fields(f,'name die rest');
    check(name(f.name)&&[4,6,8,10,12].includes(f.die)&&f.rest==='short');
    check(levels[0]===1&&Array.isArray(data.levels)&&data.levels.length===levels[1]);
    for(const [i,row] of data.levels.entries()){
      fields(row,'level hp uses');
      check(row.level===i+1&&row.hp===data.hitDie+i*(data.hitDie/2+1)&&
        A.integer(row.uses,1,6)&&(!i||row.uses>=data.levels[i-1].uses));
    }
  }
  function definition(d){
    fields(d,'id kind name page levels data');entry(d);
    const a=d.data;
    switch(d.kind){
      case 'map':
        fields(a,'palette');
        check(unique(a.palette,x=>typeof x==='string'&&/^#[0-9a-f]{6}$/.test(x),2,16));break;
      case 'spell':
        fields(a,'level range');
        check(a.level===1&&A.integer(a.range,5,120)&&a.range%5===0);break;
      case 'class':classData(a,d.levels);break;
      case 'background':
        fields(a,'skills');check(unique(a.skills,x=>skills.includes(x),2,2));break;
    }
    return d;
  }
  const authorized=new WeakMap();
  function verifyIndex(raw,ticket){
    check(record(ticket)&&!ticket.revoked&&sha(ticket.indexDigest)&&sha(ticket.set)&&slug(ticket.campaign),'unapproved');
    const index=read(raw,limits.index,ticket.indexDigest);
    check(index?.format===1,'version');fields(index,'format campaign set entries');
    check(index.campaign===ticket.campaign&&index.set===ticket.set,'binding');
    check(Array.isArray(index.entries)&&A.integer(index.entries.length,1,limits.files),'size');
    const hashes=new Set();
    let bytes=0;
    for(const [i,e] of index.entries.entries()){
      fields(e,'id kind name source page levels revision bytes sha256');entry(e);
      check(name(e.source)&&A.integer(e.revision)&&A.integer(e.bytes,1,limits.object)&&sha(e.sha256));
      check(!hashes.has(e.sha256)&&(!i||index.entries[i-1].id<e.id),'collision');
      if(ticket.client!==undefined)check(Array.isArray(ticket.client)&&ticket.client.includes('catalog-v1')&&
        ticket.client.includes(capabilities[e.kind][0]),'capability');
      bytes+=e.bytes;hashes.add(e.sha256);
    }
    check(bytes<=limits.total,'size');
    A.freeze(index);
    for(const e of index.entries)authorized.set(e,{ticket,campaign:index.campaign,set:index.set,digest:ticket.indexDigest});
    return index;
  }
  function verifyObject(raw,e){
    const approved=authorized.get(e),ticket=approved?.ticket;
    check(ticket&&!ticket.revoked&&ticket.campaign===approved.campaign&&
      ticket.set===approved.set&&ticket.indexDigest===approved.digest,'unapproved');
    const d=definition(read(raw,limits.object,e.sha256,e.bytes));
    check(['id','kind','name','page','levels'].every(k=>A.canonical(d[k])===A.canonical(e[k])),'binding');
    return A.freeze(d);
  }
  function verify(raw,objects,ticket){
    const index=verifyIndex(raw,ticket),definitions={};
    check(record(objects)&&Object.keys(objects).length===index.entries.length,'objects');
    for(const e of index.entries){
      const own=Object.getOwnPropertyDescriptor(objects,e.sha256);
      check(own&&Object.hasOwn(own,'value'),'missing');
      definitions[e.id]=verifyObject(own.value,e);
    }
    return A.freeze({digest:index.set,index,definitions});
  }
  return A.freeze({limits,capabilities,verifyManifest,verifyIndex,verifyObject,verify,
    check,fields,sha,slug,read,definition});
}
if(typeof module!=='undefined')module.exports=ContentPackCompat;
