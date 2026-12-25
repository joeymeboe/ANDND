'use strict';
// Offline authoring pass. Never imported by a live session. The smaller
// runtime table is reviewed source, not the output of a name classifier.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const rules=require('./magic-spells.cjs'),readers=require('./magic-spells-readers.cjs');
const abilities=require('./magic-spells-abilities.cjs');
const draw=require('../game/magic-draw.js'),palette=require('../game/magic-materials.js');
const root=path.resolve(__dirname,'..');
const directory='evidence/production/animation-engine/v1/';
const v3='evidence/production/spells/engine-v3/';
const source='campaign/dm-spell-sources.json';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=name=>fs.readFileSync(path.join(root,name));
const version='2014.6d41e6897a3c';
const silent={
  private:'Observer knowledge, an internal modifier or a result without a separate authorized public manifestation.',
  voice:'Voice or sound carries the effect. No public trajectory.',
  invisible:'Invisible presence. No visible marker.',
  mode:'A perceptible mode must be disclosed first.',
  element:'A resolved and disclosed element is required.'
};
const validateBinding=b=>{
  assert.equal(typeof b,'object');
  assert.deepEqual(Object.keys(b).sort(),['kind','material']);
  assert(draw.kinds.includes(b.kind)&&draw.materials.includes(b.material)&&palette.get(b.material),
    'No renderer or palette for '+JSON.stringify(b));
};
function keyed(rows,label){
  const map=new Map();
  for(const {id,...v} of rows){
    assert(typeof id==='string'&&id.length&&!map.has(id),'Duplicate or missing '+label+' '+id);
    map.set(id,v);
  }
  return map;
}
function tally(rows,key){
  const out=Object.create(null);
  for(const r of rows){const k=key(r);out[k]=(out[k]||0)+1}
  return Object.fromEntries(Object.entries(out).sort());
}
function describe(rows){
  const visible=rows.filter(x=>x.kind);
  return {rows:rows.length,ids:new Set(rows.map(x=>x.id)).size,
    status:tally(rows,x=>x.status),dispositions:tally(rows,x=>x.disposition),
    visible:visible.length,kinds:tally(visible,x=>x.kind),materials:tally(visible,x=>x.material),
    combinations:new Set(visible.map(x=>x.kind+'/'+x.material)).size};
}
function inputs(){
  const pins=abilities.inputs();
  function raw(file,expected){
    const bytes=read(file);
    const hash=digest(bytes);
    if(expected)assert.equal(hash,expected,'Unreviewed input '+file);
    pins[file]=hash;
    return bytes.toString('utf8');
  }
  const report=JSON.parse(raw(v3+'report.json'));
  assert(report.edition.startsWith(version.slice(5))&&report.total===479);
  const book=JSON.parse(raw(source,report.inputs.book)).spells;
  const catalog=raw(v3+'catalog.ndjson',report.catalogSha256).trim().split('\n').map(JSON.parse);
  const data={};
  for(const id of ['modes','options','parameters']){
    const x=JSON.parse(raw('campaign/dm-spell-'+id+'.json',report.inputs[id]));
    assert.equal(x.baseSha256,report.inputs.book);
    data[id]=x.rows;
  }
  for(const p of ['campaign/magic-spells.cjs','campaign/magic-spells-readers.cjs',
    'campaign/magic-spells-abilities.cjs','campaign/magic-spells-events.cjs','campaign/magic-spells-build.cjs',
    'campaign/spell-house.cjs','campaign/spell-house-field.cjs','campaign/spell-build/admission.cjs',
    'campaign/dm-house-rooms43.cjs','game/spell-practice.js','game/creator-spells43.js',
    'game/creator-classes.js','game/magic-materials.js','game/magic-draw.js'])raw(p);
  return {pins,book,catalog,...data};
}
// Mode keys are local IDs, never displayed prose. A generic parameter or
// structural clause alone cannot assert that a visual was observed.
function modes(meta,art){
  const rows=new Map();
  function put(key,type,role,choice=null){
    // A single book location can carry both a topology tag and an effect.
    const code=type+'/'+key+(type==='clause'?'/'+role:'');
    assert(!rows.has(code),'Duplicate mode '+code);
    const override=choice!==null&&Object.hasOwn(art.variants,choice);
    const b=override?art.variants[choice]:art.binding;
    const needsReview=['adjudicate','dm-result','roll-or-dm'].includes(role)||key==='custom-review';
    const use=needsReview?'held':override?(b?'variant':'silent'):b?'shared':
      ['mode','element'].includes(art.reason)?'selector':'silent';
    rows.set(code,[code,role,use,...(override?[choice]:[])]);
  }
  for(const [k,v] of meta.modes.facets||[])put(k,'facet',v,k);
  for(const [k,v] of meta.modes.structure||[])put(k,'clause',v);
  for(const k of meta.modes.parameters||[])put(k,'input','parameter');
  for(const f of ['follow','triggers','parameters'])
    for(const k of meta.parameters?.[f]||[])put(k,f,f,k);
  for(const k of Object.keys(art.variants))put(k,'variant','resolved',k);
  return [...rows.values()];
}
function compile({book,catalog,options,modes:modeRows,parameters,pins},recipes=rules.index()){
  const all=keyed(catalog,'catalog'),base=keyed(book,'source'),dictionary=keyed(recipes,'presentation');
  const tables={modes:keyed(modeRows,'modes'),parameters:keyed(parameters,'parameters'),options:keyed(options,'options')};
  assert.equal(base.size,479);
  for(const map of [all,dictionary,tables.options,tables.modes])assert.deepEqual(new Set(map.keys()),new Set(base.keys()));
  for(const id of tables.parameters.keys())assert(base.has(id));
  const spellRows=readers.inventory(),powers=abilities.inventory(),previews=abilities.previews();
  const allowed=new Set(spellRows.filter(r=>r.status==='playable').map(r=>r.id));
  const fixture=new Set(spellRows.filter(r=>r.status==='fixture').map(r=>r.id));
  const origins=[],seen=new Set();
  function add(category,r){
    const key=[category,r.source,r.revision,r.origin,r.id,r.mode];
    assert(key.every(v=>v!==null&&v!==undefined&&String(v).length),'Incomplete key '+key);
    const serial=JSON.stringify(key);
    assert(!seen.has(serial),'Duplicate outcome '+serial);seen.add(serial);
    assert(['held','fixture','playable'].includes(r.status)&&r.reason);
    assert(['shared','composite','variant','imperceptible','unresolved','outside'].includes(r.disposition));
    if(r.kind)validateBinding({kind:r.kind,material:r.material});
    else assert(!r.material&&['imperceptible','outside','unresolved'].includes(r.disposition),serial);
    assert(r.status!=='playable'||r.disposition!=='unresolved','Missing playable art '+serial);
    origins.push({category,...r});
  }
  const baseline=[],modeModes=[],allArt=[];
  for(const [id,b] of base){
    const item=all.get(id),recipe=dictionary.get(id);
    assert.equal(item.level,b.level);
    assert.deepEqual(item.book,{id,...b});
    for(const [name,map] of Object.entries(tables))assert.deepEqual(item[name],map.get(id)??null,id+' '+name);
    const {binding,variants,reason}=recipe;
    if(binding){validateBinding(binding);allArt.push(binding)}
    else assert(silent[reason]);
    for(const [name,v] of Object.entries(variants)){
      assert.deepEqual(rules.select(id,{mode:name}),v,id+' '+name);
      if(v){validateBinding(v);allArt.push(v)}
    }
    const selectors=Object.keys(variants);
    if(['mode','element'].includes(reason))assert(selectors.length);
    const damage=b.damageTypes||[],tags=b.tags||[],branches=modes(item,recipe);
    modeModes.push(...branches);
    baseline.push({id,level:b.level,source:b.source,revision:version,
      status:allowed.has(id)?'playable':fixture.has(id)?'fixture':'held',
      reason:allowed.has(id)?'Reviewed ordinary source. Use only the exact reader entries.':
        fixture.has(id)?'Only isolated reader or mechanics evidence.':'No approved ordinary reader path.',
      review:item.world.unresolved,registration:item.route,
      tags:{damage,focus:tags.includes('concentration'),higher:tags.includes('higher-slot')},
      shape:binding,defaultGate:silent[reason]||null,variants,
      // [mode, role, disposition, optional override key] with no story text.
      modes:branches,subject:item.parameters?.subject??null,rankRules:item.options.scale.length});
  }
  for(const r of spellRows){
    assert(base.has(r.id),'Unknown reader ID '+r.id);
    const art=dictionary.get(r.id),b=rules.select(r.id,r.choice);
    // Removal is reconciliation. A disclosed follow-up uses the existing
    // appearance without suggesting another cast or moving an actor.
    const lifecycle=r.event==='end';
    const visible=r.status!=='held'&&!lifecycle&&b;
    const suppressed=lifecycle?'Reconcile only. Never replay the cast.':silent[art.reason]??null;
    if(r.status==='playable'&&!visible)assert(lifecycle||['private','invisible','voice'].includes(art.reason),
      'Missing live selector '+r.id+' '+r.mode);
    if(r.event==='private')assert(!visible);
    const disposition=r.status==='held'?'unresolved':!visible?'imperceptible':
      r.event==='follow'?'composite':Object.keys(r.choice).length?'variant':'shared';
    const phases=!visible?[]:r.choice.mode==='delayed'||r.choice.mode==='retaliate'?
      ['hit']:r.mode==='room/target'?['hit','miss']:r.mode==='room/missile'?['hit']:['cast'];
    add('spell',{...r,revision:version,origin:'spell',disposition,phases,
      kind:visible?.kind??null,material:visible?.material??null,...(!visible&&suppressed?{gate:suppressed}:{})});
  }
  for(const r of powers){
    if(r.delegatedTo){
      assert(base.has(r.delegatedTo),'Unknown delegated ID '+r.delegatedTo);
      if(r.status==='playable')assert(allowed.has(r.delegatedTo),'Unapproved delegated ID '+r.delegatedTo);
    }
    add('ability',r);
  }
  for(const r of previews)add('preview',r);
  const live=origins.filter(x=>x.status==='playable'),named=live.filter(x=>x.category==='spell');
  const extra=live.filter(x=>x.category==='ability'&&!x.delegatedTo&&x.kind);
  // One component shared by a witnessed ability and a spell.
  for(const x of extra.filter(x=>x.id==='breath-weapon'&&x.mode==='red'))
    assert.deepEqual({kind:x.kind,material:x.material},rules.lookup('burning-hands'));
  assert.equal(extra.filter(x=>x.id==='breath-weapon'&&x.kind==='beam').length,5);
  assert.equal(extra.filter(x=>x.id==='breath-weapon'&&x.kind==='spray').length,5);
  const summary={schema:1,revision:version,inputs:pins,
    baseline:{ids:baseline.length,byLevel:tally(baseline,x=>x.level),byReader:tally(baseline,x=>x.status),
      withoutDamage:baseline.filter(x=>!x.tags.damage.length).length,mixed:baseline.filter(x=>x.tags.damage.length>1).length,
      focus:baseline.filter(x=>x.tags.focus).length,higher:baseline.filter(x=>x.tags.higher).length,
      defaults:baseline.filter(x=>x.shape).length,defaultGates:tally(baseline.filter(x=>!x.shape),x=>x.defaultGate),
      branches:modeModes.length,branchType:tally(modeModes,x=>x[0].split('/')[0]),use:tally(modeModes,x=>x[2]),
      mappedRecipes:allArt.length,reusedPairs:new Set(allArt.map(x=>x.kind+'/'+x.material)).size,
      kinds:tally(allArt,x=>x.kind),materials:tally(allArt,x=>x.material)},
    reader:describe(origins.filter(x=>x.category==='spell')),liveSpells:describe(named),visibleSpells:new Set(named.filter(x=>x.kind).map(x=>x.id)).size,
    ability:describe(powers),independentFeatures:describe(extra),delegations:describe(live.filter(x=>x.delegatedTo)),
    previews:describe(previews),previewOrigins:tally(previews,x=>x.origin),
    live:describe(live),liveWithoutRecipe:live.filter(x=>x.disposition==='unresolved').length,
    note:'Mappings are recipes for disclosed outcomes. Registration, reader eligibility and live emission are distinct.'};
  return {summary,baseline,origins};
}
function write({summary,baseline,origins}){
  fs.mkdirSync(path.join(root,directory),{recursive:true});
  const writeFile=(name,data)=>fs.writeFileSync(path.join(root,directory,name),data);
  summary.outputs={};
  for(const [name,rows] of [['chat3-bindings.ndjson',baseline],['chat3-inventory.ndjson',origins]]){
    const bytes=rows.map(row=>JSON.stringify(row)).join('\n')+'\n';
    writeFile(name,bytes);summary.outputs[name]=digest(bytes);
  }
  writeFile('chat3-coverage.json',JSON.stringify(summary,null,2)+'\n');
  return summary;
}
if(require.main===module)write(compile(inputs()));
module.exports=Object.freeze({compile,inputs,write,keyed});
