'use strict';
// Inventory only. Run both campaign loaders in memory. No host bootstrap, player
// data, storage, network or writes. --json emits the full deterministic report.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const hash=data=>createHash('sha256').update(data).digest('hex');
const uniq=a=>[...new Set(a)].sort();
const minus=(a,b)=>uniq(a).filter(k=>!b.includes(k));
const copy=x=>JSON.parse(JSON.stringify(x));
const pin='evidence/production/31/source47.sha256';
const released=new Map(read(pin).trim().split('\n').map(line=>{
  // Normalize the *names* in the public receipt. Never follow snapshot paths.
  const [,h,k]=line.match(/^([a-f0-9]{64})  (.+)$/);
  return [k.replace(/^.*\/release47\//,''),h];
}));
const files=new Map();
function source(k){
  assert(/^(game\/[\w.-]+|campaign\/[\w-]+\.cjs|android\/AndroidManifest.xml|ANDND-Play.html)$/.test(k));
  const bytes=fs.readFileSync(path.join(root,k));
  const current=hash(bytes);
  if(files.has(k))assert.equal(files.get(k).current,current,'Input changed during census: '+k);
  files.set(k,{current,release:released.get(k)??null});
  return bytes;
}
const script=k=>source(k).toString('utf8');
function replaceOne(s,from,to){
  const parts=s.split(from);
  assert.equal(parts.length,2,'Review changed observation point '+from);
  return parts.join(to);
}
// Collect the lists inside the original closures without mutating their exports.
function observe(js){
  for(const [token,fields] of [
    ['return Object.freeze({races,backgrounds,toolOptions,resolve});','origin:Object.keys(cantrips)'],
    ['const channels={\n    \'oath-of-devotion\'','disciplineSpells'],
    ['const label=id=>({\'blindness-deafness\':','first,second,domainSpells,patronSpells,circleSpells,oaths,schools,rituals'],
    ['function restrict(f,a){','paths,special']
  ]){
    js=replaceOne(js,token,'Object.assign(probe,{'+fields+'});'+token);
  }
  return js;
}
function capture(probe){
  const {classes,cantrips,spells,domains,patrons,ritualSpells}=CreatorClasses;
  const creator=Characters.house43.creator;
  const defaults={};
  for(const cls of Object.keys(classes)){
    const draft=creator.defaults(cls);
    defaults[cls]=creator.options(draft).fields.filter(f=>f.group==='Spells').map(f=>({
      field:f.id,offers:Object.keys(f.options),disabled:f.disabled||{}
    }));
  }
  const table=rows=>rows.map(({id,level})=>({id,level}));
  return {...probe,defaults,cantrips,spells,domains,patrons,ritualSpells,
    tarocchi:ExpandedClasses44.spells,SpellData:table(SpellData),SpellData43:table(SpellData43),
    allowed:PlayableSpells43,ritualAllowed:PlayableRituals43};
}
function load(client){
  const loader=client?'game/build.cjs':'campaign/game-runtime.cjs';
  const modules=[],box={module:{exports:{}},__dirname:path.dirname(path.join(root,loader))};
  const io={readFileSync(file,encoding){
    const k=path.relative(root,file);
    modules.push(k);
    const bytes=source(k);
    return encoding?bytes.toString(encoding):bytes;
  }};
  const probe={};
  const finish='('+capture.toString()+')(probe)';
  let result, pageHash;
  // Substitute only the loader's read and evaluation hooks. Follow its module
  // order and flags, including the no-argument client build.
  const runtime={runInThisContext(code){
    const marker=';return {TarocchiDeck44,ExpandedClasses44,';
    const exposed=replaceOne(observe(code),marker,';probe.result='+finish+marker);
    const exports=vm.runInNewContext(exposed,{probe,TextEncoder,TextDecoder,structuredClone},{timeout:5000});
    result=probe.result;
    return exports;
  }};
  const libs={'node:fs':io,'node:path':path,'node:vm':runtime};
  box.require=name=>{assert(Object.hasOwn(libs,name),name);return libs[name]};
  vm.runInNewContext(script(loader),box,{filename:loader,timeout:5000});
  if(client){
    const page=box.module.exports.assemble();
    pageHash=hash(page);
    const matches=[...page.matchAll(/<script>([\s\S]+?)<\/script>/g)];
    assert.equal(matches.length,1);
    // The DOM app starts after the last shared declaration. No DOM shims.
    const last=script('game/house-choices43.js');const offset=matches[0][1].indexOf(last);
    assert(offset>0);const declarations=matches[0][1].slice(0,offset+last.length);
    result=vm.runInNewContext(observe(declarations)+'\n;'+finish,{probe,TextEncoder,TextDecoder,structuredClone},{timeout:5000});
  }
  return {modules,result:copy(result),pageHash};
}
const phone=load(true),desktop=load(false);
const publicPage=hash(source('ANDND-Play.html'));
assert.deepEqual(phone.result,desktop.result,'Release client and desktop tables or default choices differ');
const r=phone.result;
const lists={};
function add(key,file,level,ids,kind='grant'){
  assert(!lists[key]&&ids.length,key);
  assert(phone.modules.includes(file)&&desktop.modules.includes(file),file);
  for(const id of ids)assert(/^[a-z][a-z0-9-]*$/.test(id),id);
  assert.equal(ids.length,new Set(ids).size,key);
  lists[key]={file,level,ids,kind};
}
const data='game/spell-data.js',creation='game/creator-classes.js',growth='game/creator-spells43.js',
  origin='game/creator-origins.js',martial='game/creator-martial43.js';
for(const table of ['SpellData','SpellData43']){
  const rows=r[table];
  assert.equal(uniq(rows.map(x=>x.id)).length,rows.length);
  for(const n of uniq(rows.map(x=>x.level)))add(table+'.'+n,data,n,rows.filter(x=>x.level===n).map(x=>x.id),'definition');
}
add('PlayableSpells43',data,null,r.allowed,'allow');
add('PlayableRituals43',data,null,r.ritualAllowed,'allow');
add('ritualSpells',creation,1,r.ritualSpells,'ritual');
add('rituals',growth,null,r.rituals,'ritual');
for(const [name,file,level] of [
  ['cantrips',creation,0],['spells',creation,1],['domains',creation,1],['patrons',creation,1],
  ['first',growth,1],['second',growth,2],['domainSpells',growth,2],['patronSpells',growth,2],
  ['circleSpells',growth,2],['oaths',growth,1],['schools',growth,1]
]){
  for(const [key,ids] of Object.entries(r[name]))add(name+'.'+key,file,level,ids);
}
r.tarocchi.forEach((ids,level)=>add('tarocchi.'+level,'game/expanded-classes44.js',level,ids));
// Supplement the tables with explicit alternate paths. Match each fixed grant
// in source, rather than silently assuming this edition still grants it.
function fixed(name,file,level,expression){
  const [line,values]=script(file).match(expression)||[];
  assert(line&&values,'Review grant '+name);
  add(name,file,level,[...values.matchAll(/'([a-z-]+)'/g)].map(m=>m[1]));
}
add('high-elf',origin,0,r.origin);
fixed('drow',origin,0,/trait\('drow-magic',[^\n]*innate\(('[a-z-]+')/);
fixed('forest-gnome',origin,0,/bonuses\.dex=1;innate\(('[a-z-]+')/);
fixed('tiefling',origin,0,/trait\('infernal-legacy'.*\n\s*innate\(('[a-z-]+')/);
fixed('infernal-legacy','game/creator-growth43.js',1,/limits\['infernal-legacy'\]\?\[([^\]]+)\]/);
fixed('light-domain',creation,0,/if\(domain==='light'.*bonusCantrips\.push\(([^)]+)\)/);
add('nature-domain',creation,0,r.cantrips.druid);
fixed('hand-of-dread','game/pugilist44.js',0,/out\.bonusCantrips\.push\(([^)]+)\)/);
fixed('totem-rituals',martial,null,/result\.rituals\.push\(([^)]+)\)/);
fixed('shadow-cantrip',martial,0,/result\.bonusCantrips\.push\(([^)]+)\)/);
fixed('shadow-ki',martial,2,/kiMagic\(\[([^\]]+)\]/);
for(const [name,id] of Object.entries(r.disciplineSpells))add('elements.'+name,martial,null,[id]);
fixed('chain',growth,1,/out\.alwaysPrepared=\[('[a-z-]+')\]/);
fixed('arcane-trickster',growth,0,/if\(trickster\)out\.cantrips\.push\(([^)]+)\)/);
fixed('illusion',growth,0,/else out\.bonusCantrips=\[([^\]]+)\]/);
add('arcane-cantrip-pool',growth,0,r.cantrips.wizard);
add('arcane-free-pool',growth,1,r.spells.wizard);
add('tome-cantrips',growth,0,uniq(Object.values(r.cantrips).flat()));
add('ancient-secrets',growth,1,r.ritualSpells);
const byKind=kind=>uniq(Object.values(lists).filter(g=>g.kind===kind).flatMap(g=>g.ids));
const definitions=byKind('definition'), grants=byKind('grant'), rituals=byKind('ritual');
const filesByContext={
  board:['game/creator-casting43.js','game/tactics.js','game/tarocchi-combat44.js','game/poker44.js'],
  room:['campaign/dm-house-battle43.cjs'],
  field:['campaign/session-powers43.cjs','campaign/session-senses43.cjs','campaign/session-signals43.cjs','campaign/session-cards44.cjs']
};
const lines=Object.fromEntries(Object.values(filesByContext).flat().map(file=>[file,script(file).split('\n')]));
const mentions=id=>{
  const found={};
  for(const [file,rows] of Object.entries(lines)){
    // Triage only. A literal can be an incidental reference and a generic
    // resolver can handle multiple IDs without ever naming them.
    const hits=[];
    const token=new RegExp("['\"]"+id+"['\"]|(?:^|[,{ ])"+id+":");
    rows.forEach((s,i)=>{if(token.test(s)&&!s.trimStart().startsWith('//'))hits.push(i+1)});
    if(hits.length)found[file]=hits;
  }
  return found;
};
const spells=uniq([...definitions,...grants,...rituals,...r.allowed,...r.ritualAllowed]).map(id=>{
  const origins=Object.keys(lists).filter(k=>lists[k].ids.includes(id));
  const levels=uniq(origins.map(k=>lists[k].level).filter(n=>n!==null));
  assert(origins.length&&levels.length===1,'Check source or rank conflict '+id+' '+levels);
  const tables=origins.filter(k=>lists[k].kind==='definition');
  return {id,level:levels[0],origins,allowed:r.allowed.includes(id),
    ritualAllowed:r.ritualAllowed.includes(id),tables,resolverMentions:mentions(id)};
});
const ids=x=>uniq([...x.allowed,...x.ritualAllowed,...x.rituals,...x.ritualSpells,
  ...x.SpellData.map(s=>s.id),...x.SpellData43.map(s=>s.id),...x.tarocchi.flat(),...x.origin,
  ...['cantrips','spells','domains','patrons','first','second','domainSpells','patronSpells','circleSpells','oaths','schools','disciplineSpells']
    .flatMap(key=>Object.values(x[key]).flat())]);
assert.deepEqual(ids(phone.result),spells.map(s=>s.id));
const diff={
  phoneOnly:minus(ids(phone.result),ids(desktop.result)),
  desktopOnly:minus(ids(desktop.result),ids(phone.result)),
  grantsWithoutDefinition:minus(grants,definitions),definitionsWithoutGrant:minus(definitions,grants),
  allowedWithoutDefinition:minus(r.allowed,definitions),definitionsOutsideAllowlist:minus(definitions,r.allowed),
  grantsOutsideAllowlist:minus(grants,r.allowed),allowedWithoutGrant:minus(r.allowed,grants),
  ritualsOutsideRitualAllowlist:minus(rituals,r.ritualAllowed),ritualAllowedWithoutTag:minus(r.ritualAllowed,rituals),
  ritualAllowedOutsideOrdinaryAllowlist:minus(r.ritualAllowed,r.allowed),
  allowedWithoutLiteral:spells.filter(s=>s.allowed&&!Object.keys(s.resolverMentions).length).map(s=>s.id)
};
const levels=Array.from({length:8},(_,level)=>{
  const rows=spells.filter(s=>s.level===level);
  const count=ids=>rows.filter(s=>ids.includes(s.id)).length;
  return {level,observed:rows.length,definitions:count(definitions),grants:count(grants),
    allowed:count(r.allowed),ritualTags:count(rituals),ritualAllowed:count(r.ritualAllowed)};
});
for(const file of ['campaign/session-desktop40.cjs','campaign/dm-house-board43.cjs'])source(file);
const drift=[...files].filter(([,v])=>v.current!==v.release).map(([k])=>k);
const report={
  schema:'spell-input-census/1',release:'0.47',pin,pinSHA256:hash(read(pin)),
  files:Object.fromEntries(files),drift,
  phone:{files:phone.modules,tablesSHA256:hash(JSON.stringify(phone.result)),assembledSHA256:phone.pageHash,publicPage},
  desktop:{files:desktop.modules,tablesSHA256:hash(JSON.stringify(desktop.result))},
  diff,levels,lists,defaults:r.defaults,releaseRestrictions:{paths:r.paths,special:r.special},filesByContext,spells
};
const text=JSON.stringify(report,null,2)+'\n';
if(process.argv[2]==='--json')process.stdout.write(text);
else{
  console.table(levels);
  for(const [k,v] of Object.entries(diff))console.log(k,v.length);
  console.log('release drift',drift);
  assert.equal(phone.pageHash,publicPage,'Assembled client differs from public release page.');
  assert.deepEqual(minus(drift,['campaign/session-desktop40.cjs']),[],'Review source47 drift.');
  assert.equal(hash(text),hash(read('evidence/production/spells/1.2/census.json')),'Reconcile the saved census.');
  console.log('Spell inputs agree. No claim about playability.');
}
