// Level 1 class choices. The host checks the canonical choices before use.
// See evidence/production/death-house/classes43.md for pinned rules and limits.
// Keep this a standalone classic script shared by the phone and desktop.
const CreatorClasses=(()=>{
 'use strict';
 const words=value=>value?value.split(' '):[];
 const list=value=>value?value.split('|'):[];
 const label=id=>id.replace(/-/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
 const labels=(ids,show=label)=>Object.fromEntries(ids.map(id=>[id,show(id)]));
 const unique=ids=>[...new Set(ids)];
 const freeze=value=>{
   if(value&&typeof value==='object'&&!Object.isFrozen(value)){
     Object.values(value).forEach(freeze);Object.freeze(value);
   }
   return value;
 };
 const allSkills=list('Acrobatics|Animal Handling|Arcana|Athletics|Deception|History|Insight|Intimidation|Investigation|Medicine|Nature|Perception|Performance|Persuasion|Religion|Sleight of Hand|Stealth|Survival');
 function row(hitDie,saves,count,skills,armor,weapons,features,casting=null,cantrips=0,known=0){
   return {hitDie,saves:words(saves),count,skills:skills?list(skills):allSkills,armor:words(armor),
     weapons:words(weapons),features:words(features),casting,cantrips,known};
 }
 const light='light',medium='light medium shields',heavy='light medium heavy shields';
 const martial='simple martial',finesse='simple hand-crossbow longsword rapier shortsword',arcane='dagger dart sling quarterstaff crossbow';
 const expanded=typeof ExpandedClasses44!=='undefined';
 const catalog={
   barbarian:row(12,'str con',2,'Athletics|Intimidation|Animal Handling|Nature|Perception|Survival',medium,martial,'rage unarmored-defense'),
   bard:row(8,'dex cha',3,null,light,finesse,'spellcasting bardic-inspiration','cha',2,4),
   cleric:row(8,'wis cha',2,'Insight|Medicine|History|Persuasion|Religion',medium,'simple','spellcasting divine-domain','wis',3),
   druid:row(8,'int wis',2,'Nature|Survival|Arcana|Animal Handling|Insight|Medicine|Perception|Religion',medium,'club dagger dart javelin mace quarterstaff scimitar sickle sling spear','druidic spellcasting','wis',2),
   fighter:row(10,'str con',2,'Athletics|Intimidation|Acrobatics|Animal Handling|History|Insight|Perception|Survival',heavy,martial,'fighting-style second-wind'),
   monk:row(8,'str dex',2,'Acrobatics|Stealth|Athletics|History|Insight|Religion','','simple shortsword','unarmored-defense martial-arts'),
   paladin:row(10,'wis cha',2,'Athletics|Persuasion|Insight|Intimidation|Medicine|Religion',heavy,martial,'divine-sense lay-on-hands'),
   ranger:row(10,'str dex',3,'Stealth|Survival|Perception|Animal Handling|Athletics|Insight|Investigation|Nature',medium,martial,'favored-enemy natural-explorer'),
   rogue:row(8,'dex int',4,'Stealth|Acrobatics|Investigation|Sleight of Hand|Athletics|Deception|Insight|Intimidation|Perception|Performance|Persuasion',light,finesse,'expertise sneak-attack thieves-cant'),
   sorcerer:row(6,'con cha',2,'Arcana|Persuasion|Deception|Insight|Intimidation|Religion','',arcane,'spellcasting sorcerous-origin','cha',4,2),
   warlock:row(8,'wis cha',2,'Arcana|Deception|History|Intimidation|Investigation|Nature|Religion',light,'simple','otherworldly-patron pact-magic','cha',2,2),
   ...(expanded?{
     tarocchi:row(8,'wis cha',2,'Arcana|Deception|History|Insight|Intimidation|Investigation|Performance|Persuasion|Sleight of Hand',light,'simple','card-shark force-a-card','cha',4,2),
     pugilist:Pugilist44.catalog
   }:{}),
   wizard:row(6,'int wis',2,'Insight|Investigation|Arcana|History|Medicine|Religion','',arcane,'spellcasting arcane-recovery','int',3)
 };
 const classes=labels(Object.keys(catalog));
 const styles=labels(words('defense archery dueling great-weapon-fighting protection two-weapon-fighting'));
 const instruments={...labels(words('bagpipes drum dulcimer flute lute lyre horn shawm viol')),panflute:'Pan flute'};
 const artisans=labels(words('alchemist brewer calligrapher carpenter cartographer cobbler cook glassblower jeweler leatherworker mason painter potter smith tinker weaver woodcarver'),
   k=>label(k)+'’s '+(['alchemist','brewer','painter'].includes(k)?'supplies':k==='cook'?'utensils':'tools'));
 const exclude=(options,blocked)=>Object.fromEntries(Object.entries(options).filter(([id])=>!blocked.includes(id)));
 // Class membership and ritual flags from the 2014 handbook, chapters 3 and 11.
 // No spell descriptions, executable effects or campaign information in the catalog.
 const arcaneCantrips=words('fire-bolt light ray-of-frost acid-splash blade-ward chill-touch dancing-lights friends mage-hand mending message minor-illusion poison-spray prestidigitation shocking-grasp true-strike');
 const arcaneSpells=words('magic-missile shield feather-fall detect-magic burning-hands charm-person chromatic-orb color-spray comprehend-languages disguise-self expeditious-retreat false-life fog-cloud jump mage-armor ray-of-sickness silent-image sleep thunderwave witch-bolt');
 const cantrips={
   ...(expanded?{tarocchi:ExpandedClasses44.spells[0]}:{}),
   bard:words('vicious-mockery mage-hand blade-ward dancing-lights friends light mending message minor-illusion prestidigitation true-strike'),
   cleric:words('sacred-flame guidance spare-the-dying light mending resistance thaumaturgy'),
   druid:words('produce-flame guidance druidcraft mending poison-spray resistance shillelagh thorn-whip'),
   sorcerer:arcaneCantrips,
   warlock:words('eldritch-blast minor-illusion blade-ward chill-touch friends mage-hand poison-spray prestidigitation true-strike'),
   wizard:arcaneCantrips
 };
 // 2014 expansion cantrips with an approved House tactical route.
 // Append only, preserving the first choices and the class of each grant.
 const moreCantrips={
   cleric:['word-of-radiance','toll-the-dead'],
   druid:['primal-savagery','frostbite','gust'],
   sorcerer:['frostbite','gust','sword-burst'],
   warlock:['frostbite','sword-burst','toll-the-dead'],
   wizard:['frostbite','gust','sword-burst','toll-the-dead']
 };
 for(const [cls,added] of Object.entries(moreCantrips))cantrips[cls]=unique([...cantrips[cls],...added]);
 const spells={
   ...(expanded?{tarocchi:ExpandedClasses44.spells[1]}:{}),
   bard:words('healing-word dissonant-whispers faerie-fire sleep animal-friendship bane charm-person comprehend-languages cure-wounds detect-magic disguise-self feather-fall heroism identify illusory-script longstrider silent-image speak-with-animals tashas-hideous-laughter thunderwave unseen-servant'),
   cleric:words('guiding-bolt healing-word bless inflict-wounds shield-of-faith bane command create-or-destroy-water cure-wounds detect-evil-and-good detect-magic detect-poison-and-disease protection-from-evil-and-good purify-food-and-drink sanctuary ceremony'),
   druid:words('entangle healing-word faerie-fire cure-wounds animal-friendship charm-person create-or-destroy-water detect-magic detect-poison-and-disease fog-cloud goodberry jump longstrider purify-food-and-drink speak-with-animals thunderwave'),
   sorcerer:arcaneSpells,
   warlock:words('hex armor-of-agathys arms-of-hadar charm-person comprehend-languages expeditious-retreat hellish-rebuke illusory-script protection-from-evil-and-good unseen-servant witch-bolt'),
   wizard:[...arcaneSpells.slice(0,4),'identify','unseen-servant',...arcaneSpells.slice(4),
     ...words('alarm find-familiar grease illusory-script longstrider protection-from-evil-and-good tashas-hideous-laughter tensers-floating-disk')]
 };
 // AI 76. Only Wizards. Keep existing initial book order.
 spells.wizard.push('jims-magic-missile');
 // XGE choices are appended so existing default books and known spells stay stable.
 for(const cls of ['druid','sorcerer','wizard'])spells[cls]=[...spells[cls],'ice-knife','absorb-elements'];
 for(const cls of ['sorcerer','warlock','wizard'])cantrips[cls]=[...cantrips[cls],'lightning-lure'];
 spells.sorcerer=[...spells.sorcerer,'chaos-bolt'];
 // IDRotF 318, TCE 115. Append only. Keep earlier book and known defaults.
 spells.wizard=[...spells.wizard,'frost-fingers','tashas-caustic-brew'];
 spells.sorcerer=[...spells.sorcerer,'tashas-caustic-brew'];
 for(const cls of ['bard','sorcerer','wizard'])spells[cls]=[...spells[cls],'silvery-barbs'];
 // Preserve ordering and defaults. Use the same pools for derived choices.
 for(const [id,list] of Object.entries({
   thunderclap:'bard druid sorcerer warlock wizard',
   infestation:'druid sorcerer warlock wizard',
   'control-flames':'druid sorcerer wizard',
   'booming-blade':'sorcerer warlock wizard',
   'green-flame-blade':'sorcerer warlock wizard',
   'mind-sliver':'sorcerer warlock wizard'
 }))for(const cls of words(list))cantrips[cls]=unique([...cantrips[cls],id]);
 const ritualSpells=words('alarm comprehend-languages detect-magic detect-poison-and-disease find-familiar identify illusory-script purify-food-and-drink speak-with-animals tensers-floating-disk unseen-servant');
 const spellName=id=>label(id).replace(/\b(Of|Or|And|From|The)\b/g,x=>x.toLowerCase()).replace(/^Tashas /,'Tasha’s ').replace(/^Tensers /,'Tenser’s ');
 const domains={
   life:['bless','cure-wounds'],knowledge:['command','identify'],light:['burning-hands','faerie-fire'],
   nature:['animal-friendship','speak-with-animals'],tempest:['fog-cloud','thunderwave'],
   trickery:['charm-person','disguise-self'],war:['divine-favor','shield-of-faith']
 };
 const domainFeatures={life:'disciple-of-life',knowledge:'blessings-of-knowledge',light:'warding-flare',
   nature:'acolyte-of-nature',tempest:'wrath-of-the-storm',trickery:'blessing-of-the-trickster',war:'war-priest'};
 const patrons={fiend:['burning-hands','command'],archfey:['faerie-fire','sleep'],
   'great-old-one':['dissonant-whispers','tashas-hideous-laughter']};
 const patronFeatures={fiend:'dark-ones-blessing',archfey:'fey-presence','great-old-one':'awakened-mind'};
 const dragons={black:'acid',blue:'lightning',brass:'fire',bronze:'lightning',copper:'acid',
   gold:'fire',green:'poison',red:'fire',silver:'cold',white:'cold'};
 const languageNames=labels(words('Dwarvish Elvish Giant Gnomish Goblin Halfling Orc'));
 // This is a bounded menu of attested tongues, never a guess about an
 // encountered creature's language. The two humanoids grant one choice.
 const enemyLanguages={
   aberrations:['Deep Speech'],beasts:['Giant Eagle','Giant Elk','Giant Owl'],celestials:['Celestial'],
   constructs:['Modron'],dragons:['Draconic'],elementals:['Primordial'],fey:['Elvish','Sylvan'],
   fiends:['Abyssal','Infernal'],giants:['Giant'],monstrosities:['Sphinx','Abyssal'],oozes:[],
   plants:['Elvish','Sylvan'],undead:['Common','Elvish','Dwarvish','Draconic','Orc','Giant'],
   humanoids:[]
 };
 const humanoids={gnoll:'Gnoll',orc:'Orc',goblin:'Goblin',bugbear:'Goblin',hobgoblin:'Goblin',kobold:'Draconic',
   'lizardfolk':'Draconic',human:'Common',elf:'Elvish',dwarf:'Dwarvish',halfling:'Halfling',
   gnome:'Gnomish',dragonborn:'Draconic','half-elf':'Elvish','half-orc':'Orc',tiefling:'Infernal'};
 const terrains=labels(words('arctic coast desert forest grassland mountain swamp underdark'));
 function resolve(draft,origin){
   const {cls}=draft,picks=draft.picks??{};
   if(typeof cls!=='string'||!Object.hasOwn(catalog,cls))throw Error('Choose a supported class.');
   const base=catalog[cls],prior=origin.skills||[],tools=origin.tools||[],languages=origin.languages||[];
   const mod=key=>Math.floor((origin.scores[key]-10)/2);
   const result={fields:[],picks:{},skills:[],expertise:[],tools:[],languages:[],traits:[],cantrips:[],
     learned:[],prepared:[],features:[...base.features],hitDie:base.hitDie,saves:[...base.saves],casting:base.casting,
     slots:[base.casting?cls==='warlock'?1:2:0,0,0],subclass:null,fightingStyle:null,
     armor:[...base.armor],weapons:[...base.weapons],resources:{},actions:[],effects:[],
     book:[],alwaysPrepared:[],rituals:[],expanded:[],bonusCantrips:[],
     slotReset:base.casting?cls==='warlock'?'short-rest':'long-rest':null};
   const pick=(suffix,title,options,count=1,group='Class')=>{
     const id='class-'+suffix;
     const values=Array.isArray(picks[id])?picks[id]:[];
     const kept=unique([...values.filter(v=>typeof v==='string'&&Object.hasOwn(options,v)),...Object.keys(options)]).slice(0,count);
     if(kept.length!==count)throw Error('Insufficient options for '+id+'.');
     result.fields.push({id,label:title,options:{...options},count,group});
     result.picks[id]=kept;
     return kept.slice();
   };
   const one=(...args)=>pick(...args)[0];
   const resource=(id,max,reset)=>{result.resources[id]={max,reset}};
   const selectLanguage=(name,options,n=1)=>{
     const available=exclude(options,languages);
     if(Object.keys(available).length)result.languages.push(...pick('languages',name,available,n));
   };
   const subclass=(name,options)=>{
     result.subclass=one('subclass',name,options);
     return result.subclass;
   };
   const eligible=base.skills.filter(s=>!prior.includes(s));
   const count=Math.min(eligible.length,base.count);
   if(count)result.skills=pick('skills','Class skills',labels(eligible,x=>x),count);
   // A background collision may consume the last eligible class choice.
   // Spend only the missing grant on a different skill of the same kind.
   if(count<base.count)result.skills.push(...pick('replacement','Overlapping training',
     exclude(labels(allSkills,x=>x),[...prior,...eligible]),base.count-count));
   switch(cls){
     case 'tarocchi':
       result.casting=one('casting','Card magic',{cha:'Charisma',int:'Intelligence'});
       result.saves=['wis',result.casting];
       result.slots=[0,0,0];result.slotReset=null;
       result.tools=tools.includes('cards')?
         pick('tools','Overlapping playing card training',exclude(CreatorOrigins.toolOptions,tools)):['cards'];
       result.actions.push('draw-cards','force-a-card','discard-card');
       break;
     case 'pugilist':Pugilist44.levelOne(result,origin,pick);break;
     case 'barbarian':
       resource('rage',2,'long-rest');result.actions.push('rage','end-rage');break;
     case 'bard':
       result.tools=pick('tools','Instruments',exclude(instruments,tools),3);
       resource('bardic-inspiration',Math.max(1,mod('cha')),'long-rest');
       result.actions.push('bardic-inspiration');break;
     case 'cleric': {
       const domain=subclass('Divine domain',labels(Object.keys(domains)));
       result.alwaysPrepared=domains[domain].slice();
       const feature=domainFeatures[domain];
       result.features.push('domain-'+domain,feature);
       if(['life','nature','tempest','war'].includes(domain))result.armor.push('heavy');
       if(['tempest','war'].includes(domain))result.weapons.push('martial');
       if(['tempest','light','war'].includes(domain)){
         resource(feature,Math.max(1,mod('wis')),'long-rest');result.actions.push(feature);
       }
       if(domain==='trickery')result.actions.push(feature);
       if(domain==='light'&&!origin.spells?.includes('light'))result.bonusCantrips.push('light');
       if(domain==='knowledge'){
         const knowledge=list('Arcana|History|Nature|Religion');
         // The two cleric grants must be distinct. An overlap with the
         // earlier background can move ordinary training, never Expertise.
         const options=exclude(labels(knowledge,x=>x),result.skills);
         result.expertise=pick('knowledge','Blessings of Knowledge',options,2);
         const extra=result.expertise.filter(s=>!prior.includes(s));
         result.skills.push(...extra);
         if(extra.length<2)result.skills.push(...pick('knowledge-replacement','Overlapping training',
           exclude(labels(allSkills,x=>x),[...prior,...result.skills]),2-extra.length));
         selectLanguage('Languages of knowledge',languageNames,2);
       }
       if(domain==='nature'){
         const options=exclude(labels(['Animal Handling','Nature','Survival'],x=>x),prior);
         result.skills.push(Object.keys(options).length?one('nature-skill','Acolyte of Nature',options):
           one('nature-replacement','Overlapping training',exclude(labels(allSkills,x=>x),[...prior,...result.skills])));
         result.bonusCantrips=pick('nature-cantrip','Druid cantrip',labels(cantrips.druid,spellName));
       }
       break;
     }
     case 'druid':
       result.tools.push('herbalism');result.languages.push('Druidic');break;
     case 'fighter':
       result.fightingStyle=one('style','Fighting style',styles);
       result.features.push('style-'+result.fightingStyle);
       resource('second-wind',1,'short-rest');result.actions.push('second-wind');
       if(result.fightingStyle==='protection')result.actions.push('protection');
       break;
     case 'monk':
       result.tools=pick('tools','Artisan’s tools or instrument',exclude({...artisans,...instruments},tools));
       result.actions.push('martial-arts');break;
     case 'paladin':
       resource('divine-sense',Math.max(0,1+mod('cha')),'long-rest');
       resource('lay-on-hands',5,'long-rest');
       if(result.resources['divine-sense'].max)result.actions.push('divine-sense');
       result.actions.push('lay-on-hands');break;
     case 'ranger':{
       const kind=one('enemy','Favored enemy',{...labels(Object.keys(enemyLanguages)),humanoids:'Two humanoid races'});
       const races=kind==='humanoids'?pick('humanoids','Humanoid races',labels(Object.keys(humanoids)),2):[];
       const choices=races.length?races.map(id=>humanoids[id]):enemyLanguages[kind];
       selectLanguage('Favored enemy language',labels(choices,x=>x));
       const terrain=one('terrain','Favored terrain',terrains);
       result.favoredEnemy={kind,races};result.terrain=terrain;
       result.traits.push('Favored terrain · '+terrains[terrain],'Favored enemy · '+(races.length?races.map(label).join(', '):label(kind)));
       break;
     }
     case 'rogue':
       result.tools.push('thieves');result.languages.push('Thieves’ Cant');
       result.expertise=pick('expertise','Expertise',{...labels([...result.skills,...prior],x=>x),thieves:'Thieves’ tools'},2);
       result.actions.push('sneak-attack');break;
     case 'sorcerer':{
       const type=subclass('Sorcerous origin',{'draconic-bloodline':'Draconic Bloodline','wild-magic':'Wild Magic'});
       result.features.push(type);
       if(type==='draconic-bloodline'){
         const kind=one('dragon','Dragon ancestor',labels(Object.keys(dragons),id=>label(id)+' · '+dragons[id]));
         result.ancestor={kind,damage:dragons[kind]};
         result.hpPerLevel=1;
         if(!languages.includes('Draconic'))result.languages.push('Draconic');
         result.features.push('dragon-ancestor','draconic-resilience');
         result.traits.push('Dragon ancestor · '+label(kind));
       }else{
         result.features.push('wild-magic-surge','tides-of-chaos');
         resource('tides-of-chaos',1,'long-rest');result.actions.push('tides-of-chaos');
       }
       break;
     }
     case 'warlock':{
       const patron=subclass('Otherworldly patron',labels(Object.keys(patrons)));
       result.features.push('patron-'+patron,patronFeatures[patron]);
       result.expanded=patrons[patron].slice();
       if(patron==='archfey')resource('fey-presence',1,'short-rest');
       if(patron!=='fiend')result.actions.push(patronFeatures[patron]);
       break;
     }
     case 'wizard':
       resource('arcane-recovery',1,'day');result.actions.push('arcane-recovery');break;
     default:throw Error('Unrecognized class.');
   }
   if(base.casting){
     const spellsPick=(id,name,ids,n)=>pick(id,name,labels(ids,spellName),n,'Spells');
     const allowed=cantrips[cls].filter(id=>!result.bonusCantrips.includes(id));
     result.cantrips=[...spellsPick('cantrips','Cantrips',allowed,base.cantrips),...result.bonusCantrips];
     if(base.known){
       result.learned=spellsPick('known','Spells known',[...spells[cls],...result.expanded],base.known);
       result.prepared=result.learned.slice();
     }else{
       const n=Math.max(1,1+mod(base.casting));
       if(cls==='wizard')result.book=spellsPick('book','Spells in your spellbook',spells.wizard,6);
       const pool=cls==='wizard'?result.book:spells[cls];
       const chosen=spellsPick('prepared','Prepared spells',pool.filter(id=>!result.alwaysPrepared.includes(id)),n);
       result.prepared=[...chosen,...result.alwaysPrepared];
       result.learned=cls==='wizard'?result.book.slice():unique([...pool,...result.alwaysPrepared]);
     }
     if(['bard','cleric','druid','wizard'].includes(cls)){
       const source=cls==='wizard'?result.book:result.prepared;
       result.rituals=source.filter(id=>ritualSpells.includes(id)||cls==='cleric'&&id==='ceremony');
     }
     result.actions.push(...result.cantrips,...result.prepared,...result.rituals.map(id=>'ritual-'+id));
   }
   const featureName=id=>({'thieves-cant':'Thieves’ Cant','dark-ones-blessing':'Dark One’s Blessing',
     'style-two-weapon-fighting':'Fighting Style · Two-Weapon Fighting'})[id]||
     (id.startsWith('style-')?'Fighting Style · '+label(id.slice(6)):label(id));
   result.traits.push(...result.features.map(featureName));
   result.effects=unique([...result.features,...result.actions]);
   return result;
 }
 function inspect(draft,origin){
   const result=resolve(draft,origin),picks=draft.picks||{},errors=[];
   for(const f of result.fields){
     const v=picks[f.id];
     if(!Array.isArray(v)||v.length!==f.count||Object.keys(v).length!==f.count||!result.picks[f.id].every((id,i)=>v[i]===id))
       errors.push({field:f.id,message:'Choose '+f.count+' eligible, distinct values.'});
   }
   for(const id of Object.keys(picks))if(id.startsWith('class-')&&!Object.hasOwn(result.picks,id))
     errors.push({field:id,message:'This choice is unavailable for this class.'});
   return {valid:errors.length===0,errors,result};
 }
 return freeze({classes,catalog,cantrips,spells,ritualSpells,domains,patrons,dragons,enemyLanguages,humanoids,terrains,resolve,inspect});
})();
