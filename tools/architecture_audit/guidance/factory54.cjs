'use strict';
// Read only public source survivors marked verified in the removal journals.
const fs=require('fs'),path=require('path'),A=require('assert/strict'),{hash}=require('./policy.cjs');
const parse=require('internal/deps/acorn/acorn/dist/acorn').parse,walk=require('internal/deps/acorn/acorn-walk/dist/walk');
const p='private/architecture-audit/',q=p+'4.1/',dir=p+'5.4/ui/',list=fs.readdirSync(q);
const read=name=>fs.readFileSync(q+name,'utf8').trim().split('\n').map(JSON.parse);
const ok=new Set(list.filter(x=>/^application-.*jsonl$/.test(x)).flatMap(read).filter(r=>r.state==='verified').map(r=>r.id));
const files=new Set(list.filter(x=>/^operations.*jsonl$/.test(x)).flatMap(read).filter(r=>ok.has(r.id)&&(!r.root||r.root==='checkout')&&/^(campaign|game|tools)\/.*\.[cm]?js$/.test(r.path)&&fs.existsSync(r.path)).map(r=>r.path));
const sources={},findings={},failures=[],callers={};
for(const file of [...files].sort()){
 A.equal(fs.realpathSync(file),path.resolve(file));const src=fs.readFileSync(file,'utf8');sources[file]=hash(src);
 let ast;try{ast=parse(src,{ecmaVersion:'latest',locations:true,allowHashBang:true,sourceType:file.endsWith('.mjs')?'module':'script'})}catch(e){failures.push([file,e.loc.line]);continue}
 const declared=new Set([...Object.getOwnPropertyNames(globalThis),'require','module','exports','__filename','__dirname','arguments','window','document','localStorage','navigator','requestAnimationFrame','cancelAnimationFrame','innerWidth','innerHeight','devicePixelRatio','location','Image','Worker','self','indexedDB','sessionStorage','performance','addEventListener','removeEventListener']);
 const bind=n=>{if(!n)return;if(n.type==='Identifier')declared.add(n.name);if(n.left)bind(n.left);if(n.argument)bind(n.argument);for(const x of n.properties||[])bind(x.value||x);for(const x of n.elements||[])bind(x)};
 walk.full(ast,n=>{if(n.id)bind(n.id);if(n.param)bind(n.param);if(n.local)bind(n.local);for(const p of n.params||[])bind(p)});
 walk.fullAncestor(ast,(n,state,anc)=>{
  if(n.type==='Literal'&&typeof n.value==='string'&&/pack-adventure66|gameplay67-engine|expedition65\/combat/.test(n.value))(callers[file]??=[]).push(n.loc.start.line);
  if(n.type!=='Identifier'||declared.has(n.name))return;
  const parent=anc.at(-2),f=anc.slice().reverse().find(x=>x.type.includes('Function'));
  const k=parent.type==='CallExpression'&&parent.callee===n?'call':parent.type==='Property'?'property':'read';
  const found=(findings[file]??={});if(!found[n.name])found[n.name]=[n.loc.start.line,k,f?.id?.name||'top'];
 });
}
const report={sources,findings,failures,callers};fs.writeFileSync(dir+'factory-inspection.json',JSON.stringify(report,null,1));
console.log(files.size,failures,callers);
for(const [file,rows] of Object.entries(findings)){
 let names=Object.entries(rows).filter(([k,v])=>/^[a-z]/.test(k)&&v[1]!=='read').map(([k,v])=>k+'@'+v[0]);if(names.length)console.log(file,names.join(' '));
}
