'use strict';
// Use the edition accepted by the spell builder. A resolved pointer can
// describe available choices. Only the existing earned readers may award one.
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {open}=require('../spell-library.cjs');
const {edition}=require('../spell-build/bind.cjs');
const {digest}=require('../dm-spell-lists.cjs');
const bytes=fs.readFileSync(require.resolve('../dm-spell-grants.json'));
const library=open(fs.readFileSync(require.resolve('../dm-spell-sources.json')),
  {aliases:require('../dm-spell-aliases.json'),expected:edition});
const doc=JSON.parse(bytes);
if(createHash('sha256').update(bytes).digest('hex')!==digest||doc.baseSha256!==library.hash||doc.edition!=='2014')
  throw Error('Character builder received a different spell edition');
const groups=new Map();
for(const g of doc.groups){
  // Items, backgrounds and rewards have their own readers.
  const kind=g.class?'class':g.kind==='ancestry'?'race':
    g.kind==='feat'||g.id==='ritual-caster-copy'?'feat':null;
  if(!kind)continue;
  if(groups.has(g.id))throw Error('Duplicate spell provider '+g.id);
  const routes=g.routes.map(r=>{
    for(const id of r.spells)library.resolve({id,edition});
    return {access:r.access,count:r.spells.length};
  });
  groups.set(g.id,{kind,routes,review:!!g.review});
}
function resolve(kind,{group,index}){
  const source=groups.get(group);
  if(!source||source.kind!==kind||!Number.isSafeInteger(index)||index<0||index>=source.routes.length)
    throw Error('Unknown spell route '+group+'['+index+'] for '+kind);
  return {...source.routes[index],review:source.review};
}
// Coverage is across versions. Both a prior and a replacement definition
// may refer to one grant, without constituting two different opportunities.
function coverage(rows){
  const seen=new Map(),totals={};
  for(const row of rows){
    for(const ref of row.refs){
      resolve(row.kind,ref);
      if(!seen.has(ref.group))seen.set(ref.group,new Set());
      seen.get(ref.group).add(ref.index);
    }
  }
  for(const [id,{kind,routes,review}] of groups){
    if(seen.get(id)?.size!==routes.length)throw Error('Unaccounted spell routes for '+id);
    const t=totals[kind]??={groups:0,routes:0,groupsUnderReview:0};
    t.groups++;
    t.routes+=routes.length;
    t.groupsUnderReview+=Number(review);
  }
  return {edition,book:library.hash,grantIndex:digest,totals};
}
module.exports=Object.freeze({library,resolve,coverage});
