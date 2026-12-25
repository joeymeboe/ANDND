// The 2014 character rules subset and worked examples live in design/character-rules.md.
// The quest owns actor state. Rules construct new values, never write a save or roll on preview.
const Characters = (()=>{
  'use strict';
  function requireRule(ok, message) { if(!ok) throw Error(message); }
  const copy = value => JSON.parse(JSON.stringify(value));
  const count = (n,max) => Number.isSafeInteger(n) && n>=0 && n<=max;
  const equalList = (a,b) => Array.isArray(a) && a.length===b.length && b.every((x,i)=>x===a[i]);
  function freeze(obj){
    for(const child of Object.values(obj)) if(child && typeof child==='object') freeze(child);
    return Object.freeze(obj);
  }

  const abilities=freeze(['str','dex','con','int','wis','cha']);
  const skillAbilities=freeze({
    Acrobatics:'dex','Animal Handling':'wis',Arcana:'int',Athletics:'str',Deception:'cha',
    History:'int',Insight:'wis',Intimidation:'cha',Investigation:'int',Medicine:'wis',
    Nature:'int',Perception:'wis',Performance:'cha',Persuasion:'cha',Religion:'int',
    'Sleight of Hand':'dex',Stealth:'dex',Survival:'wis'
  });
  const backgrounds=freeze({Traveler:['Perception','Survival'],Scholar:['History','Arcana']});
  // Both released level-five presets spend two points from this same array.
  // Keep their indices and their exact saved scores, then offer every other
  // two-point distribution at the level-four improvement.
  const pugilistBase={str:16,dex:14,con:15,int:9,wis:13,cha:11};
  const improvements=[['str','str'],['con','con']];
  for(const [i,a] of abilities.entries())for(const b of abilities.slice(i))
    if(a!==b||!['str','con'].includes(a))improvements.push([a,b]);
  const packs=freeze({explorer:'Explorer’s pack',dungeon:'Dungeoneer’s pack'});
  // 2014 Basic Rules, Equipment. One carried set and one proficiency are
  // independent picks. Each ID is a single component in the saved build.
  const toolTypes=freeze({thieves:'Thieves’ tools',
    alchemist:'Alchemist’s supplies',brewer:'Brewer’s supplies',calligrapher:'Calligrapher’s supplies',
    carpenter:'Carpenter’s tools',cartographer:'Cartographer’s tools',cobbler:'Cobbler’s tools',
    cook:'Cook’s utensils',glassblower:'Glassblower’s tools',jeweler:'Jeweler’s tools',
    leatherworker:'Leatherworker’s tools',mason:'Mason’s tools',painter:'Painter’s supplies',
    potter:'Potter’s tools',smith:'Smith’s tools',tinker:'Tinker’s tools',weaver:'Weaver’s tools',
    woodcarver:'Woodcarver’s tools',dice:'Dice set',dragonchess:'Dragonchess set',
    cards:'Playing cards',ante:'Three-Dragon Ante set'});
  const starters=freeze({leather:'Leather armor',club:'Club',dagger:'Dagger',greatclub:'Greatclub',
    handaxe:'Handaxe',javelin:'Javelin',hammer:'Light hammer',mace:'Mace',quarterstaff:'Quarterstaff',
    sickle:'Sickle',spear:'Spear',crossbow:'Light crossbow',dart:'Dart',shortbow:'Shortbow',sling:'Sling'});
  function kitId(pack,tool,training,item='leather'){
    requireRule([[packs,pack],[toolTypes,tool],[toolTypes,training],[starters,item]]
      .every(([table,key])=>typeof key==='string'&&Object.hasOwn(table,key)),'Choose a starting item, pack and tools.');
    if(pack==='explorer'&&tool==='thieves'&&training==='thieves'&&item==='leather')return 'unarmed';
    return [item==='leather'?'unarmed':item,pack,tool,training].join('-');
  }
  function resolveKit(id){
    if(id==='unarmed')return {item:'leather',pack:'explorer',tool:'thieves',training:'thieves'};
    requireRule(typeof id==='string'&&id.length<=80,'Choose an available kit.');
    const [tag,pack,tool,training]=id.split('-');
    const item=tag==='unarmed'?'leather':tag;
    requireRule(kitId(pack,tool,training,item)===id,'Choose an available kit.');
    return {item,pack,tool,training};
  }
  const kitLabel=id=>resolveKit(id).item==='leather'?'Unarmed · light armor':'Unarmed · no armor';
  // Keep the original 18 preset IDs in their published order. The expanded
  // choices are validated by component, without a 14,520-row menu in memory.
  const presetTools=['thieves','carpenter','dice'];
  const kitChoices={},kitNames={};
  for(const pack of Object.keys(packs))for(const tool of presetTools)
    for(const training of presetTools){
      const id=kitId(pack,tool,training);
      kitChoices[id]={pack,tool,training};
      kitNames[id]=kitLabel(id);
    }
  // Only these starting items have the reviewed class-die melee mode.
  // No proficiency, reach or attack action is inferred from an item's name.
  const classItems=['club','dagger','handaxe','javelin','hammer','mace','quarterstaff','sickle','spear'];
  function classItem(kit){
    const {item}=resolveKit(kit);
    return classItems.includes(item)?item:null;
  }
  const study=freeze({packs,toolTypes,starters,classItem,kitId,resolveKit,kitLabel,kitChoices,improvements,pugilistBase});
  const rules={
    rogue:{
      skills:['Acrobatics','Athletics','Deception','Insight','Intimidation','Investigation',
        'Perception','Performance','Persuasion','Sleight of Hand','Stealth'],
      saves:['dex','int'],hitDie:8,kits:{rapier:'Rapier & leather armor'},
      items:{leather:'Leather armor',rapier:'Rapier',tools:"Thieves’ tools"},
      loadouts:{rapier:['leather','rapier']}
    },
    pugilist:{
      scores:improvements.map(pair=>{
        const scores={...pugilistBase};
        for(const key of pair)scores[key]++;
        return scores;
      }),
      skills:['Acrobatics','Athletics','Deception','Intimidation','Perception','Sleight of Hand','Stealth'],
      saves:['str','con'],hitDie:8,kits:kitNames
    },
    wizard:{
      scores:[{str:9,dex:15,con:14,int:16,wis:14,cha:12},{str:9,dex:15,con:16,int:16,wis:13,cha:11}],
      skills:['Arcana','History','Insight','Investigation','Medicine','Religion'],
      saves:['int','wis'],hitDie:6, kits:{focus:'Arcane focus',cloak:'Cloak of Protection',wand:'Wand of the War Mage +1'},
      items:{focus:'Arcane focus',cloak:'Cloak of Protection',wand:'Wand of the War Mage +1',book:'Spellbook'},
      loadouts:{focus:['focus'],cloak:['focus','cloak'],wand:['wand']}
    },
    fighter:{
      scores:[{str:18,dex:14,con:15,int:9,wis:13,cha:11},{str:16,dex:14,con:17,int:9,wis:13,cha:11}],
      skills:['Acrobatics','Animal Handling','Athletics','History','Insight','Intimidation','Perception','Survival'],
      saves:['str','con'],hitDie:10, kits:{guard:'Sword & shield',great:'Greatsword'},
      items:{mail:'Chain mail',sword:'Longsword',shield:'Shield',great:'Greatsword'},
      loadouts:{guard:['mail','sword','shield'],great:['mail','great']}
    }
  };
  // 0.8 specified these four scores but never requested a character build.
  const oldScores={...rules.wizard.scores[0],str:8,dex:14};
  const cantrips=SpellData.filter(s=>!s.level).map(s=>s.id);
  const learned=SpellData.filter(s=>s.level).map(s=>s.id);
  const original=SpellData.filter(s=>s.level&&!s.optional).map(s=>s.id);

  function options(cls,background='Traveler',custom){
    const skills=custom&&PlayerContent.get(custom,'background')?.skills;
    requireRule(cls==='fighter'||cls==='wizard'||cls==='pugilist','Choose a class.');
    requireRule(typeof background==='string' && Object.hasOwn(backgrounds,background),'Choose a background.');
    const r=rules[cls], caster=cls==='wizard';
    return {origins:['Human'], backgrounds:Object.keys(backgrounds), scores:copy(r.scores),
      skills:(cls==='pugilist'&&custom?custom.options[0].skills:r.skills).filter(s=>!(skills||backgrounds[background]).includes(s)), kits:{...r.kits},
      spells:caster?learned.slice():[], cantrips:caster?cantrips.slice():[]};
  }
  function defaults(cls='wizard',custom){
    if(cls==='pugilist'){
      return {name:'Kit',cls,origin:'Human',background:'Traveler',scores:options(cls).scores[0],
        skills:['Athletics','Intimidation'],kit:'unarmed',prepared:[],...(custom?{custom:copy(custom)}:{})};
    }
    const wizard=cls==='wizard';
    return {name:wizard?'Elara':'Rowan', cls, origin:'Human',background:'Traveler',
      scores:options(cls).scores[0], skills:wizard?['Insight','Investigation']:['Athletics','Intimidation'],
      kit:wizard?'focus':'guard',prepared:wizard?original.slice():[]};
  }
  function inventory(id,cls,kit,level=5,custom){
    const r=rules[cls];
    const choices=cls==='pugilist'?resolveKit(kit):null;
    const owned=choices?{[choices.item]:starters[choices.item],pack:packs[choices.pack],tools:toolTypes[choices.tool]}:r.items;
    const items=Object.entries(owned).map(([type,name])=>({
      id:id+'-'+type,owner:id,type,name,equipped:choices?type==='leather':r.loadouts[kit].includes(type)
    })).filter(item=>level>=5||item.equipped||item.type==='book'||item.type==='tools');
    const extra=custom&&PlayerContent.get(custom,'item');
    if(extra)items.push({id:id+'-custom',owner:id,type:'custom',name:extra.name,equipped:true});
    return items;
  }
  // First-level expedition. Utility spells without tactical bindings stay in the book.
  const introScores={wizard:{str:9,dex:15,con:14,int:16,wis:14,cha:10},fighter:{str:16,dex:14,con:15,int:9,wis:13,cha:11}};
  const introBook=['magic-missile','shield','feather-fall','detect-magic','identify','unseen-servant'];
  const introCantrips=['fire-bolt','light','ray-of-frost'];
  // New drafts use the pre-improvement human scores in design/character-rules.md.
  // The original wizard preset above has its own published Wisdom and Charisma.
  const openingScores={fighter:introScores.fighter,wizard:{str:9,dex:15,con:14,int:16,wis:13,cha:11}};
  const secondSpells=SpellData.filter(s=>s.level===2).map(s=>s.id);
  const earlySlots=[[2,0,0],[3,0,0],[4,2,0]];
  // The two extra 1st-level rituals are book entries, with no tactical actions.
  // https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells
  // https://www.reddit.com/r/dndnext/comments/bqsooo/
  const secondBook=[...introBook,'alarm','comprehend-languages'];
  function spellbook(a){
    if(a.cls!=='wizard')return [];
    if(a.level===1)return introBook;
    if(a.level===2)return secondBook;
    if(a.level===3)return [...secondBook,...(a.opening?.spells??secondSpells.slice(0,2))];
    return learned;
  }
  function intro(cls,id='hero'){
    requireRule(cls==='wizard'||cls==='fighter','This expedition needs a supported first-level hero.');
    const draft=defaults(cls),wizard=cls==='wizard';
    return validate({...draft,id,level:1,legacy:false,scores:{...introScores[cls]},hitDice:1,
      prepared:wizard?introBook.slice(0,4):[],learned:wizard?introBook.slice():[],
      wind:wizard?0:1,surge:0,recovery:wizard?1:0,inventory:inventory(id,cls,draft.kit,1),
      hp:wizard?8:12,slots:wizard?[2,0,0]:[0,0,0]});
  }
  // Import only creator choices. Never copy HP, gear, spell slots or ownership
  // from a later-level play. Remember the selected improvement for later review.
  function starting(draft,id='hero'){
    requireRule(draft&&['fighter','wizard'].includes(draft.cls)&&!Object.hasOwn(draft,'custom'),
      'Choose a fighter or wizard without a content pack.');
    const built=create(draft,id),{cls,name,background,skills}=built;
    const wizard=cls==='wizard',kit=wizard?'focus':built.kit;
    const score=rules[cls].scores.findIndex(row=>abilities.every(k=>row[k]===built.scores[k]));
    const spells=built.prepared.filter(s=>secondSpells.includes(s)).slice(0,2);
    const prepared=wizard?introBook.filter(s=>!learned.includes(s)||built.prepared.includes(s)).slice(0,4):[];
    return validate({...intro(cls,id),name,background,skills,kit,prepared,opening:{score,spells},
      scores:{...openingScores[cls]},inventory:inventory(id,cls,kit,1)});
  }
  function checkChoices(a,level,legacy){
    if(Object.hasOwn(a,'creator')){
      requireRule(a.creator===1&&!legacy&&level===1&&!Object.hasOwn(a,'custom')&&!Object.hasOwn(a,'opening'),
        'This campaign build starts at level 1.');
      const scores=creator.validateChoices(a);
      requireRule(a.scores&&Object.keys(a.scores).length===6&&abilities.every(k=>scores[k]===a.scores[k]),
        'Ability scores do not match the build.');
      return;
    }
    requireRule(typeof a.background==='string','Choose a background.');
    if(a.cls==='pugilist')requireRule(a.custom?.format==='andnd-class-2','Import a supported Pugilist pack.');
    if(Object.hasOwn(a,'custom')){
      requireRule(!legacy&&level>=5&&(!a.id||a.id==='hero'),'Custom options require an eligible hero.');
      PlayerContent.validate(a.custom,a.cls);
    }
    const o=options(a.cls,a.background,a.custom);
    requireRule(typeof a.name==='string' && a.name.trim()===a.name && a.name.length>=1 && a.name.length<=30 &&
      !/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(a.name),'Enter a name of 1–30 characters.');
    requireRule(a.origin==='Human','Choose a supported origin.');
    if(a.cls==='pugilist')resolveKit(a.kit);
    else requireRule(typeof a.kit==='string' && Object.hasOwn(o.kits,a.kit),'Choose an available kit.');
    const opening=Object.hasOwn(a,'opening');
    if(opening){
      const plan=a.opening;
      requireRule(level<=3&&plan&&count(plan.score,1)&&Array.isArray(plan.spells)&&
        plan.spells.length===(a.cls==='wizard'?2:0)&&new Set(plan.spells).size===plan.spells.length&&
        [...plan.spells].every(s=>secondSpells.includes(s)),'Invalid opening choices.');
    }
    const legal=level<=3?[(opening?openingScores:introScores)[a.cls]]:legacy?[oldScores]:o.scores;
    if(level<=3)requireRule(!legacy&&(opening||a.background==='Traveler')&&
      (opening&&a.cls==='fighter'||a.kit===defaults(a.cls).kit),'Invalid introductory build.');
    if(a.cls==='fighter' && level===6){
      for(const row of legal.splice(0))for(const k of ['str','con'])legal.push({...row,[k]:row[k]+2});
    }
    requireRule(a.scores && !Array.isArray(a.scores) && Object.keys(a.scores).length===6 &&
      legal.some(row=>abilities.every(k=>a.scores[k]===row[k])),'Choose a valid set of ability scores.');
    requireRule(Array.isArray(a.skills) && a.skills.length===2 && a.skills[0]!==a.skills[1] &&
      [...a.skills].every(s=>o.skills.includes(s)),'Choose two distinct class skills.');
    const limit=a.cls==='wizard'?level+mod(a.scores.int):0;
    // Mid-adventure advancement increases capacity immediately. Replacing a
    // prepared list still requires a long rest (2014 Basic Rules, Wizard).
    const book=spellbook(a),min=level<=3?Math.min(4,limit):limit;
    requireRule(Array.isArray(a.prepared) && a.prepared.length>=min && a.prepared.length<=limit &&
      new Set(a.prepared).size===a.prepared.length && [...a.prepared].every(id=>book.includes(id)),
      !limit?'This class cannot prepare spells.':min===limit?'Prepare exactly '+limit+' different spells.':
        'Prepare between '+min+' and '+limit+' spells from this spellbook.');
  }
  const mod=x=>typeof DMRules!=='undefined'?DMRules.mod(x):Math.floor((x-10)/2);
  function derive(a){
    if(a?.creator===2)return Characters.creator2.profile(a);
    const {cls,level,kit}=a,r=rules[cls],fighter=cls==='fighter',great=kit==='great',cloak=kit==='cloak'?1:0;
    const pug=cls==='pugilist',source=pug?a.custom.options[0]:null;
    const row=source?.progression[level-1],hitDie=source?.hitDie??r.hitDie;
    const proficiency=row?.[1]??(typeof DMRules!=='undefined'?DMRules.proficiency(level):level<5?2:3), mods={}, saves={}, skills={};
    for(const key of abilities){
      mods[key]=mod(a.scores[key]);
      saves[key]=mods[key]+(r.saves.includes(key)?proficiency:0)+cloak;
    }
    const training=a.custom&&PlayerContent.get(a.custom,'background')?.skills;
    const trained=[...(training||(a.creator?creator.training(a.background):backgrounds[a.background])),...a.skills];
    for(const [name,ability] of Object.entries(skillAbilities))
      skills[name]=mods[ability]+(trained.includes(name)?proficiency:0)+
        (a.creator&&a.expertise.includes(name)?proficiency:0);
    const maxHp=hitDie+(level-1)*(hitDie/2+1)+level*mods.con;
    const p={id:a.id,name:a.name,cls,level,kit,mods,skills,saves,trained,proficiency,
      saveProficiencies:r.saves.slice(),strSave:saves.str,dexSave:saves.dex,conSave:saves.con,
      speed:6,maxHp,hitDie:r.hitDie,ac:fighter?(great?17:19):10+mods.dex+cloak,
      attack:fighter?mods.str+proficiency:0,damage:fighter?mods.str:0,crit:fighter&&level>=3?19:20,
      dice:fighter?(great?2:1):0,die:fighter?(great?6:8):0,
      weapon:fighter?(great?'Greatsword':'Longsword'):'',
      spellAttack:fighter?0:mods.int+proficiency+(kit==='wand'?1:0),dc:fighter?0:8+mods.int+proficiency,
      maxPrepared:fighter?0:level+mods.int,prepared:fighter?[]:level<=3?[...introCantrips,...a.prepared.filter(x=>learned.includes(x))]:[...cantrips,...a.prepared],
      maxSlots:fighter?[0,0,0]:level<=3?earlySlots[level-1].slice():[4,3,level===6?3:2]};
    if(a.creator){
      p.languages=['Common',a.language];
      p.expertise=a.expertise.slice();
      if(fighter&&a.scores.str<13)p.speed=4;
      if(cls==='wizard')p.maxPrepared=Math.max(1,level+mods.int);
      if(cls==='rogue'){
        p.languages.push('Thieves’ Cant');
        const finesse=Math.max(mods.str,mods.dex);
        Object.assign(p,{ac:11+mods.dex,attack:finesse+proficiency,damage:finesse,
          dice:1,die:8,weapon:'Rapier',spellAttack:0,dc:0,maxPrepared:0,prepared:[],maxSlots:[0,0,0]});
      }
    }
    if(pug&&a.fatigue>=4)p.maxHp=Math.floor(p.maxHp/2);
    if(pug)Object.assign(p,{maxMoxie:row[3],hitDie,ac:source.defense+mods.con,attack:mods.str+proficiency,
      damage:mods.str,crit:20,dice:1,die:row[2],weapon:'Unarmed',magical:level>=6,
      spellAttack:0,dc:0,maxPrepared:0,prepared:[],maxSlots:[0,0,0],counterCost:a.custom.options[1].counterCost,
      followCost:a.custom.options[1].followCost});
    return a.custom?PlayerContent.apply(a,p):p;
  }
  function validate(a){
    if(a?.creator===2){Characters.creator2.profile(a);return a}
    requireRule(a && typeof a.id==='string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(a.id)
      && !Object.hasOwn(Object.prototype,a.id),'Invalid character ID.');
    requireRule([1,2,3,5,6].includes(a.level) && typeof a.legacy==='boolean' &&
        (!a.legacy||(a.cls==='wizard' && a.id==='hero')),'Invalid character build.');
    checkChoices(a,a.level,a.legacy);
    const wizard=a.cls==='wizard',p=derive(a);
    if(a.cls==='pugilist'){
      requireRule(a.wind===0&&a.surge===0&&count(a.moxie,p.maxMoxie)&&count(a.bloodied,1)&&count(a.tempHp,8+a.level+p.mods.con)&&count(a.fatigue,6)&&count(a.deep,10)&&
        (a.fatigue<6||a.dead===true&&!a.hp)&&(!a.deep||a.fatigue<4),'Invalid class resources.');
    }
    requireRule(count(a.hp,p.maxHp) && count(a.hitDice,a.level) && count(a.wind,wizard||a.cls==='rogue'?0:1)
      && count(a.surge,wizard||a.level===1?0:1) && count(a.recovery,wizard?1:0),'Invalid character resources.');
    requireRule(equalList(a.learned,spellbook(a)) && Array.isArray(a.slots) &&
        a.slots.length===3 && p.maxSlots.every((n,i)=>count(a.slots[i],n)),'Invalid spell resources.');
    const gear=inventory(a.id,a.cls,a.kit,a.level,a.custom);
    requireRule(Array.isArray(a.inventory) && a.inventory.length===gear.length &&
      gear.every((item,i)=>Object.keys(item).every(k=>a.inventory[i]?.[k]===item[k])),
      'Equipment must belong to the wearer and match the active kit.');
    return a;
  }
  function build(draft,id,legacy){
    requireRule(draft && typeof draft==='object','Create a character first.');
    requireRule(!Object.hasOwn(draft,'level')||draft.level===5,'This character starts at level 5.');
    // A subclass is selected only inside a verified pack. A second free-form
    // choice must never be silently discarded by direct creator callers.
    requireRule(!Object.hasOwn(draft,'subclass')&&!Object.hasOwn(draft,'club'),'Choose a subclass from the character pack.');
    checkChoices(draft,5,legacy);
    const {name,cls,origin,background,scores,skills,kit,prepared}=draft, wizard=cls==='wizard';
    const a={name,cls,origin,background,scores:{...scores},skills:skills.slice(),kit,prepared:prepared.slice(),
      id,legacy,level:5,hitDice:5,wind:wizard?0:1,surge:wizard?0:1,recovery:wizard?1:0,
      learned:wizard?learned.slice():[],inventory:inventory(id,cls,kit,5,draft.custom)};
    if(draft.custom)a.custom=copy(draft.custom);
    const p=derive(a);
    if(cls==='pugilist')Object.assign(a,{wind:0,surge:0,moxie:p.maxMoxie,bloodied:1,tempHp:0,fatigue:0,deep:0});
    return validate({...a,hp:p.maxHp,slots:p.maxSlots});
  }
  const create=(draft,id='hero')=>build(draft,id,false);
  const legacy=()=>build({...defaults('wizard'),scores:oldScores},'hero',true);
  const profile=actor=>freeze(derive(actor?.creator===2?actor:validate(actor)));
  function toolSet(actor){
    if(actor?.cls!=='pugilist'||actor.creator===2)return null;
    validate(actor);
    const {tool,training}=resolveKit(actor.kit);
    const set=actor.inventory.find(i=>i.owner===actor.id&&i.type==='tools');
    requireRule(set&&!set.equipped&&set.name===toolTypes[tool],'Check the tools in your bag.');
    return {tool,training,name:set.name,trained:tool===training};
  }
  function skill(a,name){
    requireRule(typeof name==='string' && Object.hasOwn(skillAbilities,name),'Unknown skill.');
    return profile(a).skills[name];
  }
  function equip(actor,kit){
    const a=copy(validate(actor));
    if(a.creator===2){
      requireRule(kit===a.kit,'Starting gear and training are fixed at creation.');
      return a;
    }
    if(a.cls==='pugilist'||a.level<=3)requireRule(kit===a.kit,'Starting gear and training are fixed at creation.');
    else requireRule(typeof kit==='string' && Object.hasOwn(rules[a.cls].kits,kit),'Choose an owned kit.');
    a.kit=kit;
    a.inventory=inventory(a.id,a.cls,kit,a.level,a.custom);
    return validate(a);
  }
  function refreshMoxie(a,p,long){
    if(a.cls!=='pugilist'||a.creator===2)return;
    a.moxie=p.maxMoxie;a.bloodied=1;
    if(a.deep){a.deep=0;a.fatigue=Math.min(6,a.fatigue+1)}
    if(long){a.tempHp=0;a.fatigue=Math.max(0,a.fatigue-1)}
    const cap=derive(a).maxHp;
    a.hp=long?cap:Math.min(a.hp,cap);
    return cap;
  }
  function shortRest(actor,{dice=0,recover=[0,0,0],cards,strengthOfMind}={},roll){
    const p=profile(actor);
    if(strengthOfMind!==undefined){
      requireRule(actor.creator===2&&actor.cls==='mystic','Strength of Mind requires a Mystic.');
      MysticBuilder.strengthOfMind(p,{rest:'short',completed:true,save:strengthOfMind});
    }
    requireRule(actor.hp>0 && count(dice,actor.hitDice) && (!dice||typeof roll==='function'),'Invalid Hit Dice selection.');
    requireRule(Array.isArray(recover) && recover.length===3 &&
      p.maxSlots.every((n,i)=>count(recover[i],n-actor.slots[i])),'Choose only missing spell slots.');
    const cost=recover.reduce((sum,n,i)=>sum+n*(i+1),0);
    requireRule(!cost || (actor.recovery && cost<=Math.ceil(actor.level/2)),'Arcane Recovery is unavailable or over budget.');
    const a=copy(actor);
    // The resistance expires before post-rest healing. At the fourth
    // exhaustion level the new maximum can leave no Hit Dice to spend.
    const beforeHealing=a.creator===2&&a.cls==='pugilist';
    const maxHp=beforeHealing?Characters.creator2.refresh(a,false):refreshMoxie(a,p,false)??p.maxHp;
    for(let i=0;i<dice && a.hp<maxHp;i++){
      const n=roll(p.hitDie);
      requireRule(count(n,p.hitDie)&&n>0,'Invalid Hit Die roll.');
      a.hp=Math.min(maxHp,a.hp+Math.max(0,n+p.mods.con));
      a.hitDice--;
    }
    if(cost){
      a.recovery=0;
      a.slots=a.slots.map((n,i)=>n+recover[i]);
    }
    if(a.cls==='fighter'){a.wind=1;a.surge=a.level===1?0:1}
    if(a.creator===2&&!beforeHealing)Characters.creator2.refresh(a,false,{cards,strengthOfMind});
    return validate(a);
  }
  function longRest(actor,prepared,choice={}){
    const p=profile(actor);
    if(choice?.strengthOfMind!==undefined)requireRule(actor.creator===2&&actor.cls==='mystic','Strength of Mind requires a Mystic.');
    if(actor.creator===2&&actor.advances){
      // Choices saved on advancing are plans for the next long rest.
      if(prepared!==undefined)requireRule(equalList(prepared,actor.nextPrepared),'Check your next preparations.');
      prepared=actor.nextPrepared;
    }
    if(prepared===undefined&&actor.level<=3&&actor.prepared.length<p.maxPrepared){
      const known=actor.learned.filter(s=>!actor.prepared.includes(s));
      // Fill only the new spaces. Prioritize the selected 2nd-level spells
      // and leave a deliberately omitted 1st-level combat spell unprepared.
      const additions=known.filter(s=>secondSpells.includes(s)).concat(known.filter(s=>!learned.includes(s)));
      prepared=[...actor.prepared,...additions].slice(0,p.maxPrepared);
    }
    if(prepared===undefined)prepared=actor.prepared;
    requireRule(actor.hp>0 && Array.isArray(prepared),'Invalid long rest.');
    if(actor.level<=3)requireRule(prepared.length===p.maxPrepared,'Fill all available preparations.');
    const a=copy(actor);
    a.prepared=prepared.slice();
    if(a.creator===2&&a.advances)a.preparedAt=a.level;
    a.hp=p.maxHp;
    a.slots=p.maxSlots.slice();
    a.hitDice=Math.min(a.level,a.hitDice+Math.max(1,Math.floor(a.level/2)));
    if(a.cls==='wizard')a.recovery=1;
    else if(a.cls==='fighter'){a.wind=1;a.surge=a.level===1?0:1}
    refreshMoxie(a,p,true);
    if(a.creator===2)a.hp=Characters.creator2.refresh(a,true,choice);
    return validate(a);
  }
  function advanceEarly(actor){
    const prior=profile(actor),a=copy(actor);
    requireRule(a.hp>0&&!a.dead&&(a.level===1||a.level===2),'Only a living level 1 or 2 character can advance.');
    if(a.cls==='fighter'&&a.level===1)a.surge=1;
    a.learned=spellbook({...a,level:a.level+1}).slice();
    return advanceCapacity(a,prior);
  }
  function levelUp(actor,choice){
    const prior=profile(actor),a=copy(actor);
    requireRule(a.level===5 && a.hp>0,'Only a living level 5 character can advance.');
    if(a.cls==='fighter'){
      requireRule(['str','con'].includes(choice),'Choose Strength or Constitution.');
      a.scores[choice]+=2;
    }else if(a.cls==='pugilist'){
      requireRule(choice==null,'No ability increase at level 6.');
    }else{
      requireRule(choice==null,'A wizard has no ability increase at level 6.');
      a.prepared.push(...a.learned.filter(id=>!a.prepared.includes(id)));
    }
    return advanceCapacity(a,prior);
  }
  function advanceCapacity(a,prior){
    a.level++;
    a.hitDice++;
    const next=derive(a);
    if(a.cls==='pugilist')a.moxie+=next.maxMoxie-prior.maxMoxie;
    a.hp+=next.maxHp-prior.maxHp;
    a.slots=a.slots.map((left,i)=>left+next.maxSlots[i]-prior.maxSlots[i]);
    return validate(a);
  }
  // 2014 Basic Rules, Step-by-Step Characters. Keep the original dice in
  // roll order, independent of where the player assigns each total.
  function abilityTotal(dice){
    requireRule(Array.isArray(dice)&&dice.length===4&&Object.keys(dice).length===4&&
      [...dice].every(n=>Number.isInteger(n)&&n>=1&&n<=6),'Each roll needs four dice from 1 to 6.');
    return dice.reduce((sum,n)=>sum+n,0)-Math.min(...dice);
  }
  function abilityPlan(plan){
    const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
      Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
    requireRule(exact(plan,['method','base','rolls'])&&exact(plan.base,abilities),'Choose all six ability scores.');
    const {method,base,rolls}=plan,values=abilities.map(k=>base[k]);
    const diceCount=method==='roll'?6:0;
    requireRule(Array.isArray(rolls)&&rolls.length===diceCount&&Object.keys(rolls).length===diceCount,
      'Keep six sets of dice for rolled scores only.');
    requireRule(values.every(n=>Number.isInteger(n)&&n>=3&&n<=18),'Base scores must be whole numbers from 3 to 18.');
    let cost=0,remaining=0;
    if(method==='standard'||method==='roll'){
      const pool=method==='roll'?Array.from(rolls,abilityTotal):[8,10,12,13,14,15];
      // Compare as multisets. Tied rolls still provide one slot per roll.
      const ascending=(a,b)=>a-b;
      pool.sort(ascending);
      requireRule(values.sort(ascending).every((n,i)=>n===pool[i]),'Use each available score exactly once.');
    }else if(method==='point'){
      const costs=[0,1,2,3,4,5,7,9];
      requireRule(values.every(n=>n>=8&&n<=15),'Point buy allows base scores from 8 to 15.');
      cost=values.reduce((sum,n)=>sum+costs[n-8],0);
      requireRule(cost<=27,'Spend at most 27 points.');
      remaining=27-cost;
    }else requireRule(method==='manual','Choose a supported score method.');
    // Apply the ordinary human bonus after validating the base scores.
    const scores=Object.fromEntries(abilities.map(k=>[k,base[k]+1]));
    return {scores,cost,remaining};
  }
  function rollAbilities(draw){
    // Only an explicit roll calls this function. Previews and restores use
    // abilityPlan, so neither operation needs fresh entropy.
    if(draw===undefined){
      const byte=new Uint8Array(1);
      draw=()=>{
        // 252 possible values split into six equal groups of 42.
        do{globalThis.crypto.getRandomValues(byte)}while(byte[0]>=252);
        return byte[0]%6+1;
      };
    }
    const rolls=abilities.map(()=>Array.from({length:4},()=>draw()));
    const base=Object.fromEntries(abilities.map((k,i)=>[k,abilityTotal(rolls[i])]));
    return {method:'roll',base,rolls};
  }

  // Campaign drafts contain choices only. The phone, desktop and board all
  // rebuild the two sheets from the same versioned, closed set of fields.
  const creator=(()=>{
    const classes=freeze({fighter:'Fighter',wizard:'Wizard',rogue:'Rogue'});
    const trainingSets=freeze({...backgrounds,Acolyte:['Insight','Religion'],
      Criminal:['Deception','Stealth'],FolkHero:['Animal Handling','Survival'],
      Noble:['History','Persuasion'],Soldier:['Athletics','Intimidation']});
    const names=rows=>Object.fromEntries(rows.map(s=>[s,s]));
    const backgroundLabels=freeze({...names(Object.keys(trainingSets)),FolkHero:'Folk Hero'});
    const languages=freeze(names(['Dwarvish','Elvish','Giant','Gnomish','Goblin','Halfling','Orc']));
    const spellNames=freeze(Object.fromEntries(introBook.map(key=>[key,
      key.split('-').map(s=>s[0].toUpperCase()+s.slice(1)).join(' ')])));
    const fields=['creator','cls','name','origin','background','skills','kit','prepared',
      'expertise','language','ability'];
    const owns=(obj,key)=>typeof key==='string'&&Object.hasOwn(obj,key);
    const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
      Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
    const training=key=>trainingSets[key].slice();
    function choices(draft){
      const {cls,background,skills,ability}=draft;
      requireRule(owns(classes,cls)&&owns(trainingSets,background),'Choose a class and background.');
      const wizard=cls==='wizard',rogue=cls==='rogue',trained=training(background);
      const eligible=rules[cls].skills.filter(s=>!trained.includes(s));
      const available=names([...trained,...(skills||[]).filter(s=>eligible.includes(s))]);
      return {backgrounds:backgroundLabels,skills:names(eligible),languages,
        kits:wizard?{focus:rules.wizard.kits.focus}:{...rules[cls].kits},
        spells:wizard?spellNames:{},skillCount:rogue?4:2,
        prepareCount:wizard?Math.max(1,1+mod(abilityPlan(ability).scores.int)):0,
        expertiseCount:rogue?2:0,expertise:rogue?{...available,thieves:'Thieves’ tools'}:{}};
    }
    function validateChoices(d){
      requireRule(d?.creator===1&&d.origin==='Human','Choose a supported origin.');
      requireRule(typeof d.name==='string'&&d.name.trim()===d.name&&d.name.length>=1&&d.name.length<=30&&
        !/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(d.name),
        'Enter a name of 1–30 characters.');
      requireRule(owns(languages,d.language),'Choose a second language.');
      requireRule(Array.isArray(d.skills),'Choose class skills.');
      const o=choices(d);
      const complete=(list,n,values)=>Array.isArray(list)&&list.length===n&&new Set(list).size===n&&
        [...list].every(s=>owns(values,s));
      requireRule(owns(o.kits,d.kit),'Choose an eligible equipment kit.');
      requireRule(complete(d.skills,o.skillCount,o.skills),'Choose '+o.skillCount+' different class skills.');
      requireRule(complete(d.expertise,o.expertiseCount,o.expertise),'Choose distinct trained proficiencies for Expertise.');
      requireRule(complete(d.prepared,o.prepareCount,o.spells),'Prepare '+o.prepareCount+' different spells.');
      return abilityPlan(d.ability).scores;
    }
    function adjust(value){
      const d=copy(value),o=choices(d);
      const fill=(list,n,options)=>[...new Set([...(list||[]),...Object.keys(options)])]
        .filter(s=>owns(options,s)).slice(0,n);
      d.skills=fill(d.skills,o.skillCount,o.skills);
      d.expertise=fill(d.expertise,o.expertiseCount,choices(d).expertise);
      d.prepared=fill(d.prepared,o.prepareCount,o.spells);
      if(!owns(o.kits,d.kit))d.kit=Object.keys(o.kits)[0];
      return d;
    }
    function fresh(cls){
      requireRule(owns(classes,cls),'Choose an available class.');
      const rogue=cls==='rogue',wizard=cls==='wizard';
      const scores=rogue?{str:9,dex:16,con:14,int:15,wis:13,cha:11}:openingScores[cls];
      const base=Object.fromEntries(abilities.map(k=>[k,scores[k]-1]));
      const d=rogue?{name:'Vale',kit:'rapier',skills:['Stealth','Acrobatics','Investigation','Sleight of Hand']}:defaults(cls);
      return adjust({creator:1,cls,name:d.name,origin:'Human',background:'Traveler',skills:d.skills,
        kit:d.kit,language:'Elvish',prepared:wizard?introBook.slice(0,4):[],
        expertise:rogue?['Stealth','Investigation']:[],ability:{method:'standard',base,rolls:[]}});
    }
    function fromDraft(saved){
      const a=starting(saved);
      return adjust({...fresh(a.cls),name:a.name,background:a.background,skills:a.skills,kit:a.kit,prepared:a.prepared});
    }
    function actor(d,id='hero'){
      requireRule(exact(d,fields)&&['hero','ally'].includes(id),'Invalid campaign draft.');
      const scores=validateChoices(d),wizard=d.cls==='wizard';
      const a={...copy(d),id,legacy:false,level:1,scores,hitDice:1,wind:d.cls==='fighter'?1:0,
        surge:0,recovery:wizard?1:0,learned:wizard?introBook.slice():[],inventory:inventory(id,d.cls,d.kit,1)};
      const p=derive(a);
      return validate({...a,hp:p.maxHp,slots:p.maxSlots});
    }
    function members(party){
      requireRule(exact(party,[...fields,'ally']),'Choose both adventurers.');
      const {ally,...hero}=party;
      const result={hero:actor(hero),ally:actor(ally,'ally')};
      requireRule(hero.cls!=='wizard'||ally.cls!=='wizard','Choose only one wizard for this party.');
      requireRule(hero.name.toLowerCase()!==ally.name.toLowerCase(),'Give your adventurers different names.');
      return result;
    }
    function party(hero,ally){
      requireRule(exact(hero,fields),'Check your hero choices.');
      const draft={...hero,ally};
      members(draft);
      return copy(draft);
    }
    return freeze({classes,training,options:choices,defaults:fresh,adjust,fromDraft,abilityPlan,
      rollAbilities,actor,party,members,validateChoices});
  })();
  return {creator,abilities,skillAbilities,backgrounds,study,options,defaults,create,intro,starting,advanceEarly,legacy,profile,validate,toolSet,skill,equip,shortRest,longRest,levelUp};
})();
