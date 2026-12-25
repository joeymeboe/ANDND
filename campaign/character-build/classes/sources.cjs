'use strict';

// This side of the comparison uses the public coverage index and reviewed
// expansion, never the runtime's current list of classes or editor menus.
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {createHash}=require('node:crypto');
const read=file=>readFileSync(resolve(__dirname,'../../..',file));
const digest=file=>createHash('sha256').update(read(file)).digest('hex');
const revision='2014.creator2.44';
const coverage=require('../../../evidence/production/death-house/classes43-options.json');
const expansion=read('evidence/production/classes44/verified.md').toString();
const pins=new Map(read('evidence/production/classes44/inputs.sha256').toString().trim()
  .split('\n').map(line=>line.split(/\s+/).reverse()));
// These inputs were not part of the 44 manifest.
const grantFile='campaign/dm-spell-grants.json';
pins.set(grantFile,'b12bce505b5f547cdfa044bd424e5e85693c07aa1cdb22f68ca7255d3c0954bd');
pins.set('game/creator-caster43.js','1a7d2df22362346d69dc9dca09545fccd40543d5493395bed5de66641099c674');
pins.set('game/creator-spells43.js','1123c3fd712e6ea09976869e46dfda46003534467e860159c0dbcb17e85bc37a');
const checked=new Map();
// Keep the independent class-source signatures intact. The paired reader
// now adds creation options and a separate Mystic branch. Its complete
// adapter set was reviewed against the frozen 0.63 release together.
const manifest=n=>new Map(read('campaign/character-build/classes/reader'+n+'.sha256').toString().trim()
  .split('\n').map(line=>line.split(/\s+/).reverse()));
const support=manifest(10);
// N44 alternate growth and menu policy, paired under the same core rules.
const fivePins=[
  ['game/creator-growth43.js','17e7d7eb1133095fff6d78e09fde5e2d1ed33812299ce769fe71408d983578eb'],
  ['game/house-choices43.js','18505c6359ce3f476586f1519a92ce47da55527ac33d68df65492be0799fded5']
];
if(fivePins.every(([file,pin])=>digest(file)===pin))
  for(const [file,pin] of fivePins)support.set(file,pin);
// N57 and N57B are one reviewed reader, including N44 advancement.
// Match complete versions. Never accept a file-by-file mixture.
const reader16=manifest(16),reader19=manifest(19),compatible=[reader19,reader16,manifest(13)];
// Starting with 20 the entire core + spell catalog is reviewed together.
// The generator can propose files but cannot supply its own acceptance hash.
const approved=[
  // 11 Mystic paths through five, generated from the updated worker 41.
  [42,'eb8c82a657655bdfbaf3f14d66a7e4add3a13e813e8f4a2c26f7de16e14ce189'],
  // The matched 0.123 reader adds damage and save reporting to casting.
  [41,'e33c953ca048e4eb8082c6e1eb43594380a68c9c9a704b0e5ad88fbf37108ac0'],
  [38,'871b44b5dd400311ac1724ab3059b9c21a503696e5452cfc3565fc7fd8ea9b58'],
  [37,'355283666aee4010ca3ba8f03cbf515747670889bd247f9d2282347e07edef54'],
  [36,'53d72f3298259c6ddc127ec3580d757812a8c4af2d87af2cad32bc5560629525'],
  [35,'5d69b35fc5491606dc125800a792372629fed8c0f6b48f5d4ff26345d40ece1d'],
  [34,'45ff327b668a4172133b93b98fce83c7179229225024405db634e6dbdaaa4317'],
  [33,'81b3066eea74ae272a179c498d4c944382e4124c47dcc161a6c53e76bd7c2191'],
  [32,'8db48c719a8daf96b8d86b4f4016a1247b1fcc4b300f47eb9cb4baeb2f0cf5ba'],
  [31,'21df5659d63039050193fa1f5b533075b2b69553d17724a4314f8ca5d350ea7a'],
  [30,'e91f043936b3c4d10377541000103d525e5a69f046e0e10b8d98eeb628a3e8fa'],
  [29,'666ccf181538c17e291d51825767642de6d2d9fb656afa563e33dc9a3935bf81'],
  [28,'f9eb2a49821128adaf0b3ac319665c3a561c0320a47c11df1d2183d790ccaf66'],
  [27,'d1521b6c56677a1cd52bf06c34f31a9bf64dd1f5f763e326097c60914221589f'],
  [26,'2b3cc2fb1e95681c7a2a7b67af5e3862245bd1886bfbea468e76b153a5b97858'],
  [25,'a37bb7a384e64900a8fe3472ff8ee09214374928c0aa832e4e87840d4d83aa0a'],
  [24,'e78647e2f84324f36c38ce87c21040364dfca8a7b6c378b15f8fabbf4bff0fc9'],
  [23,'81dfcef7b709f461c14133b42fc87669055ddc83a94dd5ffe3ce71d972fef1a4'],
  [22,'528cafddc2d666e3315f96565bf08b462acc92516c9aa74cbe89272db8b7bde5'],
  [21,'dffee1caacd1ff27707d0ebc366ac8a6f2b4966cf28131c6587d923854f80d73'],
  [20,'caaa74088fbba58d5bfaab68d4e14bbc098456f50264f96d09f0b02191b53f37']
];
const names=new Set([...support.keys(),...manifest(18).keys()]);
const joined=approved.map(([n,pin])=>{
  if(digest('campaign/character-build/classes/reader'+n+'.sha256')!==pin)
    throw Error('Review class catalog '+n);
  const m=manifest(n);
  if(m.size!==14||[...m.keys()].some(file=>!names.has(file)))throw Error('Unexpected creator path');
  return m;
}).find(m=>[...m].every(([file,pin])=>digest(file)===pin));
const revised=compatible.find(m=>m.size===support.size&&[...support.keys()].every(file=>m.get(file)===digest(file)));
// N79 adds a read-only rank and source lookup. It leaves the spell
// selection resolver intact. Permit it only with the matching inputs.
const spellLookup='427fa1ffe977be40609d15308592c75eb2ab71a0aa5248d4bd1a48991aba089b';
// N90 adds Tarocchi and Eldritch Knight labels to the N79 lookup.
// Its exact lookup is accepted only alongside the reviewed core and class list.
const reader17Lookup='ea731b53d865afac778807ad3fd9dbba65950da62fbb3bef2aa9900ac7263091';
if(joined){
  for(const [file,pin] of joined)(support.has(file)?support:pins).set(file,pin);
}else if(revised){
  for(const [file,pin] of revised)support.set(file,pin);
  if(revised===reader16||revised===reader19){
    // N96 and N105 together form the 0.71 catalog. Accept only that
    // complete set of class, spell, combat and display inputs.
    const catalog=manifest(18);
    if(catalog.size===5&&['creator-classes','creator-casting43','creator-spells43','spell-practice','spell-data'].every(name=>{
      const file='game/'+name+'.js';
      return digest(file)===catalog.get(file);
    }))for(const [file,pin] of catalog)pins.set(file,pin);
    else if(revised===reader19)throw Error('Review Mystic catalog and spell reader together');
    else if(digest('game/creator-spells43.js')===reader17Lookup&&
      digest('game/creator-classes.js')===pins.get('game/creator-classes.js'))
        pins.set('game/creator-spells43.js',reader17Lookup);
  }
  if(digest('game/creator-spells43.js')===spellLookup)pins.set('game/creator-spells43.js',spellLookup);
}
for(const file of ['campaign/game-runtime.cjs',...['creator-rules','creator-gear','creator-growth43',
  'house-choices43','carry-weight','racial-feat10','mystic-orders10','mystic10'].map(n=>'game/'+n+'.js')]){
  const pin=support.get(file);
  if(!pin||digest(file)!==pin)throw Error('Review changed class reader input '+file);
  checked.set(file,pin);
}
if(checked.size!==support.size)throw Error('Unexpected reader 10 input');
function input(file){
  if(!checked.has(file)){
    const actual=digest(file);
    if(actual!==pins.get(file))throw Error('Review changed class input '+file);
    checked.set(file,actual);
  }
  return checked.get(file);
}
for(const file of ['creator-classes','creator-rules','creator-gear','creator-growth43','creator-spells43',
  'advancement44','house-choices43','tarocchi-deck44'])input('game/'+file+'.js');
input('campaign/game-runtime.cjs');
input(grantFile);
const groups=require('../../dm-spell-grants.json').groups.filter(g=>g.class);

// Paths from tests/production-growth-{martial,caster}43.cjs, classes43
// examples, classes44-dm.md and the five reviewed Game of Choice paths.
const families={
  barbarian:[3,'path-of-the-berserker path-of-the-totem-warrior'],
  bard:[3,'college-of-lore college-of-valor'],
  cleric:[1,'knowledge life light nature tempest trickery war'],
  druid:[2,'circle-of-the-land circle-of-the-moon'],
  fighter:[3,'champion battle-master eldritch-knight'],
  monk:[3,'way-of-the-open-hand way-of-shadow way-of-the-four-elements'],
  paladin:[3,'oath-of-devotion oath-of-the-ancients oath-of-vengeance'],
  ranger:[3,'hunter beast-master'],
  rogue:[3,'thief assassin arcane-trickster mastermind'],
  sorcerer:[1,'draconic-bloodline wild-magic'],
  warlock:[1,'archfey fiend great-old-one'],
  wizard:[2,'school-of-abjuration school-of-conjuration school-of-divination school-of-enchantment school-of-evocation school-of-illusion school-of-necromancy school-of-transmutation'],
  tarocchi:[3,'blackjack euchre mau poker spades'],
  pugilist:[3,'arena-royale bloodhound-bruisers dog-and-hound hand-of-dread piss-and-vinegar squared-circle sweet-science']
};
const children=new Map();
for(const [parent,[entry,paths]] of Object.entries(families)){
  for(const id of paths.split(' ')){
    if(children.has(id))throw Error('Ambiguous path '+id);
    children.set(id,{parent,entry});
  }
}

// Only handbook subclasses have creator aliases. E.g. a setting-specific
// reprint of Knowledge remains a separate held record.
const aliases=new Map();
for(const [id,{parent}] of children){
  const short=id.replace(/^(?:path-of-the-|college-of-|circle-of-the-|way-of-the-|way-of-|oath-of-the-|oath-of-|school-of-)/,'');
  aliases.set('subclass-phb-'+parent+'-'+short,id);
}
const extras=new Map(Object.entries({
  'andnd-pugilist-hand-of-dread':'hand-of-dread',
  'sorcerer-swap-aberrant-mind':'subclass-tce-sorcerer-aberrant-mind',
  'sorcerer-swap-clockwork-soul':'subclass-tce-sorcerer-clockwork-soul',
  'xml-necromancy':'school-of-necromancy','xml-transmutation':'school-of-transmutation',
  'xml-fey-reinforcements':'subclass-tce-ranger-fey-wanderer',
  'xml-grasping-tentacles':'subclass-tce-warlock-fathomless',
  'xml-ethereal-step':'subclass-xge-ranger-horizon-walker'
}));
function owner(group){
  if(group.kind==='subclass')return aliases.get(group.id)??group.id;
  if(group.feature==='ED'&&group.class==='monk')return 'way-of-the-four-elements';
  return extras.get(group.id)??group.class;
}
const missing=new Map([['artificer',null]]);
for(const g of groups){
  if(g.kind==='subclass'&&!aliases.has(g.id))missing.set(g.id,g.class);
}
const byOwner=new Map();
for(const g of groups){
  const id=owner(g);
  if((children.get(id)?.parent??missing.get(id)??id)!==g.class)throw Error('Wrong provider for '+g.id);
  if(!byOwner.has(id))byOwner.set(id,[]);
  byOwner.get(id).push(g);
}
function key(id,parent=null){
  const cls=parent??id;
  let file='creator-classes';
  if(id==='mastermind')file='mastermind44';
  else if(cls==='pugilist')file='pugilist44';
  else if(cls==='tarocchi')file='expanded-classes44';
  else if(parent&&families[cls]?.[0]!==1)
    file=['druid','bard','wizard'].includes(cls)?'creator-caster43':'creator-martial43';
  const locator=missing.has(id)?grantFile:'game/'+file+'.js';
  return {kind:'class',id,revision,source:{edition:'2014',locator,digest:input(locator)}};
}
function inventory(){
  if(coverage.revision!=='2014.core.2'||Object.keys(coverage.groups).length!==12||
    !expansion.includes('Tarocchi or Pugilist')||!expansion.includes('Mastermind'))throw Error('Review class roster.');
  return [
    ...[...Object.keys(coverage.groups),'tarocchi','pugilist'].map(id=>key(id)),
    ...Array.from(children,([id,path])=>key(id,path.parent)),
    ...Array.from(missing,([id,parent])=>key(id,parent))
  ];
}
module.exports={inventory,key,children,missing,byOwner};
