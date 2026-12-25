'use strict';
// Local source material stays in the authoring process. Never treat prose,
// offers, or a caller-supplied path as a list of visible furnishings.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {plain}=require('../../../runner/brief/index.cjs');
const root=path.resolve(__dirname,'../../../../../private');
const sha=b=>createHash('sha256').update(b).digest('hex');
const pin=x=>sha(JSON.stringify(x));
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{finding:code})};
function load(file,expected){
  const p=path.join(root,file),s=fs.lstatSync(p);
  check(p.startsWith(root+path.sep)&&fs.realpathSync(p)===p&&s.isFile()&&s.nlink===1&&
    s.uid===process.getuid()&&!(s.mode&0o077),'unsafe-inventory');
  const b=fs.readFileSync(p),digest=sha(b);
  check(!expected||digest===expected,'stale-inventory');
  return {data:JSON.parse(b),digest};
}
const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen'.split(' ');
function count(text,noun){
  const match=text.toLowerCase().match(new RegExp('\\b([0-9]+|'+words.join('|')+') (?:small |wooden |long )?'+noun+'\\b'));
  return match?Number(match[1])||words.indexOf(match[1]):null;
}
function archived({id,prior},room){
  check(/^[a-z][a-z0-9-]{0,95}$/.test(id)&&prior.id===id&&/^5\.[234]$/.test(prior.group)&&
    /^chat[1-4]$/.test(prior.author)&&/^[a-f0-9]{64}$/.test(prior.decision),'invalid-inventory-reference');
  const dir='room-builder/v1/'+prior.group+'/'+prior.author+'/'+id+'/';
  const {data:d}=load(dir+'decision.json',prior.decision);
  check(d.id===id&&d.group===prior.group&&d.author===prior.author&&d.state===prior.state&&
    !d.permissions?.length,'foreign-decision');
  const {data:cross,digest:ledger}=load('room-builder/v1/1.1/crosswalk.json');
  const canonical=cross.rooms[id];
  check(canonical?.source===room.reference,'inventory-reference');
  const named=d.files.inventory==='inventory.json';
  const {data:doc,digest}=load(dir+(named?'inventory.json':'survey.json'));
  const list=doc.inventory?.items??doc.inventory??doc.sourceRoles??doc.required??d.inventory;
  check((doc.room??doc.id??d.id)===id&&(doc.sourceRecord??doc.inventory?.source??room.reference)===room.reference&&
    Array.isArray(list)&&pin([...list].sort())===pin([...canonical.items].sort()),'inventory-conflict');
  const dirSource='campaigns/production-source/';
  const rules=load(dirSource+'house/rules43.json',cross.sources['rules43.json']);
  const local=rules.data.rooms[id];
  check(local?.reference===room.reference,'foreign-description');
  const text=local.line;
  const labels=room.actions.filter(a=>a.visual).map(a=>{
    const b=rules.data.actions[a.key];
    check(b.at===id&&b.source===a.ref,'foreign-offer');
    return {key:a.key,label:b.label.toLowerCase(),op:a.op};
  });
  const pages=[];
  function confirmsChairs(n){
    // A setting count alone cannot introduce chairs. Require independent
    // agreement from a cited optical record before multiplying that role.
    for(const name of canonical.cite){
      check(/^u\.pdf\d+$/.test(name)&&cross.sources[name+'.json'],'citation');
      const page=load(dirSource+'optical-v1/'+name+'.json',cross.sources[name+'.json']);
      pages.push(page.digest);
      const line=page.data.layers[0].words.map(w=>w[5]).join(' ').toLowerCase();
      if(new RegExp('\\b('+(words[n]??n)+'|'+n+') (?:high- *backed )?chairs\\b').test(line))return true;
    }
    return false;
  }
  const has=k=>list.includes(k),settings=count(text,'settings');
  const objects=list.map(kind=>{
    const m={kind};
    if(kind==='service-place'&&settings){
      m.count=settings;
      if(has('table-long'))m.on='table-long';
      if(labels.some(a=>a.op==='take'))m.model='study-plate';
    }
    if(kind==='chair'&&settings&&has('table-long')&&confirmsChairs(settings)){
      m.count=settings;m.around='table-long';
    }
    if(kind==='niche')m.count=count(text,'niches')??1;
    if(kind==='chain'&&/hang overhead/i.test(text))m.support='ceiling';
    if(kind==='chandelier'&&has('table-long'))m.near='table-long';
    if(kind==='bench'&&has('table-long'))m.around='table-long';
    if(kind==='shelf'&&has('pantry-set')){
      m.model='study-open-shelf';
      const edge=room.contacts.find(c=>c.measure.kind==='cardinal')?.measure.normal;
      if(edge)m.wall=edge[0]?(edge[0]>0?'east':'west'):(edge[1]>0?'south':'north');
    }
    if(kind==='pantry-set'&&has('shelf'))m.on='shelf';
    if(kind==='crystal'&&has('statue')&&/holds/i.test(text))m.on='statue';
    if(['chest','crate','wardrobe','footlocker'].includes(kind)&&has('bed')&&/near |next to /i.test(text))
      m.near='bed';
    // Bind a single existing visual offer only if its independent label
    // names the requested role. Never derive a prop from an action label.
    const noun=kind==='pantry-set'?'provisions':kind.replaceAll('-',' ');
    const matches=labels.filter(a=>['inspect','check','take'].includes(a.op)&&
      new RegExp('\\b'+noun+'\\b').test(a.label));
    if(matches.length===1&&(m.count??1)===1&&list.filter(k=>k===kind).length===1)m.action=matches[0].key;
    return m;
  });
  return {source:named?'inventory':'survey',objects,sourcePin:pin([prior.decision,digest,ledger,rules.digest,pages]),
    description:room.description.source,adaptation:rules.digest,local:true};
}
function read(input,room,context){
  const brief=context.brief??context.inventory??input.brief??input.inventory??input.contents;
  if(brief!==undefined){
    plain(brief);
    check(!brief.room||brief.room===input.id,'foreign-brief');
    const objects=Array.isArray(brief)?brief:brief.objects??brief.items??brief.inventory;
    check(Array.isArray(objects),'invalid-inventory');
    return {source:'brief',objects,sourcePin:pin(brief)};
  }
  if(input.prior?.decision&&context.archive!==false)return archived(input,room);
  if(input.entry?.packet?.file?.objects){
    const {packet,roles}=input.entry;
    check(packet.file.room===room.id&&!packet.recipe.groups.length,'existing-recipe');
    const objects=packet.file.objects.map(({id,kind,required,support,wall,action,visibility,clearance})=>{
      const model=Object.keys(roles).find(k=>roles[k].includes(id));
      return {id,kind,required,support,wall,action,visibility,clearance,model};
    });
    return {source:'entry',objects,sourcePin:pin(input.entry)};
  }
  check(false,'missing-inventory');
}
module.exports={read,pin,check};
