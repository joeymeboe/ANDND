'use strict';
// Public metadata and disposable character opportunities only. No journals.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {audit}=require('../campaign/character-build/expansions/audit.cjs');
const {open}=require('../campaign/character-build/expansions/index.cjs');
const {keyOf}=require('../campaign/character-build/validate.cjs');
const {rows,evaluate}=open();
const {report,books}=audit();
const get=id=>books.find(b=>b.id===id);
assert.equal(report.sources,179);assert.equal(report.dispositions.excluded,43);
assert.equal(report.baselineRows,253);assert.equal(report.origins,649);
assert.equal(report.reader.registered,479);
assert.deepEqual(report.alternates,{spell:97,trait:3,'index-link':48,exclude:1});
assert(get('xge').spells.some(s=>s.id==='control-flames'));
assert(get('eepc').alternates.some(s=>s.id==='control-flames'&&s.kind==='spell'&&s.canonicalBook==='xge'));
assert(get('tce').alternates.some(s=>s.id==='gust'&&s.kind==='exclude'));
assert.equal(get('ftd').providers.find(g=>g.id==='subclass-ftd-ranger-drakewarden').status,'held-character');
assert.equal(get('ftd').providers.find(g=>g.id==='feat-ftd-gift-of-the-metallic-dragon').status,'feat-preview');
assert.equal(get('mpmm').providers.filter(g=>g.kind==='ancestry'&&g.status==='held-character').length,15);
assert.equal(get('mpmm').providers.find(g=>g.id==='race-mpmm-fairy').page,14);
assert.equal(rows.length,16);
let denials=0,positive=0;
const featureCases=[];
function fixture(r,actor,level=r.data.minLevel){
 const {book,cls,form}=r.data;
 const slot=({'style-choice':'fighting-style','augment-list':'class-list',
   'earned-invocation':'invocation','replace-feature':'primeval-awareness'})[form];
 const acquisition='preview-'+actor;
 const c={actor,seat:actor,cls,level,pin:r.revision,approved:[r.source.digest],acquisition,spent:[],
   enabled:[r.id],books:[book],mods:{cha:2,wis:3,int:4},
   award:{actor,level,id:acquisition,feature:r.id,verified:true,slot,open:true}};
 if(form==='earned-invocation'){
   c.features={actor,verified:true,learned:[{group:r.id,since:level}],serial:0,used:[],blocked:[]};
   if(r.id.endsWith('far-scribe')){
     c.features.pact='Tome';
     c.features.book={owner:actor,inHand:true,present:true,instance:'ledger',names:['friend']};
     c.subject={verified:true,key:'friend',canWrite:true};
   }
 }
 if(form==='replace-feature')c.known=[];
 return c;
}
assert(report.compare.some(group=>['race-mpmm-genasi-air','race-eepc-genasi-air']
  .every(id=>group.some(entry=>entry.id===id))));
for(const actor of ['hero','ally']){
 const pairs=new Set(),edgeCount=[0,0];
 for(const r of rows){
   const key=keyOf(r),c=fixture(r,actor),prior=structuredClone(c);
   const replace=r.data.form==='replace-feature';
   const picks=replace?{replace:'primeval-awareness'}:{};
   function accept(context=c,choice=picks){
     const result=evaluate(key,context,choice);
     assert(result.eligible,r.id+' '+result.reasons.join(', '));
     assert(result.grants.every(g=>g.actor===actor&&g.acquisition===context.acquisition));
     positive++;return result;
   }
   function deny(extra,choice=picks){
     const result=evaluate(key,{...c,...extra},choice);
     assert(!result.eligible&&!result.grants.length,r.id);denials++;
   }
   const preview=accept();
   assert.deepEqual(c,prior);
   deny({approved:[]});deny({books:[]});deny({enabled:rows.filter(t=>t.id!==r.id).map(t=>t.id)});
   deny({seat:actor==='hero'?'ally':'hero'});deny({spent:[c.acquisition]});
   deny({award:{...c.award,feature:'unrelated'}});deny({cls:'monk'});deny({pin:'unknown'});
   deny({level:c.level-1,award:{...c.award,level:c.level-1}});deny({},{...picks,grant:true});
   let count=preview.grants.length;
   if(r.data.form==='augment-list'){
     const all=accept(fixture(r,actor,20));count=all.options.length;
     assert.deepEqual(all.grants,[]);
     for(const o of all.options){
       const pair=c.cls+'/'+o.spell;
       assert(!pairs.has(pair));pairs.add(pair);edgeCount[Number(o.group.startsWith('class-'))]++;
     }
     const early=fixture(r,actor,3);
     const low=evaluate(key,early);
     const expected=all.options.filter(o=>o.min<=3);
     assert.equal(low.eligible,!!expected.length);
     assert.deepEqual(low.options,expected);
   }else if(r.data.form==='style-choice'){
     assert.equal(preview.grants.length,0);
     const cantrips=preview.options.slice(0,2);
     const result=accept(c,{cantrips});count=result.grants.length;
     assert.deepEqual(result.grants.map(g=>g.effect.id),cantrips);
     assert(result.grants.every(g=>g.effect.mode==='cantrip'&&g.effect.stat===(c.cls==='paladin'?'cha':'wis')));
     deny({},{cantrips:[cantrips[0],cantrips[0]]});
     deny({award:{...c.award,open:false}},{cantrips});
   }else if(replace){
     assert.equal(preview.grants[0].effect.replaces,'primeval-awareness');
     assert(preview.grants[0].effect.spells.some(g=>g.mode==='use'&&g.id==='speak-with-animals'));
     const known=accept({...c,known:['speak-with-animals']});
     assert(!known.grants[0].effect.spells.some(g=>g.mode==='slot'));
     deny({known:['magic-missile']});deny({},{replace:'different'});deny({award:{...c.award,open:false}});
   }else{
     const effect=preview.grants[0].effect;
     assert.equal(effect.provider,r.id);assert.equal(count,1);
     deny({features:{...c.features,learned:[]}});
     if(effect.special.daily)deny({features:{...c.features,used:[r.id]}});
     if(effect.special.scribe){
       deny({subject:{...c.subject,canWrite:false}});
       deny({features:{...c.features,pact:'Chain'}});
     }
   }
   if(actor==='hero')featureCases.push({id:r.id,form:r.data.form,min:r.data.minLevel,count});
 }
 assert.equal(pairs.size,99);assert.deepEqual(edgeCount,[57,42]);
}
const checked={seats:2,positive,denials,featureCases};
if(process.argv.includes('--evidence')){
 const dest=path.resolve(__dirname,'../evidence/production/spells/overnight/expansions');
 fs.writeFileSync(path.join(dest,'report.json'),JSON.stringify({...report,checked},null,2)+'\n');
 fs.writeFileSync(path.join(dest,'coverage.ndjson'),books.map(b=>JSON.stringify(b)).join('\n')+'\n');
}
console.log({seats:2,positive,denials,adapters:rows.length,listPairs:99,changes:report.classPinChanges.length});
