// 2014 Player's Handbook chapter 3. These are grants for one earned level.
// The caller checks eligibility, compares submitted picks to the result,
// and applies HP, actions, spell slots, learned spells and resource changes.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes
const CreatorMartial=(()=>{
  'use strict';
  const words=s=>s.split(' ');
  const names=(ids,overrides={})=>Object.fromEntries(ids.map(id=>[id,
    overrides[id]||id.replace(/-/g,' ').replace(/(^| )[a-z]/g,s=>s.toUpperCase())]));
  const paths={
    barbarian:{'path-of-the-berserker':'Path of the Berserker','path-of-the-totem-warrior':'Path of the Totem Warrior'},
    fighter:{champion:'Champion','battle-master':'Battle Master','eldritch-knight':'Eldritch Knight'},
    monk:{'way-of-the-open-hand':'Way of the Open Hand','way-of-shadow':'Way of Shadow',
      'way-of-the-four-elements':'Way of the Four Elements'},
    paladin:{'oath-of-devotion':'Oath of Devotion','oath-of-the-ancients':'Oath of the Ancients',
      'oath-of-vengeance':'Oath of Vengeance'},
    ranger:{hunter:'Hunter','beast-master':'Beast Master'},
    rogue:{thief:'Thief',assassin:'Assassin',...(typeof Mastermind44!=='undefined'?{mastermind:'Mastermind'}:{}),'arcane-trickster':'Arcane Trickster'}
  };
  const styles={
    fighter:words('defense archery dueling great-weapon-fighting protection two-weapon-fighting'),
    paladin:words('defense dueling great-weapon-fighting protection'),
    ranger:words('archery defense dueling two-weapon-fighting')
  };
  const maneuvers=names(words('commanders-strike disarming-attack distracting-strike evasive-footwork feinting-attack goading-attack lunging-attack maneuvering-attack menacing-attack parry precision-attack pushing-attack rally riposte sweeping-attack trip-attack'),
    {'commanders-strike':'Commander’s Strike'});
  const artisans=words('alchemist brewer calligrapher carpenter cartographer cobbler cook glassblower jeweler leatherworker mason painter potter smith tinker weaver woodcarver');
  function availableArtisans(prior){
    return Object.fromEntries(artisans.filter(id=>!prior.includes(id)).map(id=>{
      const kind=['alchemist','brewer','painter'].includes(id)?'supplies':id==='cook'?'utensils':'tools';
      return [id,id[0].toUpperCase()+id.slice(1)+'’s '+kind];
    }));
  }
  const disciplines={
    'fangs-of-the-fire-snake':'Fangs of the Fire Snake',
    'fist-of-four-thunders':'Fist of Four Thunders',
    'fist-of-unbroken-air':'Fist of Unbroken Air',
    'rush-of-the-gale-spirits':'Rush of the Gale Spirits',
    'shape-the-flowing-river':'Shape the Flowing River',
    'sweeping-cinder-strike':'Sweeping Cinder Strike',
    'water-whip':'Water Whip'
  };
  const disciplineSpells={'fist-of-four-thunders':'thunderwave','rush-of-the-gale-spirits':'gust-of-wind',
    'sweeping-cinder-strike':'burning-hands'};
  const channels={
    'oath-of-devotion':['sacred-weapon','turn-the-unholy'],
    'oath-of-the-ancients':['natures-wrath','turn-the-faithless'],
    'oath-of-vengeance':['abjure-enemy','vow-of-enmity']
  };
  // 2014 Monster Manual, single beasts through Medium size. No swarms,
  // campaign variants or optional sourcebooks. Keep CR separate from the ID.
  // https://media.wizards.com/2015/downloads/dnd/DnD_MonstersByType_1.0.pdf
  const beasts={
    '1/4':words('wolf boar giant-badger giant-centipede giant-frog giant-poisonous-snake giant-wolf-spider panther pteranodon'),
    '1/8':words('blood-hawk flying-snake giant-crab giant-rat giant-weasel mastiff mule poisonous-snake pony stirge'),
    '0':words('baboon badger bat cat crab deer eagle frog giant-fire-beetle goat hawk hyena jackal lizard octopus owl quipper rat raven scorpion sea-horse spider vulture weasel')
  };
  const companions=Object.fromEntries(['1/4','1/8','0'].flatMap(cr=>
    Object.entries(names(beasts[cr])).map(([id,label])=>[id,label+' · CR '+cr])));
  function resolve(a,level,picks={}){
    const cls=a?.cls;
    if(typeof cls!=='string'||!Object.hasOwn(paths,cls))throw Error('Choose a martial class.');
    if(level!==2&&level!==3)throw Error('Choose level 2 or 3.');
    if(a.level!==level-1)throw Error('Choose the next level for this character.');
    const result={fields:[],picks:{},subclass:null,features:[],resources:{},actions:[],
      skills:[],expertise:[],tools:[],languages:[],fightingStyle:null,
      casting:null,rituals:[],bonusCantrips:[],innate:[],kiSpells:{}};
    const {features,actions}=result;
    function pick(key,label,options,count=1){
      const id='growth-'+key;
      const input=Array.isArray(picks?.[id])?picks[id]:[];
      const available=Object.keys(options);
      const valid=input.filter(v=>typeof v==='string'&&Object.hasOwn(options,v));
      const values=[...new Set([...valid,...available])].slice(0,count);
      if(values.length!==count)throw Error('Insufficient options for '+label+'.');
      result.fields.push({id,label,options:{...options},count,group:'Class'});
      result.picks[id]=values;
      return values.slice();
    }
    const one=(...args)=>pick(...args)[0];
    function resource(id,max,reset='short-rest'){result.resources[id]={max,reset};}
    function kiMagic(spells){
      result.innate.push(...spells);
      for(const id of spells)result.kiSpells[id]=2;
    }
    const priorTools=a.tools||[];
    if(cls==='fighter'){
      const original=a.picks?.['class-style']?.[0]??a.fightingStyle;
      if(styles.fighter.includes(original))result.fightingStyle=original;
    }
    if(cls==='ranger'||cls==='paladin'){
      result.casting=cls==='ranger'?'wis':'cha';
      if(level===2){
        result.fightingStyle=one('style','Fighting style',names(styles[cls]));
        features.push('fighting-style','style-'+result.fightingStyle,'spellcasting');
        if(result.fightingStyle==='protection')actions.push('protection');
      }else{
        const prior=a.advances?.find(row=>row.level===2)?.picks?.['growth-style']?.[0]??a.fightingStyle;
        if(styles[cls].includes(prior))result.fightingStyle=prior;
      }
    }
    if(cls==='paladin')resource('lay-on-hands',5*level,'long-rest');
    if(cls==='monk')resource('ki',level);
    if(level===2){
      switch(cls){
        case 'barbarian':
          features.push('reckless-attack','danger-sense');actions.push('reckless-attack');break;
        case 'fighter':
          features.push('action-surge');actions.push('action-surge');resource('action-surge',1);break;
        case 'monk':
          features.push('ki','unarmored-movement','flurry-of-blows','patient-defense','step-of-the-wind');
          actions.push('flurry-of-blows','patient-defense','step-of-the-wind');break;
        case 'paladin':
          features.push('divine-smite');actions.push('divine-smite');break;
        case 'ranger':break;
        case 'rogue':
          features.push('cunning-action');actions.push('cunning-action');break;
      }
      return result;
    }
    const title={barbarian:'Primal path',fighter:'Martial archetype',monk:'Monastic tradition',
      paladin:'Sacred oath',ranger:'Ranger archetype',rogue:'Roguish archetype'};
    const path=one('subclass',title[cls],paths[cls]);
    result.subclass=path;
    features.push(path);
    switch(cls){
      case 'barbarian':
        resource('rage',3,'long-rest');
        if(path==='path-of-the-berserker'){
          features.push('frenzy');actions.push('frenzy');
        }else{
          const totem=one('totem','Totem spirit',names(['bear','eagle','wolf']));
          features.push('spirit-seeker','totem-spirit','totem-'+totem);
          result.rituals.push('beast-sense','speak-with-animals');
          actions.push(...result.rituals.map(spell=>'ritual-'+spell));
        }
        break;
      case 'fighter':
        if(path==='champion')features.push('improved-critical');
        else if(path==='battle-master'){
          const selected=pick('maneuvers','Maneuvers',maneuvers,3);
          features.push('combat-superiority','student-of-war',...selected);
          actions.push(...selected);
          resource('combat-superiority',4);
          result.tools.push(one('artisan','Student of War',availableArtisans(priorTools)));
        }else{
          result.casting='int';features.push('spellcasting','weapon-bond');actions.push('weapon-bond');
        }
        break;
      case 'monk':
        features.push('deflect-missiles');actions.push('deflect-missiles');
        if(path==='way-of-the-open-hand'){
          features.push('open-hand-technique');actions.push('open-hand-technique');
        }else if(path==='way-of-shadow'){
          features.push('shadow-arts');
          result.bonusCantrips.push('minor-illusion');
          kiMagic(['darkness','darkvision','pass-without-trace','silence']);
          actions.push(...result.innate,...result.bonusCantrips);
        }else{
          const chosen=one('discipline','Elemental discipline',disciplines);
          features.push('disciple-of-the-elements','elemental-attunement',chosen);
          actions.push('elemental-attunement',chosen);
          if(disciplineSpells[chosen])kiMagic([disciplineSpells[chosen]]);
        }
        break;
      case 'paladin':
        features.push('divine-health','channel-divinity',...channels[path]);
        resource('channel-divinity',1);actions.push(...channels[path]);break;
      case 'ranger':
        features.push('primeval-awareness');actions.push('primeval-awareness');
        if(path==='hunter'){
          const prey=one('prey','Hunter’s Prey',names(['colossus-slayer','giant-killer','horde-breaker']));
          features.push('hunters-prey',prey);actions.push(prey);
        }else{
          const companion=one('beast','Ranger’s companion',companions);
          features.push('rangers-companion','companion-'+companion);actions.push('command-companion');
        }
        break;
      case 'rogue':
        features.push('sneak-attack-2d6');
        if(path==='mastermind')Mastermind44.grant(result,a,pick);
        else if(path==='thief'){
          features.push('fast-hands','second-story-work');actions.push('fast-hands');
        }else if(path==='assassin'){
          features.push('assassinate','bonus-proficiencies');
          // Background swaps are resolved at level 1. Keep the original
          // source of prior training when granting overlapping fixed tools.
          // https://rpg.stackexchange.com/questions/178113/overlapping-proficiencies-from-leveling
          result.tools.push(...['disguise','poisoner'].filter(id=>!priorTools.includes(id)));
        }else{
          result.casting='int';features.push('spellcasting','mage-hand-legerdemain');
          actions.push('mage-hand-legerdemain');
        }
        break;
    }
    return result;
  }
  return Object.freeze({resolve});
})();
