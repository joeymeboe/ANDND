'use strict';
// Only the three local metadata manifests are permitted. No book, citation
// text, reserved setup, game, live play or generated case file is opened.
const fs=require('node:fs'),path=require('node:path');
const {fingerprint,register}=require('../campaign/production-world-review.cjs');
const root=path.resolve(__dirname,'..'),folder=path.join(root,'private/campaigns/production-source');
const pin='272b81647d37158ee3eb60727d2187953914a6977b3fd3b291ec1b1a1fe15e68';
const requireValue=ok=>{if(!ok)throw Error();};
function read(name){
  const fd=fs.openSync(path.join(folder,name+'.json'),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try{
    const s=fs.fstatSync(fd);
    requireValue(s.isFile()&&s.uid===process.getuid()&&!(s.mode&0o077)&&s.nlink===1&&s.size<=4194304);
    return fs.readFileSync(fd);
  }finally{fs.closeSync(fd);}
}
function test(){
  const st=fs.lstatSync(folder);
  requireValue(st.isDirectory()&&st.uid===process.getuid()&&!(st.mode&0o077)&&fs.realpathSync(folder)===folder);
  const files=Object.fromEntries(['regions','layout','coverage'].map(k=>[k,read(k)]));
  const data=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,JSON.parse(v)]));
  const encode=data=>Object.fromEntries(Object.entries(data).map(([k,v])=>[k,Buffer.from(JSON.stringify(v))]));
  let denied=0;
  const refuse=fn=>{
    try{fn();}catch{denied++;return;}
    throw Error();
  };
  const world=register(files,pin);
  const c=world.counts;
  const notes=JSON.parse(fs.readFileSync(path.join(root,'evidence/production/19/summary.json')));
  const a=notes.decisions.audit;
  requireValue(c.regions===a.regions&&c.units===a.units&&c.withheldUnits===a.blockedUnits);
  requireValue(c.references===a.references&&c.crossGroup===a.crossRegion&&c.selfReferences+c.withinGroup===a.internal);
  requireValue(c.reserved+c.external+c.unresolved===a.unresolved);
  requireValue(c.runtimeLinks===0&&c.approved===0&&c.reviewRows===c.heldRows);
  requireValue(c.reviewUnits===notes.secondPass.inspectedUnits&&c.markers===notes.secondPass.indexedMarkers);
  for(const kind of ['condition','delayed','outcome','revelation','table','dependency'])
    requireValue(c[kind]===notes.inventory[kind]);
  for(const [kind,n] of Object.entries(notes.inventory.links))requireValue(c[kind]===n);
  const ids=new Set(),cross=new Set(),incoming=new Set();
  let required=0;
  for(const g of world.groups){
    for(const o of g.rows){
      requireValue(!ids.has(o.id)&&o.authority==='withheld'&&o.blockers.length&&o.checks.length);
      ids.add(o.id);
      if(!['unit','reference'].includes(o.kind))required+=o.checks.length;
    }
    for(const key of g.outgoing){
      requireValue(!cross.has(key)&&g.rows.some(o=>o.id===key&&o.kind==='reference'));
      cross.add(key);
    }
    for(const key of g.incoming){
      requireValue(!incoming.has(key)&&!g.rows.some(o=>o.id===key));
      incoming.add(key);
    }
  }
  requireValue(ids.size===c.reviewRows&&required===c.markerChecks&&required===2*c.markers+c.delayed+c.table);
  // Independently assign disputed starts by expanding half-open spans. A
  // zero-length insertion only meets a marker at that exact boundary.
  let conflicts=0,conditions=0;
  for(const u of data.layout.units){
    const disputed=new Set();
    for(const {source:[a,b]} of u.disagreements){
      requireValue(b-a<1000000);
      for(let i=a;i<Math.max(b,a+1);i++)disputed.add(i);
    }
    for(const m of u.review)for(const at of m.offsets)if(disputed.has(at)){
      conflicts++;if(m.kind==='condition')conditions++;
    }
  }
  requireValue(c.disputedMarkerStarts===conflicts&&c.disputedConditions===conditions);
  requireValue(cross.size===c.crossGroup&&incoming.size===cross.size&&[...cross].every(k=>incoming.has(k)));
  const pairs=new Map();
  for(const row of data.layout.links)if(row.review==='candidate'){
    const destinations=pairs.get(row.unit)||new Set();
    destinations.add(row.destination);pairs.set(row.unit,destinations);
  }
  requireValue([...pairs.values()].reduce((n,s)=>n+s.size,0)===c.unitPairs);
  const again=world.reconcile([...world.groups].reverse().concat(world.groups));
  requireValue(again.groups===c.regions&&again.repeated===c.regions&&again.crossChecks===c.crossGroup);
  refuse(()=>world.reconcile(world.groups.slice(1)));
  const edit=structuredClone(world.groups);
  edit.find(x=>x.incoming.length).incoming.pop();
  refuse(()=>world.reconcile(edit));
  refuse(()=>{world.groups.find(g=>g.rows.length).rows[0].authority='active';});
  refuse(()=>register(files,'0'.repeat(64)));
  refuse(()=>register({...files,coverage:Buffer.concat([files.coverage,Buffer.from(' ')])},pin));
  const changed=(f,valid=false)=>{
    const x=structuredClone(data);f(x);
    const next=encode(x);
    refuse(()=>register(next,pin));
    // Exercise structural checks independently of the immutable input pin.
    if(valid)return register(next,fingerprint(next));
    refuse(()=>register(next,fingerprint(next)));
  };
  const marker=x=>x.layout.units.find(u=>u.review.length).review[0];
  const endpoint=x=>x.regions.regions.find(g=>g.references.some(r=>r.status==='candidate'));
  changed(x=>x.layout.revision='0'.repeat(64));
  changed(x=>x.layout.authority='approved');
  changed(x=>x.regions.regions[0].authority='active');
  changed(x=>x.layout.units[0].status='active');
  changed(x=>x.layout.units.pop());
  changed(x=>x.layout.groups[0].blocked++);
  changed(x=>x.layout.links[0].owner='foreign');
  changed(x=>x.layout.links[0].targetGroup='foreign');
  changed(x=>x.layout.links[0].offset++);
  changed(x=>x.layout.links.pop());
  changed(x=>endpoint(x).references[0].status='approved');
  changed(x=>marker(x).required.pop());
  changed(x=>marker(x).offsets[0]=-1);
  changed(x=>marker(x).effects=[]);
  changed(x=>x.coverage.outcome++);
  changed(x=>x.coverage.links.candidate--);
  const duplicates=changed(x=>{
    const m=marker(x);m.offsets.push(m.offsets[0]);x.coverage[m.kind]++;
    const g=endpoint(x),v=g.references.find(r=>r.status==='candidate');
    const twin=x.layout.links.find(l=>l.unit===v.unit&&l.offset===v.offset&&l.basis===v.basis);
    x.layout.links.push(twin);g.references.push(v);x.coverage.links.candidate++;
  },true);
  requireValue(duplicates.counts.heldRows===c.heldRows&&duplicates.counts.duplicateReferences===1&&duplicates.counts.duplicateMarkers===1);
  const clash=changed(x=>{
    const g=endpoint(x),v=g.references.find(r=>r.status==='candidate');
    const twin=x.layout.links.find(l=>l.unit===v.unit&&l.offset===v.offset&&l.basis===v.basis);
    g.references.push({...v,key:'synthetic-collision',destination:null,status:'unresolved'});
    x.layout.links.push({...twin,targetGroup:null,destination:null,review:'unresolved'});
    x.coverage.links.unresolved++;
  },true);
  requireValue(clash.counts.referenceConflicts===1&&clash.counts.heldRows===c.heldRows+1);
  requireValue(clash.groups.flatMap(g=>g.rows).filter(r=>r.blockers.includes('ambiguous-locator')).length===2);
  const overlap=changed(x=>{
    const [first,second]=x.layout.units.find(u=>u.review.length>1).review;
    second.offsets.push(first.offsets[0]);x.coverage[second.kind]++;
  },true);
  requireValue(overlap.counts.markerOffsetConflicts===1&&overlap.counts.heldRows===c.heldRows+1);
  requireValue(overlap.groups.flatMap(g=>g.rows).filter(r=>r.blockers.includes('ambiguous-marker')).length===2);
  refuse(()=>world.reconcile(clash.groups));
  const blocked=world.groups.reduce((n,g)=>n+g.blocked,0);
  requireValue(blocked===c.withheldUnits&&c.units===c.reviewUnits+blocked);
  const summary={...c,duplicateGroupControls:again.repeated,semanticAndPinRefusals:denied};
  requireValue(Object.values(summary).every(n=>Number.isSafeInteger(n)&&n>=0));
  return summary;
}
try{console.log(JSON.stringify(test(),null,2));}
catch{console.error('FAIL review manifest, authority or group accounting.');process.exitCode=1;}
