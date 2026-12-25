// 2014 PHB chapters 2, 4 and 5. Edition 2 only. Resolve a draft to canonical
// choices and independent grants. The caller validates the score method and
// compares the returned picks to the submitted values before accepting a build.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/races
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/personality-and-background
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/equipment
// https://media.wizards.com/2015/downloads/dnd/DnD_SpellLists_1.0.pdf
const CreatorOrigins=(()=>{
  'use strict';
  const labels=names=>Object.fromEntries(names.map(s=>[s,s]));
  const races=Object.freeze(labels(['Human','Dwarf','Elf','Halfling','Dragonborn',
    'Gnome','Half-Elf','Half-Orc','Tiefling']));
  const abilities={str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'};
  const skills=labels(['Acrobatics','Animal Handling','Arcana','Athletics','Deception','History',
    'Insight','Intimidation','Investigation','Medicine','Nature','Perception','Performance',
    'Persuasion','Religion','Sleight of Hand','Stealth','Survival']);
  const languages=labels(['Dwarvish','Elvish','Giant','Gnomish','Goblin','Halfling','Orc']);
  const artisan={
    alchemist:['Alchemist’s supplies',8],brewer:['Brewer’s supplies',9],
    calligrapher:['Calligrapher’s supplies',5],carpenter:['Carpenter’s tools',6],
    cartographer:['Cartographer’s tools',6],cobbler:['Cobbler’s tools',5],cook:['Cook’s utensils',8],
    glassblower:['Glassblower’s tools',5],jeweler:['Jeweler’s tools',2],leatherworker:['Leatherworker’s tools',5],
    mason:['Mason’s tools',8],painter:['Painter’s supplies',5],potter:['Potter’s tools',3],
    smith:['Smith’s tools',8],tinker:['Tinker’s tools',10],weaver:['Weaver’s tools',5],
    woodcarver:['Woodcarver’s tools',5]
  };
  const instruments={bagpipes:['Bagpipes',6],drum:['Drum',3],dulcimer:['Dulcimer',10],flute:['Flute',1],
    lute:['Lute',2],lyre:['Lyre',2],horn:['Horn',2],panflute:['Pan flute',2],shawm:['Shawm',1],viol:['Viol',1]};
  const gaming={dice:'Dice set',dragonchess:'Dragonchess set',cards:'Playing cards',ante:'Three-Dragon Ante set'};
  const display=table=>Object.fromEntries(Object.entries(table).map(([id,item])=>[id,item[0]]));
  const craft=display(artisan),music=display(instruments);
  const toolOptions=Object.freeze({...craft,...music,...gaming,disguise:'Disguise kit',forgery:'Forgery kit',
    herbalism:'Herbalism kit',navigator:'Navigator’s tools',poisoner:'Poisoner’s kit',thieves:'Thieves’ tools',
    land:'Land vehicles',water:'Water vehicles'});
  const cantrips=Object.fromEntries(('acid-splash blade-ward chill-touch dancing-lights fire-bolt friends light '+
    'mage-hand mending message minor-illusion poison-spray prestidigitation ray-of-frost shocking-grasp true-strike')
    .split(' ').map(id=>[id,id.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase())]));
  const dragons={Black:'acid',Blue:'lightning',Brass:'fire',Bronze:'lightning',Copper:'acid',
    Gold:'fire',Green:'poison',Red:'fire',Silver:'cold',White:'cold'};
  // Feature, skills, fixed tools, language count and money in the background bundle.
  const catalog={
    Acolyte:['Shelter of the Faithful',['Insight','Religion'],[],2,15],
    Charlatan:['False Identity',['Deception','Sleight of Hand'],['disguise','forgery'],0,15],
    Criminal:['Criminal Contact',['Deception','Stealth'],['thieves'],0,15],
    Entertainer:['By Popular Demand',['Acrobatics','Performance'],['disguise'],0,15],
    FolkHero:['Rustic Hospitality',['Animal Handling','Survival'],['land'],0,10],
    GuildArtisan:['Guild Membership',['Insight','Persuasion'],[],1,15],
    Hermit:['Discovery',['Medicine','Religion'],['herbalism'],1,5],
    Noble:['Position of Privilege',['History','Persuasion'],[],1,25],
    Outlander:['Wanderer',['Athletics','Survival'],[],1,10],
    Sage:['Researcher',['Arcana','History'],[],2,10],
    Sailor:['Ship’s Passage',['Athletics','Perception'],['navigator','water'],0,10],
    Soldier:['Military Rank',['Athletics','Intimidation'],['land'],0,10],
    Urchin:['City Secrets',['Sleight of Hand','Stealth'],['disguise','thieves'],0,10]
  };
  const backgrounds=Object.freeze({...labels(Object.keys(catalog)),FolkHero:'Folk Hero',GuildArtisan:'Guild Artisan'});
  const variants={Criminal:'Spy',Entertainer:'Gladiator',GuildArtisan:'GuildMerchant',Noble:'Knight',Sailor:'Pirate'};
  const features=Object.fromEntries(Object.entries(catalog).map(([id,row])=>[id,row[0]]));
  Object.assign(features,{Knight:'Retainers',Pirate:'Bad Reputation'});
  const usable=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
  const without=(options,ids)=>Object.fromEntries(Object.entries(options).filter(([k])=>!ids.has(k)));
  const item=(name,weight=0,quantity=1)=>({name,weight,quantity});

  function resolve(draft,opts={}){
    const race=draft?.origin,bg=draft?.background;
    if(!usable(races,race)||!usable(backgrounds,bg))throw Error('Choose a race and a background.');
    const base=draft.ability?.base;
    const bonuses={};
    for(const k of Object.keys(abilities)){
      if(!Number.isInteger(base?.[k])||base[k]<3||base[k]>18)throw Error('Choose all six base scores.');
      bonuses[k]=0;
    }
    const fields=[],picks={},input=draft.picks??{};
    function select(id,label,options,count=1,preferred=[]){
      const values=Array.isArray(input[id])?input[id]:[];
      const chosen=[];
      for(const k of [...values,...preferred,...Object.keys(options)]){
        if(usable(options,k)&&!chosen.includes(k))chosen.push(k);
        if(chosen.length===count)break;
      }
      if(chosen.length!==count)throw Error('Too few choices for '+label+'.');
      fields.push({id,label,options:{...options},count,group:id.startsWith('bg-')?'Background':'Origin'});
      return picks[id]=chosen;
    }
    const one=(id,label,options,preferred)=>select(id,label,options,1,[preferred])[0];
    const out={fields,picks,bonuses,subrace:null,skills:[],tools:[],languages:[],traits:[],features:[],
      size:'Medium',speed:30,hpPerLevel:0,darkvision:0,spells:[],casting:null,resistances:[],
      weaponProficiencies:[],armorProficiencies:[],breath:null,backgroundGear:[],gold:catalog[bg][4]};
    // Reserve fixed class grants before generating choices. Class selectors
    // consume this result afterwards. Replacements stay within their category.
    const fixed=opts.classTools??(draft.cls==='rogue'?['thieves']:draft.cls==='druid'?['herbalism']:[]);
    const trained={skills:new Set(opts.classSkills||[]),tools:new Set(fixed),languages:new Set(opts.classLanguages||[])};
    const freeLanguages={...languages,...opts.languageOptions};
    const allTools={...toolOptions,...opts.toolOptions};
    const choices={skills,tools:allTools,languages:freeLanguages};
    const conflicts={skills:0,tools:0};
    const grant=(kind,...ids)=>{
      for(const id of ids){
        if(trained[kind].has(id)){
          if(kind!=='languages')conflicts[kind]++;
        }else{
          trained[kind].add(id);
          out[kind].push(id);
        }
      }
    };
    function choose(kind,key,label,n,options=choices[kind],preferred=[]){
      if(n)grant(kind,...select(key,label,without(options,trained[kind]),n,preferred));
    }
    const trait=(id,name)=>{out.features.push(id);out.traits.push(name);};
    const innate=(spell,casting)=>{out.spells.push(spell);out.casting=casting;};
    grant('languages','Common');
    switch(race){
    case 'Human':
      // The optional variant requires feats and is not enabled in this ruleset.
      for(const k of Object.keys(abilities))bonuses[k]=1;
      choose('languages','origin-language','Extra language',1,freeLanguages,['Elvish']);
      break;
    case 'Dwarf':
      bonuses.con=2;out.speed=25;out.darkvision=60;
      grant('languages','Dwarvish');
      out.weaponProficiencies.push('battleaxe','handaxe','light-hammer','warhammer');
      out.resistances.push('poison');
      trait('dwarven-resilience','Dwarven Resilience');
      trait('stonecunning','Stonecunning');
      trait('dwarven-speed','Heavy armor does not reduce speed');
      out.subrace=one('origin-subrace','Subrace',{Hill:'Hill Dwarf',Mountain:'Mountain Dwarf'});
      choose('tools','origin-tool','Dwarven training',1,{smith:craft.smith,brewer:craft.brewer,mason:craft.mason});
      if(out.subrace==='Hill'){
        bonuses.wis=1;out.hpPerLevel=1;trait('dwarven-toughness','Dwarven Toughness');
      }else{
        bonuses.str=2;out.armorProficiencies.push('light','medium');
        trait('dwarven-armor','Dwarven Armor Training');
      }
      break;
    case 'Elf':
      bonuses.dex=2;out.darkvision=60;
      grant('languages','Elvish');grant('skills','Perception');
      trait('keen-senses','Keen Senses');trait('fey-ancestry','Fey Ancestry');trait('trance','Trance');
      out.subrace=one('origin-subrace','Subrace',{High:'High Elf',Wood:'Wood Elf',Drow:'Drow'});
      if(out.subrace==='Drow'){
        bonuses.cha=1;out.darkvision=120;
        out.weaponProficiencies.push('rapier','shortsword','hand-crossbow');
        trait('sunlight-sensitivity','Sunlight Sensitivity');
        trait('drow-magic','Drow Magic');innate('dancing-lights','cha');
      }else{
        out.weaponProficiencies.push('longsword','shortsword','shortbow','longbow');
        if(out.subrace==='High'){
          bonuses.int=1;
          innate(one('origin-cantrip','Wizard cantrip',cantrips),'int');
          choose('languages','origin-language','Extra language',1);
        }else{
          bonuses.wis=1;out.speed=35;
          trait('fleet-of-foot','Fleet of Foot');trait('mask-of-the-wild','Mask of the Wild');
        }
      }
      break;
    case 'Halfling':
      bonuses.dex=2;out.size='Small';out.speed=25;
      grant('languages','Halfling');
      trait('lucky','Lucky');trait('brave','Brave');trait('halfling-nimbleness','Halfling Nimbleness');
      out.subrace=one('origin-subrace','Subrace',{Lightfoot:'Lightfoot Halfling',Stout:'Stout Halfling'});
      if(out.subrace==='Lightfoot'){bonuses.cha=1;trait('naturally-stealthy','Naturally Stealthy');}
      else{bonuses.con=1;out.resistances.push('poison');trait('stout-resilience','Stout Resilience');}
      break;
    case 'Dragonborn': {
      bonuses.str=2;bonuses.cha=1;grant('languages','Draconic');
      const lineage=one('origin-ancestry','Draconic ancestry',
        Object.fromEntries(Object.entries(dragons).map(([k,type])=>[k,k+' · '+type])));
      const damage=dragons[lineage],line=['Black','Blue','Brass','Bronze','Copper'].includes(lineage);
      out.resistances.push(damage);
      out.breath={lineage,damage,shape:line?'line':'cone',feet:line?30:15,
        save:['poison','cold'].includes(damage)?'con':'dex'};
      trait('draconic-ancestry',lineage+' ancestry');trait('breath-weapon','Breath Weapon');
      break;
    }
    case 'Gnome':
      bonuses.int=2;out.size='Small';out.speed=25;out.darkvision=60;
      grant('languages','Gnomish');trait('gnome-cunning','Gnome Cunning');
      out.subrace=one('origin-subrace','Subrace',{Forest:'Forest Gnome',Rock:'Rock Gnome'});
      if(out.subrace==='Forest'){
        bonuses.dex=1;innate('minor-illusion','int');trait('speak-small-beasts','Speak with Small Beasts');
      }else{
        bonuses.con=1;grant('tools','tinker');
        trait('artificers-lore','Artificer’s Lore');trait('tinker','Tinker');
      }
      break;
    case 'Half-Elf':
      bonuses.cha=2;out.darkvision=60;grant('languages','Elvish');
      for(const k of select('origin-abilities','Two ability bonuses',without(abilities,new Set(['cha'])),2))
        bonuses[k]=1;
      choose('skills','origin-skills','Skill versatility',2,skills,
        Object.keys(skills).filter(s=>!catalog[bg][1].includes(s)));
      choose('languages','origin-language','Extra language',1);
      trait('fey-ancestry','Fey Ancestry');trait('skill-versatility','Skill Versatility');
      break;
    case 'Half-Orc':
      bonuses.str=2;bonuses.con=1;out.darkvision=60;grant('languages','Orc');grant('skills','Intimidation');
      trait('menacing','Menacing');trait('relentless-endurance','Relentless Endurance');
      trait('savage-attacks','Savage Attacks');
      break;
    case 'Tiefling':
      bonuses.cha=2;bonuses.int=1;out.darkvision=60;grant('languages','Infernal');out.resistances.push('fire');
      trait('hellish-resistance','Hellish Resistance');trait('infernal-legacy','Infernal Legacy');
      innate('thaumaturgy','cha');
      break;
    }
    out.scores=Object.fromEntries(Object.keys(abilities).map(k=>[k,base[k]+bonuses[k]]));
    const variant=variants[bg];
    const style=variant?one('bg-variant','Background variant',{
      [bg]:backgrounds[bg],[variant]:variant==='GuildMerchant'?'Guild Merchant':variant
    }):bg;
    out.variant=style===bg?null:style;
    const custom=one('bg-plan','Background training',{standard:'Standard',custom:'Customize'})==='custom';
    const [,grants,tools,languageCount]=catalog[bg];
    let special=bg;
    if(custom){
      special=one('bg-feature','Background feature',features,features[style]?style:bg);
      choose('skills','bg-skills','Background skills',2,skills,grants);
      const count=Number(one('bg-language-count','Languages and tools',{
        0:'Two tool proficiencies',1:'One language and one tool',2:'Two languages'
      },String(languageCount)));
      choose('languages','bg-languages','Background languages',count);
      // Custom proficiency picks come from the sample backgrounds only.
      choose('tools','bg-tools','Background tools',2-count,
        without(allTools,new Set(['poisoner'])),tools);
    }else{
      if(bg==='Noble'||bg==='Sailor'){
        special=one('bg-feature','Background feature',{[bg]:features[bg],[variant]:features[variant]},style);
      }
      grant('skills',...grants);grant('tools',...tools);
      let count=languageCount;
      if(style==='GuildMerchant'){
        const mode=one('bg-trade','Merchant training',{navigator:'Navigator’s tools',language:'Extra language',
          craft:'Artisan training'});
        if(mode==='language')count++;
        else if(mode==='navigator')grant('tools','navigator');
        else choose('tools','bg-artisan','Artisan training',1,craft);
      }else if(bg==='GuildArtisan'||bg==='FolkHero')choose('tools','bg-artisan','Artisan training',1,craft);
      if(['Criminal','Noble','Soldier'].includes(bg))choose('tools','bg-game','Gaming proficiency',1,gaming);
      if(['Outlander','Entertainer'].includes(bg))choose('tools','bg-instrument','Instrument training',1,music);
      choose('languages','bg-languages','Background languages',count);
    }
    choose('skills','bg-skill-replacement','Replace duplicate skill',conflicts.skills);
    choose('tools','bg-tool-replacement','Replace duplicate tool',conflicts.tools);
    out.backgroundFeature=features[special];
    trait('background-'+special.toLowerCase(),out.backgroundFeature);
    // Starting funds replace both equipment bundles, including their coins.
    if(Array.isArray(input['gear-mode'])&&input['gear-mode'][0]==='funds')out.gold=0;
    else out.backgroundGear=backgroundGear(bg,style,one,picks);
    return out;
  }

  // Packed goods and proficiencies are independent. Narrative objects with
  // no printed encumbrance contribute zero. Coins are counted by CreatorGear.
  function backgroundGear(bg,style,one,picks){
    const gear=[];
    const add=(...args)=>gear.push(item(...args));
    const clothes=(kind='Common')=>add(kind+' clothes',kind==='Fine'?6:kind==='Traveler’s'?4:3);
    const packedTool=(key,options,table)=>{
      const selected=one('bg-'+key+'-item','Starting '+key,options,picks['bg-'+key]?.[0]);
      add(...table[selected]);
    };
    switch(bg){
    case 'Acolyte': {
      const symbol=one('bg-symbol','Holy symbol',labels(['Amulet','Emblem','Reliquary']));
      add('Holy symbol · '+symbol,symbol==='Emblem'?0:symbol==='Amulet'?1:2);
      add(one('bg-prayer','Prayer aid',labels(['Prayer book','Prayer wheel'])));
      add('Incense',0,5);add('Vestments');clothes();
      break;
    }
    case 'Charlatan': {
      clothes('Fine');add('Disguise kit',3);
      const con=one('bg-prop','Con artist prop',labels(['Weighted dice','Marked cards','False signet','Tinted bottles']));
      if(con==='Tinted bottles')add('Tinted bottle',2,10);
      else add(con);
      break;
    }
    case 'Criminal':
      add('Crowbar',5);add('Hooded dark clothes',3);
      break;
    case 'Entertainer': {
      const options=style==='Gladiator'?{...music,trident:'Trident',net:'Net'}:music;
      packedTool('instrument',options,{...instruments,trident:['Trident',4],net:['Net',3]});
      add(one('bg-favor','Admirer’s gift',labels(['Letter','Lock of hair','Trinket'])));
      add('Costume',4);
      break;
    }
    case 'FolkHero':
      packedTool('artisan',craft,artisan);add('Shovel',5);add('Iron pot',10);clothes();
      break;
    case 'GuildArtisan':
      if(style==='GuildMerchant'&&one('bg-merchant-item','Trade goods',{cart:'Mule and cart',craft:'Artisan tools'})==='cart'){
        // Belongings outside the adventurer's carried load.
        add('Mule and cart');
      }else packedTool('artisan',craft,artisan);
      add('Guild letter');clothes('Traveler’s');
      break;
    case 'Hermit':
      add('Case of notes',1);add('Winter blanket',3);clothes();add('Herbalism kit',3);
      break;
    case 'Noble':
      clothes('Fine');add('Signet ring');add('Family record');
      if(style==='Knight')add('Heraldic token');
      break;
    case 'Outlander':
      add('Staff',4);add('Hunting trap',25);add('Animal trophy');clothes('Traveler’s');
      break;
    case 'Sage':
      add('Ink');add('Quill');add('Small knife');add('Colleague’s letter');clothes();
      break;
    case 'Sailor':
      add('Belaying pin',2);add('Silk rope (50 ft)',5);add('Lucky charm');clothes();
      break;
    case 'Soldier':
      add('Rank insignia');add('Trophy');
      add(one('bg-game-item','Gaming set',{dice:'Bone dice',cards:'Playing cards'},picks['bg-game']?.[0])
        ==='cards'?'Playing cards':'Bone dice');clothes();
      break;
    case 'Urchin':
      add('Small knife');add('Hometown map');add('Pet mouse');add('Keepsake');clothes();
      break;
    }
    if(bg!=='Hermit')add('Pouch',1);
    return gear;
  }
  return Object.freeze({races,backgrounds,toolOptions,resolve});
})();
