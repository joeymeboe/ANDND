// Read-only reconciliation. No archived test or production packet is executed.
'use strict';
const fs=require('node:fs'),A=require('node:assert/strict'),{hash}=require('./policy.cjs');
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const base='private/architecture-audit/',dest=base+'5.4/ui/';
const json=p=>JSON.parse(fs.readFileSync(p+'.json')),criteria=json(dest+'criteria'),runtime=require('../../../campaign/game-runtime.cjs');
const primary=json(base+'5.2/inventory/check-map'),extra=json(base+'5.4/inventory/check-map');
const graph={...primary.staticEdges,...extra.staticEdges},links={...primary.checks,...extra.checks};
const facts={},sources={...primary.sources,...extra.sources};
function inspect(path){
 if(Object.hasOwn(facts,path))return facts[path];
 const row=facts[path]={missing:[],dynamic:[],external:[],drift:false};
 if(!/^(tests|campaign|game|tools)\//.test(path)||!fs.existsSync(path)||fs.lstatSync(path).isSymbolicLink()){row.dynamic.push('absent or outside public inputs');return row}
 const b=fs.readFileSync(path);row.pin=hash(b);row.drift=row.pin!==sources[path];
 if(/\.json$/.test(path))return row;
 if(!/\.[cm]?js$/.test(path)){row.dynamic.push('other language');return row}
 let tree;
 try{tree=acorn.parse(b.toString(),{ecmaVersion:'latest',sourceType:path.endsWith('.mjs')?'module':'script',locations:true,allowReturnOutsideFunction:true})}
 catch{row.dynamic.push('parse');return row}
 const names=new Map(),removed=new Set();
 function walk(n,fn,parent){
   if(!n||typeof n!=='object')return;
   if(n.type)fn(n,parent);
   for(const [k,v] of Object.entries(n))if(k!=='loc'&&v&&typeof v==='object')walk(v,fn,n);
 }
 const call=n=>n?.type==='CallExpression'&&n.callee?.name==='require';
 const assign=(local,exported)=>{if(names.has(local))removed.add(local);names.set(local,exported)};
 walk(tree,n=>{
   if(n.type==='VariableDeclarator'&&call(n.init)&&/(^|\/)game-runtime\.cjs$/.test(n.init.arguments[0]?.value)){
     if(n.id.type==='ObjectPattern')for(const p of n.id.properties)if(p.value?.name)assign(p.value.name,p.key.name);
     if(n.id.type==='Identifier')assign(n.id.name,'*');
   }else if(n.type==='VariableDeclarator'&&n.id.name&&names.has(n.id.name))removed.add(n.id.name);
   if(n.params)for(const p of n.params)if(p.name)removed.add(p.name);
 });
 for(const p of removed)names.delete(p);
 const method=n=>n.computed?n.property.value:n.property.name;
 walk(tree,(n,parent)=>{
   if(n.type==='MemberExpression'&&n.object.type==='Identifier'&&names.has(n.object.name)){
     const root=names.get(n.object.name),key=method(n);
     const target=root==='*'?key:root,member=root==='*'&&parent?.type==='MemberExpression'&&parent.object===n?method(parent):root!=='*'?key:null;
     const invoke=parent?.type==='CallExpression'&&parent.callee===n;
     if(target&&(!Object.hasOwn(runtime,target)||(member&&['AreaPlay','Square','Area','Tactics','DMLink','DMRules'].includes(target)&&!Object.hasOwn(runtime[target],member))))row.missing.push({target,member,invoke,line:n.loc.start.line});
   }
   if(call(n)){
     const ref=n.arguments[0]?.value;
     if(typeof ref!=='string')row.dynamic.push('computed require');
     else if(!ref.startsWith('.')&&!/^(node:)?(assert(\/strict)?|util|test|crypto|path|events|buffer)$/.test(ref))row.external.push(ref);
   }
   if(n.type==='ImportExpression'||n.type==='CallExpression'&&['eval','Function','readFileSync','exec','execFile','spawn','readFile','runInThisContext'].includes(n.callee.name||n.callee.property?.name))row.dynamic.push('runtime input');
 });
 row.dynamic=[...new Set(row.dynamic)];row.external=[...new Set(row.external)];return row;
}
const outside={};
for(const line of fs.readFileSync(base+'2.3/aliases.jsonl','utf8').split('\n')){
 if(!line)continue;
 const {path,parent}=JSON.parse(line);if(parent||!/^tests\/[^.].*\.[cm]?js$/.test(path)||path.includes('..')||criteria[path])continue;
 const info=inspect(path);if(info.missing.length)outside[path]=info;
}
fs.writeFileSync(dest+'outside-runtime.json',JSON.stringify(outside,null,1));
console.log('Outside',Object.keys(outside).length);
const reports={},groups={},sets={},direct=new Set(),roots=new Set();
for(const [p,c] of Object.entries(criteria)){
 const q=new Set([p]),missing=[],hazard=[],drift=[];
 for(const k of q){
  for(const child of graph[k]??[])q.add(child);
  const r=inspect(k);if(r.missing.length){missing.push(k);roots.add(k)}
  if(r.dynamic.length||r.external.length)hazard.push(k);
  if(r.drift)drift.push(k);
 }
 if(missing.includes(p))direct.add(p);
 const id=hash(JSON.stringify([...c.criteria].sort()));
 const category=missing.includes(p)?'direct missing runtime member':missing.length?'transitive missing member':c.proof!=='pending'?'executed replacement scope':(hazard.length||Object.keys(links[p].risks).length)?'external or dynamic review':(drift.length||links[p].delta.length)?'static delta':'static only';
 (groups[category]??=[]).push(p);(sets[id]??=[]).push(p);
 reports[p]={id,category,missing,hazard,drift};
}
const summary={families:Object.keys(sets).length,groups:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length])),direct:direct.size,missingRoots:roots.size};
A.equal(Object.keys(reports).length,565);
fs.writeFileSync(dest+'impact-audit.json',JSON.stringify({summary,sets,groups,reports,facts}));console.log(summary);
