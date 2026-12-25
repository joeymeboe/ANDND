'use strict';
// Join source catalogs to candidate owners without treating references as behavior proof.
const {read,write,load,sha}=require('./census.cjs'),assert=require('node:assert/strict'),fs=require('node:fs');
const e=JSON.parse(read('private/architecture-audit/3.1/expected.json'));
const file=x=>{const s=read(x);e.pins[x]=sha(s);return s},data=x=>JSON.parse(file(x));
const failures=e.failures.filter(x=>x.cls==='mystic'&&x.variant==='clairvoyant'&&x.level===4);
assert(failures.length===2);
e.exclusions=failures.map(({slot})=>({slot,id:'clairvoyant',levels:[4,5],reason:'explicit scope exclusion, not a lost earned ability',basis:['design/production/mystic.md:7','evidence/production/character-engines/mystic5/receipt.md:5','game/mystic-orders10.js:39–42','game/mystic10.js:283']}));
e.failures=e.failures.filter(x=>!failures.includes(x));e.counts.failures=e.failures.length;
const sources=data('campaign/dm-spell-sources.json').spells;
const tables=['modes','options','parameters'].map(t=>new Map(data('campaign/dm-spell-'+t+'.json').rows.map(x=>[x.id,x])));
const grants=data('campaign/dm-spell-grants.json').groups;
const indexed=data('campaign/spell-build/integration/roster.json');
const evidence=data('evidence/production/death-house/classes43-options.json');
const history=data('evidence/production/spells/overnight/mystic-disciplines-194/rollup/inventory.json');
const costkey=r=>[r.power,r.mode??'talent',r.cost].join('/');
const old=new Map(history.records.map(r=>[costkey(r),r]));
for(const stage of ['201/grasp','201/movement','206','208','211','214','218','222','225','231','235']){
 const d=data('evidence/production/spells/overnight/mystic-'+stage+'/delta.json');
 for(const row of d.updates){const r=old.get(costkey(row));assert(r&&r.status==='held');r.status='accepted';r.stage=stage}
}
const powers=load('campaign/character-build/mystic/powers.cjs');
const mrows=[],above=[];
for(const [kind,items] of [['talent',powers.talents],['discipline',powers.disciplines]]){
 for(const d of items){
   const modes=kind==='talent'?[d]:[{id:'focus',costs:[0]},...d.modes];
   for(const m of modes){
     if(!m.costs.length)above.push({power:d.id,mode:m.id,min:m.minimumPsi,reason:m.excluded});
     for(const cost of m.costs){
       const key=costkey({power:d.id,mode:kind==='talent'?null:m.id,cost}),row=old.get(key);
       assert(row,key);old.delete(key);
       mrows.push({key,power:d.id,mode:m.id,cost,min:row.minimum,timing:m.timing,target:m.target,source:row.source,page:m.page??d.page,
           historyOnly:row.status,priorOwner:row.writer,heldReason:row.status==='held'?row.reason:undefined});
     }
   }
 }
}
assert.equal(old.size,0);
const catalog={slots:e.slots,branches:['house','mine','standard','linked','field','LocalAdventure'],mrows,above,grants,conditions:data('campaign/dm-spell-conditions.json').rows,
 classes:file('campaign/character-build/classes/expected.csv').trim().split('\n').slice(1).map(x=>{
   const [kind,id,revision,parent,level,path,expected]=x.split(',');return {kind,id,parent,level:+level,path,expected,matching:expected===sha(file(path))}}),
 races:load('campaign/character-build/races/sources.cjs').inventory(),feats:load('campaign/character-build/feats/catalog.cjs').inventory(),
 orders:load('campaign/character-build/mystic/index.cjs').inventory(),nieb:Object.keys(data('campaign/character-build/feats/nieb-pages.json')),
 historicalActions:evidence.actionIds,spells:sources.map(({id,level,classes,optionalClasses,source,page,casting,range,components,duration})=>({
   id,level,classes,optionalClasses,source,page,casting,range,components,duration,
   modes:tables[0].get(id)?.facets,options:tables[1].has(id),parameters:tables[2].has(id),
   registration:Object.keys(indexed).filter(k=>Object.hasOwn(indexed[k],id)),
   individualHandler:fs.existsSync('campaign/spell-levels/'+level+'/'+id+'.cjs')
 }))};
const roots={house:['campaign/dm-house43.cjs','campaign/dm-house-battle43.cjs','campaign/session-powers43.cjs','game/tactics.js','game/creator-combat43.js','game/creator-casting43.js'],
  expedition:['game/party73.js','game/party73-cards.js','game/party73-pugilist.js','game/expedition65/combat.js','game/gameplay67-engine.js'],
  shared:['game/creator-classes.js','game/creator-growth43.js','game/pugilist44.js','game/tarocchi-deck44.js'],
  field:['campaign/content-packs/field.cjs','campaign/content-packs/play-session.cjs'],local:['campaign/runtime64/battle.cjs','campaign/runtime64/index.cjs']};
for(const f of fs.readdirSync('campaign/mystic10'))if(f.endsWith('.cjs'))roots.house.push('campaign/mystic10/'+f);
const reverse=new Map();
for(const [owner,paths] of Object.entries(roots))for(const path of paths){
 const lines=file(path).split('\n');
 for(const [i,line] of lines.entries())for(const match of line.matchAll(/['"]([a-z][\w-]+)['"]/g)){
   const id=match[1];if(!reverse.has(id))reverse.set(id,new Set());
   reverse.get(id).add(owner+' '+path+':'+(i+1));
 }
}
const ids=new Set([...e.fields.map(r=>r.key),...e.cases.flatMap(c=>Object.values(c.earned).flat()),...catalog.spells.map(x=>x.id),...Object.values(catalog.historicalActions).flat(),...mrows.flatMap(r=>[r.mode,r.power]),...catalog.nieb,...[...catalog.classes,...catalog.races,...catalog.feats,...catalog.orders,...grants].map(r=>r.id)].filter(x=>typeof x==='string'));
catalog.owners=[...ids].sort().map(id=>({id,candidates:[...reverse.get(id)||[]],decision:'unresolved until grant, execution and context evidence agree'}));
catalog.policy='A literal is only a review candidate. No hit does not prove absent code. All rows apply independently to both slots where eligible. Spells, grants, optional classes and held prices are not automatic grants. Do not treat historical accepted/held results as current proof.';
catalog.pinsFailed=[];
for(const [path,method] of [['campaign/character-build/class-engine/mystic-coverage.cjs','coverage'],['campaign/character-build/index.cjs','open']]){
 try{load(path)[method]()}catch(error){catalog.pinsFailed.push({path,method,reason:error.message.split('\n')[0]})}
}
e.counts.independent=Object.fromEntries(Object.entries(catalog).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[k,v.length]));
e.counts.independent.noCandidate=catalog.owners.filter(x=>!x.candidates.length).length;
e.catalog=catalog;e.status='provisional, source coverage and observed failures only';write('3.1/expected.json',e);
console.log(e.counts.independent,catalog.pinsFailed);
