'use strict';
// Only new source joins, award guards, and comparison outcomes. Use N28's
// earlier table for unchanged Durable and Resilient event arithmetic.
const assert=require('node:assert/strict');
const {join}=require('node:path');
const fs=require('node:fs');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const N=require('../campaign/character-build/feats/nieb-next.cjs');
const {keyOf}=require('../campaign/character-build/validate.cjs');
const prior=require('../evidence/production/spells/overnight/nieb/report.json');
const pages=require('../campaign/character-build/feats/nieb-pages.json');
const {hash}=require('../campaign/character-build/feats/nieb-sources.cjs');
const original=N.snapshot('2014'),revision=N.snapshot('nieb');
const select=(mode,snapshot,purpose='comparison')=>N.select({mode,snapshot,purpose});
assert.equal(select('restore',null).state,'legacy');
assert.equal(select('restore',{revision:'2014',digest:prior.pins['2014']}).state,'prior');
assert.equal(select('new',original).state,'held');
assert.equal(select('restore',{...revision,digest:original.digest}).state,'held');
assert.equal(select('new',revision,'campaign').state,'held');
assert.equal(select('new',null).state,'held');
const old=select('original',original).reader,updated=select('new',revision).reader;
const fromJson=x=>JSON.parse(JSON.stringify(x));
const id=s=>'feat-phb-'+s;
const current=(reader,slug)=>reader.rows.find(x=>x.id===id(slug));
const cache={};
function authority(reader,cls='fighter',actor='hero',level=1){
  const tag=cls+actor+level;
  if(!cache[tag]){
    const draft=C.house43.creator.defaults(cls);
    let a=structuredClone(C.creator2.review(draft,actor).actor);
    if(level===2)a=structuredClone(C.growth.apply(a,{level,picks:{}}));
    cache[tag]=a;
  }
  const acquisition=actor+'-comparison-'+level;
  return {actor,seat:actor,level,pin:reader.rows[0].revision,sheet:cache[tag],switches:{feats:true},acquisition,
    award:{id:acquisition,kind:'feat',actor,level,verified:true},owned:[],spent:[],approved:reader.rows.map(r=>r.source.digest)};
}
const sample=(slug,r)=>{
  const picks={},revised=r===updated;
  switch(slug){
    case 'athlete':case 'moderately-armored':case 'tavern-brawler':picks.stat=['str'];break;
    case 'dungeon-delver':if(revised)picks.stat=['wis'];break;
    case 'lightly-armored':if(!revised)picks.stat=['dex'];break;
    case 'linguist':picks.languages=['Dwarvish','Orc','Giant'];break;
    case 'martial-adept':picks.maneuvers=['trip-attack','precision-attack'];break;
    case 'medium-armor-master':case 'savage-attacker':if(revised)picks.stat=['dex'];break;
    case 'resilient':case 'observant':picks.stat=['wis'];break;
    case 'skilled':picks.training=['Medicine','Arcana','weaver'];break;
    case 'weapon-master':
      picks.stat=['dex'];if(revised)picks.style=['archery'];else picks.weapons=['longbow','shortbow','rapier','longsword'];
  }
  return picks;
};
const cases={};
const summary={pins:N.pins,prior:prior.pins,priorIndex:prior.index,pairs:[],approvedForPlay:0};
for(const r of [old,updated]){
  const ids=r.rows.map(x=>x.id);
  assert.equal(new Set(ids).size,42);assert.equal(ids.length,42);
  for(const row of r.rows){
    const slug=row.data.slug,rev=r===updated,proof=pages[slug],key=keyOf(row);
    assert.equal(row.data.section,rev?proof.active:proof.original);
    assert.equal(row.data.variant,rev?(proof.original?'rework-before-original':'single-entry'):'2014');
    const cls=['war-caster','weapon-master'].includes(slug)?'wizard':slug==='inspiring-leader'?'bard':'fighter';
    const c=authority(r,cls,rev?'ally':'hero',slug==='tough'?2:1),picks=sample(slug,r);
    const q=r.quote(key,c,picks);
    if(row.route==='held'){
      assert(!q.eligible);assert.deepEqual(q.grants,[]);
    }else{
      assert(q.eligible,slug+' '+row.revision+' '+q.reasons);
      assert(!r.evaluate(key,{...c,spent:[c.acquisition]},picks).eligible);
      assert(!r.evaluate(key,{...c,approved:[]},picks).eligible);
      const v=q.grants.at(-1).effect;
      assert.equal(v.type,'comparison');
      cases[slug]??={};
      cases[slug][row.revision]={c,key,picks,v,receipt:q.receipt};
    }
    if(rev){
      const pair=cases[slug];
      summary.pairs.push({slug,variant:row.data.variant,old:current(old,slug).source.digest,revised:row.source.digest,
        held:row.holds,projection:pair?[hash(pair['2014'].v),hash(pair.nieb.v)]:null,events:[]});
    }
  }
}
assert.equal(summary.pairs.filter(x=>x.variant==='rework-before-original').length,19);
assert.equal(Object.keys(cases).length,38);
const get=(slug,rev=true)=>cases[slug][rev?'nieb':'2014'].v;
const base=C.profile(cache.fighterally1);
assert.equal(get('alert').initiative,base.initiative+5);
assert.equal(get('mobile').speedFeet,base.speed*5+10);
assert.equal(get('durable').maxHp,base.maxHp+1);
assert.equal(get('resilient').saves.wis,4);
assert.equal(get('medium-armor-master').scores.dex,get('medium-armor-master',false).scores.dex+1);
assert.equal(get('lightly-armored').scores.str,get('lightly-armored',false).scores.str+1);
assert.equal(get('lightly-armored').scores.dex,get('lightly-armored',false).scores.dex);
assert.equal(get('martial-adept').dice,3);assert.equal(get('martial-adept',false).dice,1);
assert.equal(get('weapon-master').fightingStyle,'archery');assert.equal(get('weapon-master',false).weaponTraining.length,4);
assert.equal(get('observant').passivePerception,17);
assert.equal(get('tough').maxHp,C.profile(cache.fighterally2).maxHp+4);
assert.equal(get('dungeon-delver').darkvision,60);
assert.equal(get('actor').skills.Performance,base.skills.Performance+1+2);
assert(get('linguist').tools.includes('calligrapher'));assert(get('linguist').languages.includes('Orc'));
assert(get('skilled').tools.includes('weaver')&&get('skilled').trained.includes('Medicine'));
assert.equal(get('savage-attacker').weaponCritical,19);
assert(get('keen-mind').knowsNorth);
assert.equal(get('lucky').maxLuck,3);
assert(get('tavern-brawler').improvisedProficiency);
const query=(slug,cls,picks={},r=updated)=>r.evaluate(keyOf(current(r,slug)),authority(r,cls),picks);
assert(query('heavily-armored','barbarian').grants.at(-1).effect.armor.includes('heavy'));
assert(query('moderately-armored','bard',{stat:['dex']}).grants.at(-1).effect.armor.includes('shields'));
assert(query('medium-armor-master','bard',{stat:['dex']}).eligible);
assert(!query('medium-armor-master','bard',{},old).eligible);
for(const [slug,cls,picks] of [['skulker','paladin'],['defensive-duelist','paladin'],['grappler','wizard'],
  ['inspiring-leader','fighter'],['war-caster','fighter'],['heavy-armor-master','barbarian'],
  ['heavily-armored','wizard'],['moderately-armored','wizard',{stat:['dex']}],
  ['weapon-master','fighter',{stat:['dex'],style:['defense']}],['lightly-armored','fighter',{stat:['dex']}],
  ['savage-attacker','fighter',{stat:['con']}],['skilled','fighter',{training:['Medicine','Arcana','dice']}],
  ['linguist','fighter',{languages:['Orc','Giant','Elvish']}],['martial-adept','fighter',{maneuvers:['trip-attack','trip-attack']}]])
  assert(!query(slug,cls,picks).eligible,slug);
const {c,key,receipt,picks}=cases.durable.nieb;
const choices=updated.candidates(c);
assert.equal(choices.length,new Set(choices.map(x=>x.key.id)).size);
assert(choices.every(x=>x.key.revision==='nieb'&&cases[x.key.id.slice(9)]));
assert.equal(choices.filter(x=>x.key.id===key.id).length,1);
const cold=select('restore',fromJson(revision)).reader;
assert.deepEqual(cold.replay(fromJson(receipt),fromJson(c)).receipt,receipt);
assert(!cold.replay({...receipt,proof:'x'},c).eligible);
assert(!old.replay(receipt,c).eligible);
assert(!updated.replay(receipt,{...c,sheet:cache.fighterhero1}).eligible);
assert(!updated.evaluate({...key,revision:'2014'},c,picks).eligible);
const record={policy:{actor:'ally',level:1},feats:[{group:key.id}]};
for(const change of [{seat:'hero'},{switches:{racialFeat:true}},{award:{...c.award,kind:'racial-feat'}},
  {award:{...c.award,kind:'asi'}},{award:null},{owned:[key.id]},{record},{approved:[current(old,'durable').source.digest]},
  {spent:[c.acquisition]},{sheet:{...c.sheet,scores:{...c.sheet.scores,con:19}}}]){
  assert(!updated.replay(receipt,{...c,...change}).eligible);
}
assert(!updated.evaluate({...key,id:'feat-phb-akimbo-shooting'},c).eligible);
assert(!updated.evaluate({...key,id:'feat-xge-wood-elf-magic'},c).eligible);
function event(slug,kind,facts,expected,revision='nieb'){
  const r=revision==='nieb'?updated:old;
  const {key,c,picks}=cases[slug][revision];
  const result=r.event(key,c,picks,{kind,...facts});
  if(expected===null){assert(!result.eligible,slug+'/'+kind);assert.deepEqual(result.grants,[])}
  else assert.deepEqual(result,{eligible:true,delta:expected},slug+'/'+kind);
  summary.pairs.find(p=>p.slug===slug).events.push([revision,kind,expected===null?'deny':'delta']);
}
// Each input is a host fact, never taken from a player selection.
const yes=(...keys)=>Object.fromEntries(keys.join(' ').split(' ').map(k=>[k,true]));
const adv={advantage:true},react={reaction:1},bonus={bonus:1};
event('actor','help',{...yes('action allyAttack hears'),sees:false,distance:30},{action:1,aid:true});
event('actor','impersonate',{deceptionOrPerformance:true,mimic:true,passing:false},adv);
event('actor','imitate',{heardSeconds:60,insight:14,deception:13},{detected:true},'2014');
event('alert','surprise',{conscious:true},{surprised:false});
event('alert','attack',{unseen:true,hidden:false},null);
event('alert','attack',{unseen:true,hidden:false},{ignoreUnseenAdvantage:true},'2014');
event('athlete','stand',{prone:true,remaining:5},{feet:5});
event('athlete','jump',{runup:0},{running:true});event('athlete','jump',{runup:0},null,'2014');
event('athlete','travel',{swim:true,climb:false},{extraFeetPerFoot:0});
event('athlete','ready',{...yes('triggered usingReaction'),speed:30,moved:20},{maxFeet:10});
event('charger','dash',yes('bonus oneDirection'),{...bonus,dash:true,passAsAlly:true});
event('charger','damage',yes('charging opportunity'),{resistance:true});
const shove={charged:true,feet:10,reach:true,bonus:false,actionDash:false,straight:false};
event('charger','shove',shove,{...adv,maxPushOnSuccess:10,alsoProne:true});
event('charger','shove',{...shove,feet:9},null);
event('charger','strike',{...yes('actionDash bonus straight melee'),feet:10},{...bonus,damageBonus:5},'2014');
event('crossbow-expert','loading',yes('proficient crossbow'),{ignoreLoading:true});
event('crossbow-expert','ranged',yes('ranged closeHostile'),{ignoreCloseDisadvantage:true});
event('crossbow-expert','extra',yes('bonus attackAction oneHanded holdingHandCrossbow ammoReady'),{...bonus,handCrossbow:true});
event('defensive-duelist','parry',{...yes('reaction melee hit other finesse proficient'),ac:16,total:17,critical:false},{...react,ac:18,hit:false});
event('dual-wielder','pair',yes('distinct bothMelee oneHanded'),{acBonus:1,ignoreLight:true});
event('dual-wielder','draw-or-stow',yes('ordinary oneHanded'),{limit:2});
event('dungeon-delver','door',{nonmagical:true,feet:15,search:false},{detectPresence:true});
event('dungeon-delver','door',{nonmagical:false,feet:10,search:false},null);
event('dungeon-delver','trap-save',{trap:true},adv);
event('dungeon-delver','trap-damage',{trap:true},{resistance:true});
event('dungeon-delver','pace',{fast:true},{ignoreFastPenalty:true});
event('durable','exhaustion',{total:15},{gain:0});event('durable','exhaustion',{total:15},null,'2014');
event('grappler','attack',{grappledBySelf:false,shovedSincePreviousTurn:true},adv);
event('grappler','drag',{grappledBySelf:true},{ignoreHalfSpeed:true});
event('grappler','stop',yes('opportunity reaction grappleLegal success'),{...react,stop:true,grapple:false});
event('grappler','pin',yes('action grappledBySelf success'),{action:1,bothRestrainedUntilRelease:true},'2014');
event('great-weapon-master','extra',yes('ownTurn meleeWeapon critical dropped bonus'),{...bonus,meleeWeaponAttack:true});
event('great-weapon-master','power',yes('before melee heavy proficient'),{attack:-5,onHit:10});
event('healer','stabilize',yes('dying stabilizedWithKit'),{restore:1});
event('healer','tend',{action:true,kitUses:1,tendedSinceRest:false,face:5,hitDice:3,missing:20},{action:1,kitUses:1,healed:12,lockUntilTargetRest:true});
const damage={heavy:true,nonmagicalAttack:true,nonmagicalWeapon:false,physical:true,amount:2};
event('heavy-armor-master','damage',damage,null);
event('heavy-armor-master','damage',damage,{beforeResistance:0},'2014');
event('heavy-armor-master','damage',{...damage,nonmagicalWeapon:true},{beforeResistance:0});
event('inspiring-leader','inspire',{minutes:10,targets:6,...yes('allFriendly allPerceive allUnderstand'),farthest:30,anySpent:false},{tempHp:4,lockUntilTargetRest:true});
event('keen-mind','recall',yes('witnessed withinCalendarMonth'),{accurate:true});
event('lightly-armored','tumble',yes('light acrobatics enemySpace'),adv);
event('linguist','cipher',{taught:false,magic:false,intelligenceTotal:12},{dc:12,read:true});
event('linguist','read',{minutes:60,magical:false},{decode:true});
event('lucky','luck',{ownTest:true,incomingAttack:false,beforeResult:true,points:2,otherLuck:true,extra:20,chooseExtra:true},{spend:1,cancelled:true,replacement:null});
event('lucky','recover',{longRest:true},{points:3});
event('mage-slayer','cast',{...yes('reaction cast meleeLegal'),distance:5},{...react,meleeWeaponAttack:true});
event('mage-slayer','focus',yes('damaged concentrating'),{disadvantage:true});
event('mage-slayer','save',{castDistance:5,spell:true},adv);
event('martial-adept','recover',{short:true,long:false},{restoreFeatDice:3});
event('martial-adept','maneuver',{maneuver:'trip-attack',stat:'str',available:3,ordinaryTrigger:true,alreadyUsed:false,face:6},{remaining:2,face:6,dc:13});
event('medium-armor-master','armor',{medium:true},{dexAC:2,ignoreArmorStealth:true});
event('mobile','travel',yes('dashedThisTurn difficult'),{ignoreDifficult:true});
event('mobile','leave',{meleeAttackOnThisCreatureThisTurn:true},{avoidOpportunity:true});
event('mounted-combatant','attack',yes('mounted able melee targetSmaller unmounted'),adv);
event('mounted-combatant','redirect',{...yes('mounted able targetsRider'),targetsMount:false},{redirect:'mount'});
event('mounted-combatant','evade',{...yes('mounted able mountDexHalf'),success:false,amount:7},{damage:3});
event('mounted-combatant','save',yes('mounted able mountWis'),adv);
event('observant','read',yes('seesMouth speaking understands'),{lipRead:true});
const pole={weapon:'spear',...yes('attackAction bonus exclusive')};
event('polearm-master','strike',pole,null);
event('polearm-master','strike',pole,{...bonus,die:4,damage:'bludgeoning',sameModifier:true},'2014');
event('polearm-master','enter',{weapon:'pike',...yes('enteredReach reaction otherwiseLegal')},{mayTakeOpportunity:true});
event('savage-attacker','critical',{weapon:true,natural:19},{critical:true});
event('savage-attacker','reroll',{meleeWeapon:true,spent:false,sides:6,dice:[1,5],reroll:[2,3],chooseNew:false},{spentThisTurn:true,total:6},'2014');
event('sentinel','hit',{...yes('opportunity hit'),largeOrSmaller:false},null);
event('sentinel','leave',yes('inReach disengaged'),{ignoreDisengage:true});
event('sentinel','defend',{...yes('reaction otherTarget withinReach meleeLegal'),targetSentinel:false,feet:10},{...react,meleeWeaponAttack:true});
event('sharpshooter','ranged',yes('rangedWeapon longRange partialCover'),{ignoreLong:true,ignorePartialCover:true});
event('sharpshooter','power',yes('before ranged rangedWeapon proficient'),{attack:-5,onHit:10});
event('shield-master','shove',{...yes('shield attacked bonus'),feet:5},{...bonus,shove:true});
event('shield-master','save',{...yes('shield able soleTarget dex'),acBonus:2},{saveBonus:2});
event('shield-master','evade',yes('shield reaction dexHalf success'),{...react,damage:0});
event('skulker','hide',{lightObscurity:true},{mayHide:true});
event('skulker','bonus-hide',yes('bonus legalHide'),{...bonus,hide:true});
event('skulker','miss',{...yes('hidden missed weapon'),ranged:false},{retainHidden:true});
event('skulker','dim',yes('dim sightPerception'),{ignoreDimDisadvantage:true});
event('tavern-brawler','grapple',{...yes('ownTurn bonus hit unarmed legalGrapple'),improvised:false},{...bonus,grappleAttempt:true});
event('tavern-brawler','object',{weightHundredths:25499,sizeDifference:1,hands:2,approvedUse:true},{die:8});
event('tavern-brawler','object',{weightHundredths:25500,sizeDifference:1,hands:2,approvedUse:true},null);
event('tough','level',{newLevel:3},{extraMaxHp:2});
event('war-caster','focus',yes('damage concentrationSave'),adv);
event('war-caster','somatic',yes('handsOccupiedByWeaponOrShield somatic'),{allowSomatic:true});
event('war-caster','cast',yes('reaction hostile movement opportunity oneAction onlyTarget'),{...react,substituteSpell:true});
event('weapon-master','range',yes('thrown ranged long'),{ignoreLong:true});
event('weapon-master','range',{...yes('thrown ranged long'),hidden:true},null);
summary.totals={pairs:summary.pairs.length,previews:Object.keys(cases).length*2,events:summary.pairs.flatMap(x=>x.events).length,
 held:summary.pairs.filter(p=>p.held.length).map(x=>x.slug)};
if(process.argv.includes('--evidence'))fs.writeFileSync(join(__dirname,'../evidence/production/spells/overnight/nieb-next/comparison.json'),JSON.stringify(summary,null,2)+'\n');
console.log(summary.totals);
