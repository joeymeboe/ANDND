// Synthetic actors only. The advancement coordinator owns the event checks.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../game/creator-martial43.js'),'utf8');
const martial=vm.runInThisContext('(()=>{'+source+';return CreatorMartial})()');
const actor=cls=>({id:'hero',cls,skills:[],tools:[],advances:[],picks:{},
  scores:{str:14,dex:16,wis:12,int:11,con:16,cha:9}});
const input=picks=>Object.fromEntries(Object.entries(picks).map(([key,v])=>['growth-'+key,Array.isArray(v)?v:[v]]));
const field=(row,key)=>row.fields.find(f=>f.id==='growth-'+key);
const options=(row,key)=>Object.keys(field(row,key).options);
function check(cls,level,selections={},prior={}){
  const a={...actor(cls),level:level-1,...prior},p=input(selections),before=JSON.stringify({a,p});
  const row=martial.resolve(a,level,p);
  assert.equal(JSON.stringify({a,p}),before);
  assert.deepEqual(martial.resolve(a,level,row.picks),row);
  assert.deepEqual(row.fields.map(f=>f.id),Object.keys(row.picks));
  for(const f of row.fields){
    assert(f.id.startsWith('growth-'));assert.equal(f.group,'Class');
    assert.equal(row.picks[f.id].length,f.count);
    assert.equal(new Set(row.picks[f.id]).size,f.count);
    for(const id of row.picks[f.id])assert(Object.hasOwn(f.options,id));
  }
  for(const k of ['features','actions','tools','expertise','skills','languages','innate','rituals']){
    assert.equal(new Set(row[k]).size,row[k].length,k);
  }
  return row;
}
const cases={
  barbarian:['danger-sense',{'path-of-the-berserker':'frenzy','path-of-the-totem-warrior':'spirit-seeker'}],
  fighter:['action-surge',{champion:'improved-critical','battle-master':'combat-superiority','eldritch-knight':'weapon-bond'}],
  monk:['unarmored-movement',{'way-of-the-open-hand':'open-hand-technique','way-of-shadow':'shadow-arts',
    'way-of-the-four-elements':'elemental-attunement'}],
  paladin:['divine-smite',{'oath-of-devotion':'turn-the-unholy','oath-of-the-ancients':'turn-the-faithless',
    'oath-of-vengeance':'vow-of-enmity'}],
  ranger:['spellcasting',{hunter:'hunters-prey','beast-master':'rangers-companion'}],
  rogue:['cunning-action',{thief:'fast-hands',assassin:'assassinate','arcane-trickster':'mage-hand-legerdemain'}]
};
let subclasses=0;
for(const [cls,[earned,paths]] of Object.entries(cases)){
  const second=check(cls,2,{subclass:'assassin',totem:'bear'});
  assert(second.features.includes(earned));assert.equal(second.subclass,null);
  assert(!field(second,'subclass'));assert(!field(second,'totem'));
  for(const [subclass,feature] of Object.entries(paths)){
    const next=check(cls,3,{subclass},{id:'ally',level:2,advances:[{level:2,picks:second.picks}]});
    assert.equal(next.subclass,subclass);
    assert.deepEqual(options(next,'subclass'),Object.keys(paths));
    assert(next.features.includes(feature));assert(!next.features.includes(earned));
    assert.equal(next.fightingStyle,second.fightingStyle);
    subclasses++;
  }
}
assert.equal(subclasses,16);
assert.throws(()=>martial.resolve(actor('wizard'),2,{}),/class/);
assert.throws(()=>martial.resolve(actor('constructor'),3,{}),/class/);
for(const level of [1,'2',4,2.5])assert.throws(()=>martial.resolve(actor('monk'),level,{}),/level/);
assert.throws(()=>martial.resolve({...actor('monk'),level:1},3,{}),/next level/);
assert.throws(()=>martial.resolve({...actor('fighter'),level:2},2,{}),/next level/);
const rage=check('barbarian',3,{subclass:'path-of-the-totem-warrior',totem:'wolf'});
assert.deepEqual(rage.resources.rage,{max:3,reset:'long-rest'});
assert.deepEqual(rage.rituals,['beast-sense','speak-with-animals']);
assert.deepEqual(options(rage,'totem'),['bear','eagle','wolf']);
assert(rage.features.includes('totem-wolf'));assert(!rage.casting);
assert(!field(check('barbarian',3,{totem:'wolf'}),'totem'));
const surge=check('fighter',2,{},{picks:{'class-style':['archery']}});
assert.equal(surge.fightingStyle,'archery');
assert.deepEqual(surge.resources['action-surge'],{max:1,reset:'short-rest'});
const bm=check('fighter',3,{subclass:'battle-master',maneuvers:['rally','rally','constructor','trip-attack','parry'],
  artisan:'smith'},{tools:['thieves','smith','potter']});
assert.deepEqual(bm.picks['growth-maneuvers'],['rally','trip-attack','parry']);
assert.equal(options(bm,'maneuvers').length,16);assert.equal(options(bm,'artisan').length,15);
assert(!bm.tools.includes('smith'));assert.equal(bm.tools.length,1);
assert.deepEqual(bm.resources['combat-superiority'],{max:4,reset:'short-rest'});
assert.deepEqual(bm.actions,['rally','trip-attack','parry']);
const knight=check('fighter',3,{subclass:'eldritch-knight',maneuvers:['rally'],artisan:'tinker'});
assert(!field(knight,'maneuvers'));assert(!field(knight,'artisan'));assert.equal(knight.casting,'int');
assert.equal(check('monk',2).resources.ki.max,2);
const shadow=check('monk',3,{subclass:'way-of-shadow'});
assert.deepEqual(shadow.resources.ki,{max:3,reset:'short-rest'});
assert.deepEqual(shadow.bonusCantrips,['minor-illusion']);
assert.deepEqual(shadow.kiSpells,{darkness:2,darkvision:2,'pass-without-trace':2,silence:2});
assert(shadow.actions.includes('deflect-missiles'));assert.equal(shadow.casting,null);
const element=check('monk',3,{subclass:'way-of-the-four-elements',discipline:'rush-of-the-gale-spirits'});
assert.equal(options(element,'discipline').length,7);assert(!options(element,'discipline').includes('elemental-attunement'));
assert.deepEqual(element.kiSpells,{'gust-of-wind':2});
assert.deepEqual(check('monk',3,{subclass:'way-of-the-four-elements',discipline:'water-whip'}).innate,[]);
const p=check('paladin',2,{style:'protection'});
assert.deepEqual(options(p,'style'),['defense','dueling','great-weapon-fighting','protection']);
assert(p.actions.includes('protection'));assert.equal(p.casting,'cha');assert.equal(p.resources['lay-on-hands'].max,10);
const oath=check('paladin',3,{subclass:'oath-of-vengeance',style:'defense'},{advances:[{level:2,picks:p.picks}]});
assert.equal(oath.fightingStyle,'protection');assert(!field(oath,'style'));
assert.deepEqual(oath.resources['channel-divinity'],{max:1,reset:'short-rest'});
assert.deepEqual(oath.resources['lay-on-hands'],{max:15,reset:'long-rest'});
assert(oath.actions.includes('abjure-enemy'));assert(oath.features.includes('divine-health'));
const ranger=check('ranger',2,{style:'protection'});
assert.deepEqual(options(ranger,'style'),['archery','defense','dueling','two-weapon-fighting']);
assert.equal(ranger.fightingStyle,'archery');assert.equal(ranger.casting,'wis');
const beast=check('ranger',3,{subclass:'beast-master',beast:'pteranodon',prey:'horde-breaker'});
assert(!field(beast,'prey'));assert(beast.features.includes('companion-pteranodon'));
assert.equal(options(beast,'beast').length,43);
for(const id of ['dire-wolf','tiger','swarm-of-bats','camel','giant-bat','giant-lizard','giant-owl','velociraptor'])
  assert(!options(beast,'beast').includes(id));
const hunter=check('ranger',3,{subclass:'hunter',prey:'giant-killer',beast:'wolf'});
assert(!field(hunter,'beast'));assert(hunter.actions.includes('giant-killer'));
assert.deepEqual(options(hunter,'prey'),['colossus-slayer','giant-killer','horde-breaker']);
const assassin=check('rogue',3,{subclass:'assassin'},{tools:['disguise','thieves']});
assert.deepEqual(assassin.tools,['poisoner']);assert(assassin.features.includes('sneak-attack-2d6'));
assert.deepEqual(check('rogue',3,{subclass:'assassin'}).tools,['disguise','poisoner']);
const trickster=check('rogue',3,{subclass:'arcane-trickster'});
assert.equal(trickster.casting,'int');assert.deepEqual(trickster.bonusCantrips,[]);
// Fields are snapshots. An edited option dictionary cannot add a subclass.
field(trickster,'subclass').options.hunter='Hunter';
assert.equal(check('rogue',3,{subclass:'hunter'}).subclass,'thief');
console.log('Martial growth 43 · 6 classes, 16 level-three paths, optional fields, resources and reopens passed.');
