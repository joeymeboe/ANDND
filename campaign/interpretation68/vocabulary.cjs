'use strict';
const {encounters,attacks}=require('../shared-world/mine-data.json');
const control=require('../compiler64/control.json');
const rat=control.encounters[0].foe;
// Derive the authoring suggestion from agreed data, without creating a battle.
function basicProfile(cls,name){
  const rows=encounters.flatMap(e=>e.list.filter(u=>u.cls===cls));
  const {hp,ac}=rows[0]||{},[attack,count,die,bonus]=attacks[cls]||[];
  if(![hp,ac,attack,count,die,bonus].every(Number.isSafeInteger)||hp<=0||ac<=0||count<1||die<2||
    rows.some(u=>u.hp!==hp||u.ac!==ac))throw Error('Ambiguous profile for '+cls);
  return {name,hp,ac,attack,damage:count+'d'+die+(bonus>0?'+':'')+(bonus||'')};
}
// Only propose the basic melee profile. Full preset gear and AI need a separate ruling.
const foes={
  'wharf rat':rat,
  goblin:basicProfile('goblin','Goblin')
};
let stock;
function library(){
  if(stock)return stock;
  stock=new Map();
  for(const {id,revision} of require('../room-build/assets/accessories/index.cjs').open().catalog.models)
    stock.set(id.replaceAll('-',' '),{model:id,revision});
  for(const [name,foe] of Object.entries(foes))stock.set(name,{foe});
  return stock;
}
const aliases={desk:['writing desk'],cot:['narrow cot'],rat:['wharf rat'],bench:['trestle bench'],
  chest:['small chest','banded trunk'],bed:['single bed','turned bed'],table:['table normal','table small','long table']};
const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const countPattern='(?:\\d{1,3}(?:,\\d{3})+|\\d+|'+words.join('|')+'|an?|a pair of|a dozen|several|some|many|a few|a handful of|no|both)';
function number(w){
  if(!w)return null;
  w=w.toLowerCase().replaceAll(',','');
  if(/^\d+$/.test(w))return Number.isSafeInteger(+w)?+w:null;
  if(/^an?$/.test(w))return 1;
  if(w==='no')return 0;
  if(w==='a pair of'||w==='both')return 2;
  if(w==='a dozen')return 12;
  return words.includes(w)?words.indexOf(w):null;
}
const abilities='strength|dexterity|constitution|wisdom|intelligence|charisma|str|dex|con|wis|int|cha';
const normalize=s=>s.toLowerCase().replaceAll('-',' ').trim().replace(/\s+/g,' ');
const plural=s=>s.endsWith('s')?s:s.endsWith('lf')?s.slice(0,-1)+'ves':/[^aeiou]y$/.test(s)?s.slice(0,-1)+'ies':s+(/(?:ch|sh|x|z)$/.test(s)?'es':'s');
let names;
function vocabulary(){
  if(names)return names;
  names=new Map();
  function add(noun,info){
    const name=normalize(noun);
    if(!names.has(name))names.set(name,{name,...info});
    if(!names.has(plural(name)))names.set(plural(name),{name,...info,plural:true});
  }
  for(const [name,binding] of library())add(name,{type:binding.foe?'creature':'furniture',...binding});
  for(const [name,choices] of Object.entries(aliases)){
    if(choices.length>1)add(name,{type:'furniture',choices});
    else add(name,names.get(choices[0]));
  }
  // CreatorGear keeps its store private. Read only literal priced rows from
  // project code, without executing scripts or treating bundles as quantities.
  const rows=require('node:fs').readFileSync(require.resolve('../../game/creator-gear.js'),'utf8');
  for(const [,gear,label] of rows.matchAll(/(?:\[|add\()'([\w-]+)','([^']+)',[\d.]+,[\d.]+[,\]]/g)){
    const name=normalize(label).replace(/^\d+ /,'').replace(/ \([\d,]+\)$/,'');
    add(name,{type:'gear',gear});
    if(/^\d+ /.test(label)&&name.endsWith('s'))add(name.slice(0,-1),{type:'gear',gear});
  }
  for(const [type,nouns] of Object.entries({
    opening:'door|gate|archway|entrance|passage|exit|portcullis|stairway|stairs|ladder|tunnel|corridor|hatch|trapdoor|bridge|window',
    object:'grate|key|shutter|tripwire|stone|pedestal|mural|painting|rack|cage|casket|urn|bar|dais|throne|banner|corpse|body|candle|fresco|bead|robe|ruby|emerald|diamond|jewel|sapphire|knife|crown|chalice|mask|helmet|tome|lever|handle|button|trap|lock|valve|statue|altar|switch|container|box|cache|gem|coin|potion|ring|scroll|rune|pool|well|fountain|throne|pillar|sarcophagus|pit|wall|floor|ceiling|painting|torch|torchlight|treasure|weapon|armor|sword|book|barrel|crate|sack|rope|wheel|idol|doorway|map|note|letter|amulet|amulet of health',
    creature:'guardian|sailor|hobgoblin|bugbear|gnoll|golem|human|scout|soldier|hound|viper|snake|bat|bird|bear|skeleton|zombie|kobold|orc|ogre|bandit|guard|cultist|mage|priest|troll|dragon|wolf|spider|ghost|spirit|ghoul|wight|vampire|thief|beast|monster|swarm|giant|giant rat|giant spider|sentry|knight|warrior|dwarf|elf|archer|captain|prisoner|merchant',
    actor:'party|character|adventurer|hero|player|explorer|creature|intruder|victim|target|anyone|someone|whoever'
  }))for(const noun of nouns.split('|'))add(noun,{type});
  return names;
}
module.exports={vocabulary,normalize,number,countPattern,abilities};
