'use strict';
// N59. Isolated PHB comparisons. Never imported into a production registry.
// Host: choose the snapshot, source approvals and pre-award context.
// Untrusted choice: the canonical ID and picks only.
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C}=require('../../game-runtime.cjs');
const {create}=require('../engine.cjs');
const {build,denial}=require('../templates.cjs');
const {keyOf,check,fields,plain,unique,strings}=require('../validate.cjs');
const {crosswalk,hash,page,handbook}=require('./nieb-sources.cjs');
const prior=require('./nieb.cjs');
const events=require('./nieb-events.cjs');
const pages=structuredClone(require('./nieb-pages.json'));
const roster=crosswalk();
const errata='https://media.wizards.com/2021/dnd/downloads/PH-Errata.pdf#page=3';
const words=s=>s.split(' ');
const stats=words('str dex con int wis cha');
const tools=words('alchemist brewer calligrapher carpenter cartographer cobbler cook glassblower jeweler leatherworker mason painter potter smith tinker weaver woodcarver bagpipes drum dulcimer flute lute lyre horn panflute shawm viol dice dragonchess cards ante disguise forgery herbalism navigator poisoner thieves land water');
const languages=words('Dwarvish Elvish Giant Gnomish Goblin Halfling Orc');
const weapons=words('club dagger greatclub handaxe javelin light-hammer mace quarterstaff sickle spear crossbow dart shortbow sling battleaxe flail glaive greataxe greatsword halberd lance longsword maul morningstar pike rapier scimitar shortsword trident war-pick warhammer whip blowgun hand-crossbow heavy-crossbow longbow net');
const styles=words('defense archery dueling great-weapon-fighting protection two-weapon-fighting');
const maneuvers=words('commanders-strike disarming-attack distracting-strike evasive-footwork feinting-attack goading-attack lunging-attack maneuvering-attack menacing-attack parry precision-attack pushing-attack rally riposte sweeping-attack trip-attack');
const holds={
  'elemental-adept':'Needs repeated per-element ownership, typed cantrip and casting-stat proof, and selective damage dice.',
  'magic-initiate':'List text omits druid while ability mapping names it. Revised slot payments need separate spell rights.',
  'ritual-caster':'Needs written spell, possession, transcription time, expense and book identity receipts.',
  'spell-sniper':'Needs class-list reconciliation, a unique casting score and range/cover binding to approved attack cantrips.'
};
const supported=words('actor alert athlete charger crossbow-expert defensive-duelist dual-wielder dungeon-delver durable grappler great-weapon-master healer heavily-armored heavy-armor-master inspiring-leader keen-mind lightly-armored linguist lucky mage-slayer martial-adept medium-armor-master mobile moderately-armored mounted-combatant observant polearm-master resilient savage-attacker sentinel sharpshooter shield-master skilled skulker tavern-brawler tough war-caster weapon-master');
const supportedIds=[...supported,...Object.keys(holds)].sort();
check(unique(supportedIds)&&equal(supportedIds,Object.keys(pages).sort())&&
  equal(supportedIds,roster.base.map(r=>r.slug).sort()),'Reconcile the source set');
check(unique(Object.values(pages).map(x=>x.pageId)),'Conflicting Nieb pages');
const previous=Object.fromEntries(['2014','nieb'].map(rev=>[rev,prior.open(rev,prior.pins[rev])]));
const byOld=(rev,id)=>previous[rev].rows.find(r=>r.id===id);
const oldContext=(c,id)=>({...c,approved:[byOld(c.pin,id).source.digest]});
const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v;
const spec=(slug,revised)=>{
  const choices=[],requires=[{award:'feat'},{switch:'feats'}],grants=[];
  const pick=(id,count,options)=>choices.push({id,count,options});
  const ability=id=>grants.push({type:'ability',amount:1,...(id==='stat'?{pick:id}:{id})});
  const select=(options=['str','dex'])=>{pick('stat',1,options);ability('stat')};
  const min=score=>requires.push({score,min:13});
  const gear=armor=>requires.push({armor});
  switch(slug){
    case 'actor':ability('cha');break;
    case 'athlete':case 'moderately-armored':select();if(slug==='moderately-armored')gear('light');break;
    case 'charger':if(revised)ability('str');break;
    case 'defensive-duelist':min('dex');break;
    case 'dungeon-delver':if(revised)select(['wis','con']);break;
    case 'grappler':min('str');if(revised)ability('str');break;
    case 'heavily-armored':gear('medium');ability('str');break;
    case 'heavy-armor-master':gear('heavy');ability('str');break;
    case 'inspiring-leader':min('cha');break;
    case 'keen-mind':ability('int');break;
    case 'lightly-armored':if(revised){ability('str');ability('dex')}else select();break;
    case 'linguist':ability('int');pick('languages',3,languages);break;
    case 'martial-adept':pick('maneuvers',2,maneuvers);break;
    case 'medium-armor-master':gear(revised?'light':'medium');if(revised)select();break;
    case 'observant':select(['int','wis']);break;
    case 'savage-attacker':if(revised)select();break;
    case 'skilled':pick('training',3,[...Object.keys(C.skillAbilities),...tools]);break;
    case 'skulker':min('dex');if(revised)ability('dex');break;
    case 'tavern-brawler':select(['str','con']);break;
    case 'war-caster':requires.push({spellcasting:true});break;
    case 'weapon-master':select();if(revised)pick('style',1,styles);else pick('weapons',4,weapons);break;
  }
  return {choices,requires,grants};
};
const version=1;
function compile(revision){
  const revised=revision==='nieb';
  return roster.base.map(({slug,id})=>{
    const proof=pages[slug],hold=holds[slug],old=byOld(revision,id);
    const variant=revised?(proof.original?'rework-before-original':'single-entry'):'2014';
    const locator=revised?page(slug):handbook;
    const rules=old.route==='custom'?{choices:old.choices,requires:old.requires,grants:old.grants}:spec(slug,revised);
    const section=revised?proof.active:proof.original;
    const digest=hash([version,id,variant,locator,proof.index,proof.pageId,section,revised?proof.body:errata,rules,hold||null]);
    return {kind:'feat',id,revision,parent:null,source:{edition:'2014',locator,digest},
      data:{book:'phb',slug,variant,section},route:hold?'held':'custom',handler:hold?null:'feat.n59',
      ...rules,holds:hold?[hold]:[],refs:[]};
  });
}
function before(c){
  const a=c.sheet;
  check(a?.creator===2&&a.id===c.actor&&a.level===c.level,'Missing pre-award sheet');
  C.validate(a);
  fields(c.award,['verified','id','actor','level','kind']);
  check(c.award.verified===true&&c.award.id===c.acquisition&&c.award.actor===a.id&&c.award.level===a.level&&
    c.award.kind==='feat'&&c.switches?.feats===true,'Missing general feat award');
  check(strings(c.owned)&&unique(c.owned)&&!c.owned.some(k=>k.startsWith('feat-phb-')),
    'Need a derived sheet for prior PHB effects');
  // Do not silently ignore earlier provider receipts from the spell reader.
  if(c.record!==undefined){
    const r=c.record;
    check(r.policy.actor===c.actor&&r.policy.level===c.level,'Mismatched history');
    for(const rows of [r.feats,r.planarFeats,r.additionalFeats,r.origins,r.insignia,r.features?.learned]){
      if(rows===undefined)continue;
      check(Array.isArray(rows)&&rows.every(x=>typeof x.group==='string'&&!x.group.startsWith('feat-phb-')),
        'Prior PHB grant');
    }
  }
  const p=structuredClone(C.profile(a));
  const draft=Object.fromEntries(words('creator cls name origin background ability picks').map(k=>[k,a[k]]));
  const {training,origin}=C.creator2.review(draft,a.id);
  const armor=[...new Set([...training.armor,...origin.armorProficiencies])];
  if(p.features.includes('medium-armor'))armor.push('medium','shields');
  return {p,armor};
}
function projection(row,c,picks){
  const {p,armor}=before(c);
  const slug=row.data.slug,revised=c.pin==='nieb',a=c.sheet;
  for(const req of row.requires){
    if(req.armor&&!armor.includes(req.armor))return denial('Armor proficiency required');
    if(req.spellcasting&&!(p.casting&&(a.cantrips.length||a.prepared.length||a.learned.length)))
      return denial('No supported prior spellcasting');
  }
  const existing={languages:p.languages,training:[...p.trained,...p.tools],maneuvers:p.features,
    style:styles.filter(s=>p.features.includes('style-'+s)||p.style===s),
    stat:stats.filter(k=>a.scores[k]>=20)};
  const choices=row.choices.map(f=>({...f,options:f.options.filter(k=>!existing[f.id]?.includes(k))}));
  if(choices.some(f=>f.options.length<f.count))return denial('Insufficient legal choices');
  let grants;
  if(byOld(c.pin,row.id).route==='custom'){
    const r=previous[c.pin].evaluate(keyOf(row),oldContext(c,row.id),picks);
    if(!r.eligible)return denial('Check prior feat choices',choices);
    grants=r.grants.map(g=>g.effect);
  }else{
    const gate=build({...row,requires:row.requires.filter(x=>!x.armor&&!x.spellcasting),choices,
      grants:row.grants.length?row.grants:[{type:'trait',id:row.id}]});
    const r=gate({context:{...c,scores:a.scores},picks});
    if(!r.eligible)return r;
    grants=r.grants.filter(g=>g.type==='ability');
  }
  const out={type:'comparison',level:a.level,revised,scores:{...a.scores},mods:{...p.mods},
    proficiency:p.proficiency,saves:{...p.saves},skills:{...p.skills},maxHp:p.maxHp,
    capacity:p.capacity,initiative:p.initiative,speedFeet:p.speed*5,darkvision:p.darkvision,
    armor:[...new Set(armor)],languages:[...p.languages],tools:[...p.tools],trained:[...p.trained]};
  for(const g of grants.filter(g=>g.type==='ability')){
    const id=g.id,mod=Math.floor((g.after-10)/2),delta=mod-p.mods[id];
    out.scores[id]=g.after;out.mods[id]=mod;out.saves[id]+=delta;
    for(const [skill,stat] of Object.entries(C.skillAbilities))if(stat===id)out.skills[skill]+=delta;
    if(id==='dex')out.initiative+=delta;
    if(id==='con')out.maxHp+=delta*a.level;
    if(id==='str')out.capacity+=15;
  }
  function train(k){
    if(Object.hasOwn(out.skills,k)){
      if(!out.trained.includes(k)){out.trained.push(k);out.skills[k]+=p.proficiency}
    }else if(!out.tools.includes(k))out.tools.push(k);
  }
  function wear(...types){out.armor=[...new Set([...out.armor,...types])]}
  switch(slug){
    case 'actor':if(revised)['Performance','disguise','weaver'].forEach(train);break;
    case 'alert':out.initiative+=5;break;
    case 'dungeon-delver':if(revised){out.darkvision+=60;out.knowsNorth=out.knowsDaylightHours=true}break;
    case 'heavily-armored':wear('heavy');break;
    case 'keen-mind':out.knowsNorth=out.knowsDaylightHours=true;break;
    case 'lightly-armored':wear('light');break;
    case 'linguist':out.languages.push(...picks.languages);if(revised)['History','calligrapher'].forEach(train);break;
    case 'lucky':out.maxLuck=3;break;
    case 'martial-adept':
      out.maneuvers=picks.maneuvers;out.dice=revised?3:1;
      out.sides=revised&&p.features.includes('combat-superiority')?8:6;break;
    case 'medium-armor-master':if(revised)wear('medium','shields');break;
    case 'mobile':out.speedFeet+=10;break;
    case 'moderately-armored':wear('medium','shields');break;
    case 'observant':
      out.passivePerception=15+out.skills.Perception;out.passiveInvestigation=15+out.skills.Investigation;break;
    case 'resilient':out.saves[picks.stat[0]]=grants[1].after;break;
    case 'savage-attacker':if(revised)out.weaponCritical=p.crit-1;break;
    case 'skilled':picks.training.forEach(train);break;
    case 'tavern-brawler':out.improvisedProficiency=true;out.unarmedOption=4;break;
    case 'tough':out.maxHp+=2*a.level;break;
    case 'weapon-master':
      out.weaponTraining=revised?['simple','martial']:picks.weapons;
      if(revised)out.fightingStyle=picks.style[0];break;
  }
  return {eligible:true,options:choices,grants:[...grants,out],reasons:[]};
}
// Also bind changed implementations even when the input source is unchanged.
const implementation=hash(['./nieb-events.cjs','./nieb.cjs','./nieb-next.cjs','../templates.cjs','../engine.cjs']
  .map(path=>require('node:fs').readFileSync(require.resolve(path),'utf8')));
const pins=Object.freeze(Object.fromEntries(['2014','nieb'].map(revision=>[revision,
  hash([version,implementation,roster.digest,prior.pins[revision],compile(revision)])])));
const snapshot=revision=>{
  check(Object.hasOwn(pins,revision)&&typeof revision==='string','Unknown revision');
  return {version,revision,digest:pins[revision]};
};
// A missing pin means the caller must continue with its old reader. Never
// interpret old data under a new pin, even if a slug happens to match.
function open(pin){
  plain(pin);fields(pin,['version','revision','digest']);
  const {revision}=pin;
  check(equal(pin,snapshot(revision)),'Restore held: unavailable feat comparison revision');
  const rows=compile(revision);
  const engine=create([{inventory:()=>rows.map(r=>({...keyOf(r),source:r.source})),compile:()=>rows,
    bindings:{'feat.n59':({row,context,picks})=>projection(row,context,picks)}}]);
  function event(key,c,picks,trigger){
    const r=engine.evaluate(key,c,picks);
    if(!r.eligible)return r;
    try{
      const row=rows.find(x=>x.id===key.id);
      if(row.data.slug==='durable')return previous[revision].event(key,oldContext(c,key.id),picks,trigger);
      const delta=events.resolve(row.data.slug,trigger,r.grants.at(-1).effect);
      plain(delta);return {eligible:true,delta:structuredClone(delta)};
    }catch{return denial('Unsupported or ineligible event')}
  }
  function candidates(context){
    const choices=[];
    for(const row of rows){
      const key=keyOf(row),r=engine.evaluate(key,context,{});
      if(r.eligible||r.options.length)choices.push({key,options:r.options,source:row.source.digest});
    }
    return choices;
  }
  function quote(key,c,picks){
    const r=engine.evaluate(key,c,picks);
    if(!r.eligible)return r;
    return {...r,receipt:{snapshot:snapshot(revision),key:structuredClone(key),picks:structuredClone(picks),
      actor:c.actor,level:c.level,acquisition:c.acquisition,proof:hash(ordered([c.sheet,c.owned,c.spent,c.record??null,r.grants]))}};
  }
  function replay(receipt,c){
    try{
      plain(receipt);
      const r=quote(receipt.key,c,receipt.picks);
      if(r.eligible&&equal(r.receipt,receipt))return r;
    }catch{}
    return denial('Stale comparison receipt');
  }
  return Object.freeze({...engine,candidates,event,quote,replay});
}
// Never choose a catalog simply because an old character has no pin.
// This dispatch is for offline readers only. A production call is always held.
function select(request){
  try{
    plain(request);fields(request,['purpose','mode','snapshot']);
    check(request.purpose==='comparison','No activation');
    const pin=request.snapshot;
    if(request.mode==='new')check(equal(pin,snapshot('nieb')),'New roster needs revision');
    else if(request.mode==='restore'){
      if(pin===null)return {state:'legacy'};
      if(Object.hasOwn(prior.pins,pin.revision)&&equal(pin,{revision:pin.revision,digest:prior.pins[pin.revision]}))
        return {state:'prior',reader:prior.open(pin.revision,pin.digest)};
    }else check(request.mode==='original'&&equal(pin,snapshot('2014')),'No substitution');
    return {state:'comparison',reader:open(pin)};
  }catch{return {state:'held',reason:'Unavailable comparison source or mode'} }
}
module.exports=Object.freeze({snapshot,open,pins,select});
