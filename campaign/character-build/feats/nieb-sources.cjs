'use strict';
// Normalized identity records only. These hashes identify the reviewed extracts,
// not mutable HTML or private book content. ! = homebrew, ~ = playtest.
const {digest}=require('../../rules-expansion/record.cjs');
const hash=value=>digest(JSON.stringify(value));
const handbook='https://www.aidedd.org//feat-dnd5/';
const collection='https://dndncc.wikidot.com/feats';
const phb=`actor alert athlete charger crossbow-expert defensive-duelist
dual-wielder dungeon-delver durable elemental-adept grappler great-weapon-master
healer heavily-armored heavy-armor-master inspiring-leader keen-mind lightly-armored
linguist lucky mage-slayer magic-initiate martial-adept medium-armor-master
mobile moderately-armored mounted-combatant observant polearm-master resilient
ritual-caster savage-attacker sentinel sharpshooter shield-master skilled
skulker spell-sniper tavern-brawler tough war-caster weapon-master`.split(/\s+/);
const general=`actor akimbo-shooting! alert artificer-initiate athlete blade-mastery~
charger chef cleaving-strikes! crossbow-expert crusher defensive-duelist
dual-wielder dungeon-delver durable eldritch-adept elemental-adept fell-handed~
fey-touched fighting-initiate firearm-adept! fiream-specialist! flail-mastery~ gift-of-the-chromatic-dragon
gift-of-the-gem-dragon gift-of-the-metallic-dragon grappler great-weapon-master gunner healer
heavily-armored heavy-armor-master inspiring-leader keen-mind lightly-armored linguist
lucky mage-fighter! mage-slayer magic-initiate martial-adept medium-armor-master
metamagic-adept mobile moderately-armored mounted-combatant observant piercer
poisoner polearm-master resilient revenant-blade ritual-caster savage-attacker
scatter-shot! sentinel shadow-touched sharpshooter shield-master shield-training~
skill-expert skilled skulker slasher spear-mastery~ spell-sniper
spellblade-initiate! tavern-brawler telekinetic telepathic tough uncanny-accuracy!
war-caster weapon-master`.split(/\s+/);
const racial=`barbed-hide~ bountiful-luck critter-friend~ dragon-fear dragon-hide dragon-wings~
dwarven-fortitude drow-high-magic elven-accuracy everybodys-friend~ fade-away fey-teleportation
flames-of-phlegethos grudge-bearer~ human-determination~ infernal-constitution orcish-aggression~ orcish-fury
prodigy revenant-blade second-chance squat-nimbleness svirfneblin-magic wonder-maker~
wood-elf-magic`.split(/\s+/);
const page=slug=>'https://dndncc.wikidot.com/feat:'+slug;
const markers={durable:'rework-before-original',resilient:'single-entry'};
const id=slug=>'feat-phb-'+slug;

function crosswalk(base=phb,sections={general,racial}){
  const counts=new Map();
  const rows=base.map(slug=>{
    if(counts.has(slug))throw Error('Duplicate handbook key');
    const row={id:id(slug),edition:'2014',slug,source:handbook,revision:'2014',
      digest:hash([handbook,slug]),disposition:'unlisted'};
    counts.set(slug,row);
    return row;
  });
  const listed=new Map();
  for(const [section,records] of Object.entries(sections)){
    for(const key of records){
      const slug=key.replace(/[!~]$/,'');
      const category=key.endsWith('!')?'homebrew':key.endsWith('~')?'playtest':'published-candidate';
      const existing=listed.get(slug);
      if(existing){
        if(existing.category!==category||existing.sections.includes(section))throw Error('Ambiguous listing');
        existing.sections.push(section);
        continue;
      }
      const match=counts.get(slug);
      if(match&&category!=='published-candidate')throw Error('Conflicting category');
      const revision=match?(Object.hasOwn(markers,slug)?markers[slug]:'missing'):null;
      const disposition=match?(revision==='missing'?'held':'comparison'):category==='published-candidate'?'outside-phb':'excluded';
      if(match)match.disposition=disposition;
      listed.set(slug,{slug,sections:[section],category,id:match?.id??null,
        revision,disposition,source:collection,digest:hash([collection,key])});
    }
  }
  const index={base:rows,collection:[...listed.values()]};
  return {...index,digest:hash(index)};
}
module.exports={crosswalk,page,handbook,hash};
