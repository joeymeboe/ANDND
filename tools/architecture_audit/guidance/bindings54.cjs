// Compare actual creation and grant paths. A known price, a creator option,
// a spell descriptor and an executable action are different kinds of evidence.
'use strict';
const fs=require('fs'),vm=require('node:vm'),A=require('node:assert/strict'),{hash}=require('./policy.cjs');
const base='private/architecture-audit/',out=base+'5.4/ui/',sources={};
const read=p=>{const b=fs.readFileSync(p);sources[p]=hash(b);return b.toString()},json=p=>JSON.parse(read(p+'.json'));
const {groups}=json(base+'3.1/groups'),expected=json(base+'3.1/expected'),catalog=expected.catalog;
const R=require('../../../campaign/game-runtime.cjs'),C=R.Characters,K=C.house43.creator,dm=require('../../../campaign/dm-house43.cjs').open();
const evidence=json(out+'grants'),paid=evidence.executions;
const live=json('campaign/dm-spell-grants').groups;
A.deepEqual(live,catalog.grants);
for(const p of ['campaign/game-runtime.cjs','campaign/dm-house43.cjs','campaign/dm-house-battle43.cjs','campaign/session-desktop40.cjs','game/creator-ui.js','game/session-ui.js','game/spell-data.js','game/spell-practice.js','game/creator-combat43.js','game/creator-casting43.js','game/creator-classes.js','game/creator-spells43.js','game/creator-growth43.js','game/tactics.js'])read(p);
// Sample the already-initialized immutable data, without exposing it in the reader.
const shared=read('game/mystic10.js'),mark='  const copy=x=>JSON.parse(JSON.stringify(x));';
A.equal(shared.split(mark).length,2);
const modes=JSON.parse(vm.runInNewContext(read('game/mystic-orders10.js')+'\n'+shared.slice(0,shared.indexOf(mark))+'return JSON.stringify(data.modes)})();MysticBuilder',{}, {timeout:2000}));
const defaults=[],classes=Object.keys(K.classes),digest=x=>hash(JSON.stringify(x));
for(const [i,cls] of classes.entries()){
 const pair=[cls,classes[(i+1)%classes.length]],partyBuild=K.party(...pair.map(c=>K.defaults(c)));
 const input={partyBuild,seed:7,play:'b'.repeat(32)},a=dm.start(input),b=dm.start({...input,campaign:'mine'});
 const trace={pair};
 for(const k of ['hero','ally']){
  const x=a.play.sheets[k],y=b.play.sheets[k];A.deepEqual(x,y);A.deepEqual(C.profile(x),C.profile(y));
  trace[k]={sheet:digest(x),profile:digest(C.profile(x))};
 }
 defaults.push(trace);
}
const rows={},counts={},index=new Map();
for(const [id,gs] of Object.entries(groups))for(const r of gs){
 const key=r.id,roles=r.roles;
 let kind;
 const extra={};
 if(id==='spell'){
   const spell=R.SpellPractice.get(key,{creator:2});
   kind=spell?'shared spell descriptor':'no generic creator-2 spell descriptor';
   if(spell)extra.descriptor={level:spell.level,mode:spell.mode,action:spell.action};
   const src=catalog.spells[r.spell];A.equal(src.id,key);
   extra.routes=r.grantRoutes;extra.registration=src.registration;extra.individualHandler=src.individualHandler;
   for(const [i,j] of r.grantRoutes)A(live[i].routes[j].spells.includes(key));
 }else if(id==='psionic'){
   const references=r.prices.map(i=>catalog.mrows[i]);
   const bindings=references.map(p=>{
    const levels=modes.map(book=>book[p.power]?.supported.includes(p.mode)?'supported':book[p.power]?.held.includes(p.mode)?'held':'absent');
    return {power:p.power,mode:p.mode,cost:p.cost,levels};
   });
   extra.bindings=bindings;
   kind=bindings.some(x=>x.levels.includes('supported'))?'psi table has supported mode':bindings.some(x=>x.levels.includes('held'))?'explicitly held psi mode':'no matching psi mode';
   if(bindings.some(x=>x.power===key&&x.mode!==key))extra.discipline=true;
 }else if(id==='conditional grant'){
   const g=live.find(g=>g.id===key);A(g);kind='grant source';extra.source=g.kind;extra.routes=g.routes?.length||0;
 }else if(id==='feature'){
   kind='feature record, no independent earned action in source';
 }else if(id==='historical offer'||id==='earned action'){
   extra.combatCost=R.combatCost(key)??null;
   kind=id==='historical offer'?'historical selection, applicability open':extra.combatCost?'priced action':'earned action without standalone price';
 }else kind={presentation:'story input','build and growth':'creator selection','equipment choices':'equipment selection','spell selection':'casting selection','feat source':'feat source'}[id];
 A(kind);A(!Object.hasOwn(rows,key));
 const paths=evidence.runs.flatMap((s,i)=>Object.hasOwn(s.profile,key)?[[i,s.profile[key]]]:[]);
 const matchingOffers=evidence.runs.flatMap((s,i)=>s.matches.some(m=>m.id===key)?[i]:[]);
 const executions=paid.flatMap((s,i)=>s.id===key&&s.restored?[i]:[]);
 rows[key]={id,kind,roles,...extra,fields:r.fields,earned:r.earned,paths,matchingOffers,executions};
 counts[kind]=(counts[kind]||0)+1;
 for(const [profile,field] of r.earned){
   const type=[profile,field,key].join('/');A(expected.cases[profile].earned[field].includes(key));index.set(type,1);
 }
}
A.equal(Object.keys(rows).length,2049);A.equal(rows[''].kind,'story input');
const info={sources,defaults,counts,distinctProfileFields:index.size,matchingGrantTables:live.length,rows,
 limits:'Default level-one sheets and profiles compared per seat. Seed 7. Creator-2 spell descriptors exclude profile-specific exceptions. PSI support only means mode registration at the listed levels. Conditional sources, equipment, metadata and historical aliases are not stand-alone action demonstrations. Absent or unobserved grants remain open.'};
fs.writeFileSync(out+'bindings.json',JSON.stringify(info));console.log(counts);
