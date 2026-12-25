'use strict';
// No campaign. Start from the real editor's public class defaults, then
// check the combined class and spell prompts with disposable actor copies.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {Characters:{creator2:K},Area}=require('../campaign/game-runtime.cjs');
const src=['creator-origins','creator-classes','creator-caster43','creator-spells43'].map(name=>
  fs.readFileSync(path.join(__dirname,'../game',name+'.js'),'utf8')).join('\n;');
const [C,S]=vm.runInThisContext('(()=>{'+src+'\n;return [CreatorCasters,CreatorGrowthSpells]})()');
const field=(r,key)=>r.fields.find(f=>f.id==='growth-'+key);
const options=(r,key)=>Object.keys(field(r,key).options);
const request=p=>Object.fromEntries(Object.entries(p).map(([key,v])=>['growth-'+key,Array.isArray(v)?v:[v]]));
function start(cls,changes={}){
  const d=K.defaults(cls);
  Object.assign(d.picks,changes);
  const {actor,profile}=K.review(K.adjust(d));
  return {...actor,subclass:profile.subclass,tools:profile.tools,trained:profile.trained,advances:[]};
}
let checks=0;
function check(a,selections={}){
  const input=request(selections),level=a.level+1;
  const result=C.resolve(Area.freeze(a),level,Area.freeze(input));
  const spells=S.resolve(a,level,result.subclass,{...input,...result.picks});
  const picks={...result.picks,...spells.picks};
  assert.deepEqual(C.resolve(a,level,picks),result);
  assert.deepEqual(S.resolve(a,level,result.subclass,picks),spells);
  assert.equal(result.casting,spells.casting);
  assert.deepEqual(result.actions,[]);
  assert.deepEqual(result.fields.map(f=>f.id),Object.keys(result.picks));
  for(const f of result.fields){
    const chosen=result.picks[f.id];
    assert.ok(f.id.startsWith('growth-')&&f.group==='Class');
    assert.equal(chosen.length,f.count);
    assert.equal(new Set(chosen).size,f.count);
    assert.ok(chosen.every(id=>Object.hasOwn(f.options,id)));
  }
  assert.ok(result.skills.every(skill=>!a.trained.includes(skill)));
  assert.ok(result.removedSkills.every(skill=>a.trained.includes(skill)));
  assert.equal(new Set(result.features).size,result.features.length);
  const actor={...a,level,subclass:result.subclass,trained:[...a.trained,...result.skills],
    learned:spells.learned,prepared:spells.prepared,cantrips:spells.cantrips,
    advances:[...a.advances,{level,picks}]};
  checks++;
  return {...result,actor,spells};
}
const bard=check(start('bard'));
assert.deepEqual(bard.features,['jack-of-all-trades','song-of-rest']);
const lore=check(bard.actor,{subclass:'college-of-lore'});
assert.equal(lore.skills.length,3);
assert.equal(options(lore,'skills').length,18-bard.actor.trained.length);
const expert=check(bard.actor,{subclass:'college-of-lore',expertise:lore.skills.slice(0,2)});
assert.deepEqual(expert.expertise,lore.skills.slice(0,2));
const valor=check(bard.actor,{subclass:'college-of-valor',expertise:['Untrained','Untrained']});
assert.ok(valor.features.includes('combat-inspiration')&&valor.features.includes('martial-weapons'));
assert.equal(valor.skills.length,0);
assert.equal(valor.expertise.length,2);
assert.ok(valor.expertise.every(id=>bard.actor.trained.includes(id)));
for(const [domain,power] of Object.entries({life:'preserve-life',knowledge:'knowledge-of-the-ages',
  light:'radiance-of-the-dawn',nature:'charm-animals-and-plants',tempest:'destructive-wrath',
  trickery:'invoke-duplicity',war:'guided-strike'})){
  const cleric=check(start('cleric',{'class-subclass':[domain]}));
  assert.ok(cleric.features.includes(power)&&cleric.features.includes('turn-undead'));
  assert.deepEqual(cleric.resources,{'channel-divinity':{max:1,reset:'short-rest'}});
  const third=check(cleric.actor,{subclass:'change-domain'});
  assert.equal(third.subclass,domain);
  assert.deepEqual(third.resources,{});
  assert.equal(third.spells.alwaysPrepared.length,4);
}
const land=check(start('druid'),{subclass:'circle-of-the-land'});
assert.deepEqual(land.resources,{'wild-shape':{max:2,reset:'short-rest'},'natural-recovery':{max:1,reset:'long-rest'}});
assert.equal(land.spells.bonusCantrips.length,1);
const coast=check(land.actor,{land:'coast'});
assert.equal(options(coast,'land').length,8);
assert.deepEqual(coast.spells.alwaysPrepared,['mirror-image','misty-step']);
const moon=check(start('druid'),{subclass:'circle-of-the-moon'});
assert.ok(moon.features.includes('combat-wild-shape')&&moon.features.includes('circle-forms'));
assert.deepEqual(moon.resources,{'wild-shape':{max:2,reset:'short-rest'}});
assert.deepEqual(check(moon.actor,{land:'forest'}).picks,{});
for(const type of ['draconic-bloodline','wild-magic']){
  const second=check(start('sorcerer',{'class-subclass':[type]}));
  assert.equal(second.resources['sorcery-points'].max,2);
  const third=check(second.actor,{metamagic:['quickened-spell','quickened-spell','bogus','subtle-spell']});
  assert.equal(options(third,'metamagic').length,8);
  assert.deepEqual(third.picks['growth-metamagic'],['quickened-spell','subtle-spell']);
  assert.deepEqual(third.resources['sorcery-points'],{max:3,reset:'long-rest'});
}
for(const [school,power] of Object.entries({abjuration:'arcane-ward',conjuration:'minor-conjuration',
  divination:'portent',enchantment:'hypnotic-gaze',evocation:'sculpt-spells',illusion:'improved-minor-illusion',
  necromancy:'grim-harvest',transmutation:'minor-alchemy'})){
  const wizard=check(start('wizard'),{subclass:'school-of-'+school});
  assert.equal(options(wizard,'subclass').length,8);
  assert.ok(wizard.features.includes(school+'-savant')&&wizard.features.includes(power));
  if(power==='portent')assert.deepEqual(wizard.resources.portent,{max:2,reset:'long-rest'});
  if(power==='arcane-ward')assert.equal(wizard.resources['arcane-ward'].max,1);
  assert.equal(wizard.spells.cantrips.length,school==='illusion'?4:3);
  const third=check(wizard.actor);
  assert.deepEqual(third.features,[]);
  assert.equal(third.subclass,wizard.subclass);
}

const picks=['beguiling-influence','thief-of-five-fates'];
const warlock=check(start('warlock'),{invocations:picks});
assert.equal(options(warlock,'invocations').length,14);
assert.deepEqual(warlock.skills,['Persuasion']); // Deception already comes from Charlatan.
assert.deepEqual(warlock.resources['thief-of-five-fates'],{max:1,reset:'long-rest'});
for(const boon of ['blade','chain','tome']){
  const kept=check(warlock.actor,{boon});
  const ids=options(kept,'invocations');
  assert.equal(ids.length,boon==='blade'?14:15);
  assert.equal(ids.includes('voice-of-the-chain-master'),boon==='chain');
  assert.equal(ids.includes('book-of-ancient-secrets'),boon==='tome');
  assert.ok(!ids.includes('thirsting-blade')&&!ids.includes('one-with-shadows'));
  assert.deepEqual(kept.invocations,picks);
  assert.deepEqual(kept.skills,[]);
  assert.deepEqual(kept.resources,{});
  for(const at of [0,1])for(const next of ids.filter(x=>!picks.includes(x))){
    const invocations=picks.slice();invocations[at]=next;
    const changed=check(warlock.actor,{boon,invocations});
    assert.deepEqual(changed.invocations,invocations);
    assert.deepEqual(changed.removedFeatures,[picks[at]]);
    assert.deepEqual(changed.removedSkills,at===0?['Persuasion']:[]);
    assert.deepEqual(changed.removedResources,at===1?['thief-of-five-fates']:[]);
    if(next==='book-of-ancient-secrets')assert.ok(field(changed.spells,'spell-rituals'));
  }
  const invalid=check(warlock.actor,{boon,invocations:['armor-of-shadows','eldritch-sight']});
  assert.ok(invalid.invocations.some(x=>picks.includes(x)));
}
const plain=check(start('warlock',{'class-cantrips':['mage-hand','friends']}),{invocations:['agonizing-blast','repelling-blast']});
assert.equal(options(plain,'invocations').length,11);
assert.ok(!plain.invocations.some(id=>id.includes('blast')));
const book=check(plain.actor,{boon:'tome','spell-bonus-cantrips':['eldritch-blast','light','guidance'],
  invocations:[plain.invocations[0],'agonizing-blast']});
assert.ok(book.invocations.includes('agonizing-blast')&&book.spells.bonusCantrips.includes('eldritch-blast'));
assert.throws(()=>C.resolve({...warlock.actor,advances:[]},3));
assert.throws(()=>C.resolve(start('monk'),2));
assert.throws(()=>C.resolve(start('bard'),3));
assert.throws(()=>C.resolve(start('wizard'),4));
console.log('PASS',checks,'combined caster and spell round trips, six classes, 7 domains, 8 schools, 2 colleges, 2 circles, metamagic, pact prerequisites and single invocation swaps.');
