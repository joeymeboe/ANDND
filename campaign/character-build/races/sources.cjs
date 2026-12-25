'use strict';
// This roster is a transcription of the independent forms matrix in
// tests/production-origins43.cjs, checked against roster43.md. The compiler
// discovers its parents and children through creator2.options instead.
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const grants=require('../../dm-spell-grants.json');
const lists=require('../../dm-spell-lists.cjs');
const families={
  Human:[], Dwarf:['Hill','Mountain'], Elf:['High','Wood','Drow'],
  Halfling:['Lightfoot','Stout'], Dragonborn:[], Gnome:['Forest','Rock'],
  'Half-Elf':[], 'Half-Orc':[], Tiefling:[]
};
function pin(locator,digest){
  const bytes=readFileSync(join(__dirname,'../../..',locator));
  if(createHash('sha256').update(bytes).digest('hex')!==digest)
    throw Error('Review changed ancestry source '+locator);
  return {edition:'2014',locator,digest};
}
const creator=pin('game/creator-origins.js','cc29e41aacddd6eb70b974f455fadf7287a0c68b01adcdb2f8e0e23f34aba6e2');
const policy=pin('evidence/production/death-house/roster43.md','5420e464ce5f07a783a29bd5ab9b201d9018375138bb435c8d15d850606152f4');
const spellSource={edition:'2014',locator:'campaign/dm-spell-grants.json',digest:lists.digest};
const groups=grants.groups.filter(g=>g.kind==='ancestry');
const key=(id,source)=>({kind:'race',id,revision:'creator2',source:{...source}});
function inventory(){
  return [
    ...Object.entries(families).flatMap(([race,children])=>[race,...children].map(id=>key(id,creator))),
    key('Variant Human',policy),
    ...groups.filter(g=>g.source!=='phb').map(g=>key(g.id,spellSource))
  ];
}
// Only the four exact PHB providers below correspond to approved creator
// forms. An inherited spell list alone never implies creator compatibility.
const aliases=new Map([
  ['race-phb-elf-high','High'],['race-phb-elf-drow','Drow'],
  ['race-phb-gnome-forest','Forest'],['race-phb-tiefling','Tiefling']
]);
const innate=new Map([...aliases].map(([id,form])=>[form,lists.get(id)]));
const refs=g=>g?g.routes.map((_,index)=>({group:g.id,index})):[];
const lineage=require('../../dm-spell-lineage.cjs');
const options=require('../../dm-spell-lineage-options.cjs');
const multiverse=require('../../dm-spell-multiverse.cjs');
function spellReader(g){
  if(g.review||g.id==='race-dmg-gnome-deep')return null;
  if(lineage.supports(g.id))return 'dm-spell-lineage';
  if(options.supports(g.id))return 'dm-spell-lineage-options';
  if(multiverse.supports(g.id))return 'dm-spell-multiverse';
  if(g.source==='erlw')return 'dm-spell-marks';
  if(g.source==='eepc')return 'dm-spell-traits';
  if(['race-dmg-aasimar','race-vgm-aasimar','race-aag-astral-elf','race-mtf-dwarf-duergar',
    'race-scag-tiefling-variant-hellfire','race-scag-tiefling-variant-infernal-legacy'].includes(g.id))
    return 'dm-spell-legacy';
  throw Error('Unmapped ancestry source '+g.id);
}
function held(){
  const shell={route:'held',handler:null,requires:[],choices:[],grants:[],refs:[]};
  const rows=[{...key('Variant Human',policy),...shell,parent:'Human',data:{book:'phb'},
    holds:['Variant Human needs an approved starting feat policy and a creator2 variant reader.']}];
  for(const g of groups){
    if(aliases.has(g.id))continue;
    const reader=spellReader(g);
    const holds=['No reviewed creator2 origin for this source. Supply its approved traits and choices.'];
    if(g.review)holds.push('Source review required for '+g.review+'.');
    if(g.id==='race-dmg-gnome-deep')holds.push('The legacy reader marks this source as NPC only.');
    const parent=g.inherits?(aliases.get(g.inherits)??g.inherits):null;
    rows.push({...key(g.id,spellSource),...shell,parent,holds,refs:refs(g),
      data:{book:g.source,owner:g.owner,gate:g.gate,spellReader:reader,inherits:g.inherits??null}});
  }
  return rows;
}
module.exports={inventory,families,creator,key,innate,refs,held};
