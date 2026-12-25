'use strict';
// Count source observations separately from definitions and from working
// previews. Never import a held module by changing the recorded digest.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {check}=require('../validate.cjs');
const root=path.resolve(__dirname,'../../..');
const read=file=>fs.readFileSync(path.join(root,file));
const hash=file=>crypto.createHash('sha256').update(read(file)).digest('hex');
const sum=(list,key)=>list.reduce((a,r)=>{const k=key(r);a[k]=(a[k]||0)+1;return a},{});
const base='evidence/production/mystic/v1/catalog.ndjson';
const sourceFile='campaign/dm-spell-sources.json',rights='campaign/dm-spell-grants.json',printings='campaign/dm-spell-printings.json';
const pins='evidence/production/classes44/inputs.sha256';
function classChanges(){
 const expected=new Map(read(pins).toString().trim().split('\n').map(l=>l.split(/\s+/).reverse()));
 const used=['creator-classes','creator-rules','creator-gear','creator-growth43','advancement44','house-choices43',
   'tarocchi-deck44','creator-martial43','expanded-classes44','mastermind44','pugilist44'].map(k=>'game/'+k+'.js');
 used.push('campaign/game-runtime.cjs');
 expected.set('game/creator-caster43.js','1a7d2df22362346d69dc9dca09545fccd40543d5493395bed5de66641099c674');
 expected.set('game/creator-spells43.js','1123c3fd712e6ea09976869e46dfda46003534467e860159c0dbcb17e85bc37a');
 used.push('game/creator-caster43.js','game/creator-spells43.js');
 return used.map(file=>({file,expected:expected.get(file),current:hash(file)})).filter(r=>r.expected!==r.current);
}
function audit(){
 const docs=JSON.parse(read(sourceFile)),groups=JSON.parse(read(rights)).groups;
 const published=new Map(JSON.parse(read(printings)).rows.map(t=>[t.id+'/'+t.book,t]));
 const inputs=Object.fromEntries([base,sourceFile,rights,printings,pins,'campaign/character-build/expansions/index.cjs',
   'campaign/dm-spell-special.cjs','campaign/dm-spell-traits.cjs','campaign/dm-spell-paths.cjs',
   'campaign/dm-spell-lists.cjs','campaign/character-build/engine.cjs','campaign/engine-batch/overnight-coverage.cjs'].map(f=>[f,hash(f)]));
 check(inputs[base]==='9fff2307850cd1170b7a9a2b1f92b47f28a10cab5ba8f3b1ff98f1ed08626584','unreviewed catalog baseline');
 const baseline=read(base).toString().trim().split('\n').map(s=>JSON.parse(s));
 const inventory=new Map();
 for(const r of baseline)for(const {group} of r.refs){
   if(!inventory.has(group))inventory.set(group,new Map());
   inventory.get(group).set(r.id+'/'+r.revision,r.route);
 }
 const {rows}=require('./index.cjs').open();
 const joins=new Map(rows.map(r=>[r.id,r]));
 const coverage=require('../../engine-batch/overnight-coverage.cjs').report();
 const actual=new Map(coverage.rows.map(r=>[r.id,r.state]));
 const books=docs.sources.map(({id,title,edition,disposition,above})=>({
   id,title,edition,disposition,aboveHorizon:above??null,
   sourceScope:edition==='later'?'excluded':disposition==='review'?'review':'partial-index',
   spells:[],alternates:[],providers:[]
 }));
 const byId=new Map(books.map(b=>[b.id,b]));
 const add=(book,k,row)=>{
   const b=byId.get(book);check(b&&b.edition==='2014','unknown or later origin '+book);
   b[k].push(row);
 };
 const seen=new Set();
 for(const s of docs.spells){
   check(!seen.has(s.id)&&actual.has(s.id),'unresolved spell '+s.id);
   seen.add(s.id);
   add(s.source,'spells',{id:s.id,level:s.level,page:s.page,reader:actual.get(s.id)});
   for(const book of s.reprints){
     const t=published.get(s.id+'/'+book);
     add(book,'alternates',{id:s.id,canonicalBook:s.source,kind:t?.kind??'index-link',page:t?.page??null});
   }
 }
 check(actual.size===seen.size,'different spell inventory');
 const providers=new Set(),candidates=new Map();
 for(const g of groups){
   check(!providers.has(g.id),'duplicate source group');providers.add(g.id);
   const link=inventory.get(g.id),preview=joins.get(g.id);
   const status=preview?'spell-preview':g.review?'review':g.kind==='feat'&&link&&
     [...link.values()].some(v=>v!=='held')?'feat-preview':
     link&&[...link.values()].every(v=>v==='held')?'held-character':link?'pointer-only':'outside-character';
   const record={id:g.id,kind:g.kind,page:g.page??null,routes:g.routes.length,status,
     ...(g.class?{cls:g.class}:{}),...(g.review?{review:g.review}:{}),
     ...(link?{catalog:Object.fromEntries(link)}:{})};
   if(preview)record.feature={...preview.data,revision:preview.revision,
     pointers:preview.refs.length,scope:'spell-only'};
   if(['ancestry','subclass','feat'].includes(g.kind)&&g.owner){
     // Same name is a reason to compare revisions, never a merge decision.
     const identity=[g.kind,g.class??'',g.owner.toLowerCase()].join('/');
     if(!candidates.has(identity))candidates.set(identity,[]);
     candidates.get(identity).push({source:g.source,id:g.id,page:g.page??null,
       access:g.routes.map(t=>[t.min??null,t.access,t.spells.length])});
   }
   add(g.source,'providers',record);
 }
 const changes=classChanges();
 const summary=books.map(b=>({
   id:b.id,title:b.title,edition:b.edition,disposition:b.disposition,aboveHorizon:b.aboveHorizon,
   definitions:b.spells.length,reader:sum(b.spells,s=>s.reader),alternates:sum(b.alternates,r=>r.kind),
   providers:b.providers.length,kinds:sum(b.providers,g=>g.kind),status:sum(b.providers,g=>g.status)
 }));
 const compare=[...candidates.values()].filter(rows=>new Set(rows.map(r=>r.source)).size>1);
 const report={inputs,compare,classPinChanges:changes,baselineRows:baseline.length,
   sources:books.length,dispositions:sum(books,b=>b.disposition),reader:coverage.totals,
   origins:groups.length,alternates:sum(books.flatMap(b=>b.alternates),t=>t.kind),
   newAdapters:sum(rows,r=>r.data.form),books:summary};
 return {report,books};
}
module.exports={audit};
if(require.main===module)console.log(JSON.stringify(audit().report,null,2));
