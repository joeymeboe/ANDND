// Shared, choice-only 2014 campaign builder. Never upgrade an existing party
// by inference. The area and submitted choices must explicitly agree on edition.
Characters.creator2=(()=>{
  'use strict';
  const racial=typeof RacialFeat10==='undefined'?null:RacialFeat10;
  const mystic=typeof MysticBuilder==='undefined'?null:MysticBuilder;
  const classes=mystic?Object.freeze({...CreatorClasses.classes,mystic:'Mystic'}):CreatorClasses.classes;
  const {races:origins,backgrounds}=CreatorOrigins;
  const keys=['creator','cls','name','origin','background','ability','picks'];
  const own=(obj,id)=>Object.hasOwn(obj,id);
  const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const exact=(obj,list)=>record(obj)&&Object.keys(obj).length===list.length&&list.every(k=>own(obj,k));
  const copy=x=>JSON.parse(JSON.stringify(x));
  function requireChoice(ok,message){if(!ok)throw Error(message)}
  // The relay sorts record keys. Arrays, on the other hand, preserve order.
  const same=(a,b)=>Array.isArray(b)?Array.isArray(a)&&a.length===b.length&&
    Object.keys(a).length===b.length&&b.every((v,i)=>own(a,i)&&same(a[i],v)):
    record(b)?exact(a,Object.keys(b))&&Object.keys(b).every(k=>same(a[k],b[k])):a===b;
  const safeText=(s,n)=>typeof s==='string'&&s.length<=n&&!/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(s);
  const textFields=['Personality','Ideals','Bonds','Flaws'];
  const alignments={'':'Unspecified',LG:'Lawful good',NG:'Neutral good',CG:'Chaotic good',
    LN:'Lawful neutral',N:'Neutral',CN:'Chaotic neutral',LE:'Lawful evil',NE:'Neutral evil',CE:'Chaotic evil'};
  const starters={
    ...(mystic?{mystic:['Sage','Hermit',[8,14,13,15,12,10]]}:{}),
    ...(classes.tarocchi?{tarocchi:['Vesper','Charlatan',[8,13,14,12,10,15]],pugilist:['Bram','Urchin',[15,13,14,8,12,10]]}:{}),
    barbarian:['Bryn','Outlander',[15,13,14,8,12,10]], bard:['Lark','Entertainer',[8,14,13,12,10,15]],
    cleric:['Cora','Acolyte',[13,12,14,8,15,10]], druid:['Fern','Hermit',[10,13,14,12,15,8]],
    fighter:['Rowan','Soldier',[15,13,14,8,12,10]], monk:['Ren','Hermit',[12,15,13,10,14,8]],
    paladin:['Galen','Noble',[15,10,13,8,12,14]], ranger:['Ash','Outlander',[12,15,13,10,14,8]],
    rogue:['Vale','Urchin',[8,15,13,14,12,10]], sorcerer:['Ember','Charlatan',[10,13,14,8,12,15]],
    warlock:['Grey','Charlatan',[10,14,13,12,8,15]], wizard:['Elara','Sage',[8,14,13,15,12,10]]
  };
  function abilityPlan(ability,draft){
    const result=Characters.creator.abilityPlan(ability);
    if(!draft)return result;
    const o=CreatorOrigins.resolve({...draft,ability});
    racial?.prepare(draft,o);
    const {scores,bonuses}=o;
    return {...result,scores,bonuses};
  }
  function collect(d,id){
    requireChoice(d?.creator===2&&typeof d.cls==='string'&&own(classes,d.cls),'Choose a supported class.');
    requireChoice(['hero','ally'].includes(id),'Choose an adventurer.');
    Characters.creator.abilityPlan(d.ability);
    const origin=CreatorOrigins.resolve(d);
    racial?.prepare(d,origin);
    const training=CreatorClasses.resolve(d,origin);
    const gear=CreatorGear.resolve(d,{...origin,features:union(origin.features,training.features),
      subclass:training.subclass,fightingStyle:training.fightingStyle,
      heavyArmor:training.armor.includes('heavy'),martialWeapons:training.weapons.includes('martial')},id);
    const fields=[...origin.fields,...training.fields,...gear.fields];
    const picks={...origin.picks,...training.picks,...gear.picks};
    racial?.select(d,origin,training,picks,gear);
    addStory(d,fields,picks);
    return {fields,picks,origin,training,gear};
  }
  function addStory(d,fields,picks){
    const alignment=d.picks?.['note-alignment']?.[0];
    fields.push({id:'note-alignment',label:'Alignment',count:1,options:{...alignments},group:'Story'});
    picks['note-alignment']=[typeof alignment==='string'&&own(alignments,alignment)?alignment:''];
    for(const label of textFields){
      const key='note-'+label.toLowerCase(),value=d.picks?.[key]?.[0]??'';
      requireChoice(safeText(value,80),'Use at most 80 plain characters per note.');
      fields.push({id:key,label,count:1,type:'text',maxlength:80,group:'Story'});
      picks[key]=[value];
    }
  }
  function options(d){
    if(mystic&&d.cls==='mystic')return {origins,backgrounds,fields:mystic.start(d).fields};
    return {origins,backgrounds,fields:collect(d,'hero').fields};
  }
  function adjust(d){
    if(mystic&&d.cls==='mystic')return mystic.start(d).draft;
    const {picks}=collect(d,'hero');
    return copy({creator:2,cls:d.cls,name:d.name,origin:d.origin,background:d.background,ability:d.ability,picks});
  }
  function defaults(cls='fighter'){
    requireChoice(typeof cls==='string'&&own(starters,cls),'Choose an available class.');
    const [name,background,values]=starters[cls];
    const base=Object.fromEntries(Characters.abilities.map((k,i)=>[k,values[i]]));
    return adjust({creator:2,cls,name,origin:'Human',background,ability:{method:'standard',base,rolls:[]},picks:{}});
  }
  const union=(a,b)=>[...new Set([...a,...b])];
  // Durable campaign data only accepts integers. Keep decimal pounds in the
  // editor view and store hundredths on actors, including bundled items.
  function packed({weight,contents,...row}){
    return {...row,weightHundredths:weight===null?null:Math.round(weight*100),
      ...(contents?{contents:contents.map(packed)}:{})};
  }
  function review(d,id='hero'){
    requireChoice(exact(d,keys)&&record(d.picks),'Submit only the required character choices.');
    requireChoice(safeText(d.name,30)&&d.name.trim()===d.name&&d.name,'Enter a name of 1–30 characters.');
    if(mystic&&d.cls==='mystic')return mystic.review(d,id);
    const {fields,picks,origin:o,training:t,gear:g}=collect(d,id);
    for(const f of fields)requireChoice(own(d.picks,f.id)&&same(d.picks[f.id],picks[f.id]),'Check '+f.label+'.');
    requireChoice(same(d.picks,picks),'Remove choices that no longer apply.');
    const trained=[...o.skills,...t.skills],tools=[...o.tools,...t.tools],languages=[...o.languages,...t.languages];
    for(const list of [trained,tools,languages])requireChoice(list.length===new Set(list).size,'Replace duplicate training.');
    const proficiency=2,mods={},saves={},skills={};
    for(const k of Characters.abilities){
      mods[k]=Math.floor((o.scores[k]-10)/2);
      saves[k]=mods[k]+(t.saves.includes(k)?proficiency:0);
    }
    for(const [name,k] of Object.entries(Characters.skillAbilities))
      skills[name]=mods[k]+(trained.includes(name)?proficiency:0)+(t.expertise.includes(name)?proficiency:0);
    const maxHp=Math.max(1,t.hitDie+mods.con+o.hpPerLevel+(t.hpPerLevel||0));
    const resources={},limits={...t.resources};
    if(o.features.includes('relentless-endurance'))limits['relentless-endurance']={max:1,reset:'long-rest'};
    if(o.breath)limits['breath-weapon']={max:1,reset:'short-rest'};
    for(const [k,r] of Object.entries(limits)){
      // The tactical and rest engines already debit these top-level counters.
      if(k!=='second-wind'&&k!=='arcane-recovery')resources[k]=Math.max(0,r.max);
    }
    const actor={...d,id,legacy:false,level:1,kit:g.kit,scores:o.scores,skills:t.skills,expertise:t.expertise,
      cantrips:t.cantrips,prepared:t.prepared,learned:t.learned,slots:t.slots,inventory:g.inventory.map(packed),
      subclass:t.subclass,alwaysPrepared:t.alwaysPrepared,
      hp:maxHp,hitDice:1,wind:d.cls==='fighter'?1:0,surge:0,recovery:d.cls==='wizard'?1:0,resources};
    const w=g.attack,spellAttack=t.casting?mods[t.casting]+proficiency:0;
    const profile={creator:2,id,cls:d.cls,name:d.name,level:1,kit:g.kit,mods,saves,skills,trained,proficiency,
      saveProficiencies:t.saves,strSave:saves.str,dexSave:saves.dex,conSave:saves.con,
      speed:g.speed/5,maxHp,hitDie:t.hitDie,ac:g.ac,initiative:mods.dex,stealthDisadvantage:!!g.stealthDisadvantage,
      attack:w.bonus,damage:w.damage,crit:20,dice:w.dice,die:w.die,weapon:w.name,primary:w,attacks:g.attacks,
      shield:g.shield,canShield:g.canShield,ammoMax:g.ammoMax,
      ...(g.inventory.some(i=>i.type==='diamond-50'&&i.quantity>0)?{orbDiamond:true}:{}),
      ...(Object.keys(g.ammoMax).length?{fullLoadHundredths:Math.round(100*g.load)}:{}),
      spellAttack,dc:t.casting?8+spellAttack:0,maxPrepared:t.prepared.length,prepared:union(t.cantrips,t.prepared),
      maxSlots:t.slots,expertise:t.expertise,tools,toolNames:tools.map(k=>CreatorOrigins.toolOptions[k]||k),
      languages,features:union(o.features,t.features),
      traits:union(o.traits,t.traits),innate:o.spells,innateCasting:o.casting,casting:t.casting,
      subclass:t.subclass,style:t.fightingStyle,backgroundFeature:o.backgroundFeature,
      loadHundredths:Math.round(100*g.load),capacity:g.capacity,copper:g.copper,darkvision:o.darkvision,size:o.size,
      resistances:o.resistances,breath:o.breath,resourceLimits:limits,actions:t.actions,rituals:t.rituals};
    if(d.cls==='pugilist')actor.pugilist=Pugilist44.state(1);
    if(d.cls==='tarocchi')actor.cards=TarocchiDeck44.create(1,id);
    racial?.award(actor,profile);
    return copy({actor,profile,origin:o,training:t,gear:g});
  }
  function accepted(d,id,values={}){
    const result=review(d,id);
    requireChoice(!result.actor.racialAward||values.racialFeat===true,'Enable the racial feat rule before choosing a racial feat.');
    if(values.carry!==undefined){
      const load=CarryWeight.creation(result,values);
      requireChoice(!load.over,'Reduce the carried load before starting.');
      if(result.gear.overCapacity)result.actor.issuedCarry=load.mode;
    }else requireChoice(!result.gear.overCapacity,'Reduce the carried load before starting.');
    return result;
  }
  const actor=(d,id='hero',values={})=>accepted(d,id,values).actor;
  const validateChoices=d=>actor(d).scores;
  const choicesOf=a=>Object.fromEntries(keys.map(k=>[k,a[k]]));
  const count=(value,limit)=>Number.isSafeInteger(value)&&value>=0&&value<=limit;
  // The inventory is the original package manifest. The optional balance
  // stores individual units only after an expenditure. Rests never refill it.
  function ammoCounts(value,max){
    requireChoice(exact(value,Object.keys(max))&&Object.keys(max).every(id=>count(value[id],max[id])),
      'Invalid ammunition balance.');
    return value;
  }
  function setAmmo(a,remaining,max){
    ammoCounts(remaining,max);
    if(same(remaining,max))delete a.ammo;
    else a.ammo={...remaining};
  }
  function syncAmmo(a,u){
    if(a.creator!==2)return;
    const max=CreatorGear.ammoMax(a.inventory);
    requireChoice(u.id===a.id&&same(u.profile.ammoMax,max),'Equipment owner mismatch.');
    const after=own(u,'ammo')?ammoCounts(u.ammo,max):max;
    const before=own(a,'ammo')?ammoCounts(a.ammo,max):max;
    requireChoice(Object.keys(max).every(id=>after[id]<=before[id]),'Unexpected ammunition gain.');
    setAmmo(a,after,max);
  }
  // Persist only deviations from the issued kit. A free interaction,
  // off-hand attack opportunity or temporary enchantment belongs to the
  // encounter, and is never a durable equipment selection.
  const heldFields=['readyWeapon','secondWeapon','shieldWorn'];
  function heldItems(u){
    return Object.fromEntries(heldFields.filter(k=>own(u,k)).map(k=>[k,u[k]]));
  }
  function matchesLoadout(a,u){
    return same(own(a,'loadout')?a.loadout:{},heldItems(u));
  }
  function syncLoadout(a,u){
    if(a.creator!==2)return;
    requireChoice(a.id===u.id&&u.profile.id===a.id&&u.profile.creator===2,'Equipment owner mismatch.');
    if(matchesLoadout(a,u))return;
    const items=heldItems(u),p=profile(a,true);
    requireChoice(same(p,u.profile),'Equipment does not match the issued kit.');
    if(Object.keys(items).length){
      equipped(p,items);
      a.loadout=items;
    }else delete a.loadout;
  }
  // 2014 PHB, Equipment and Two-Weapon Fighting. Identical item IDs
  // require two physical copies in the original owner's inventory.
  // https://rpg.stackexchange.com/questions/120599/
  function equipped(p,items){
    requireChoice(record(items)&&Object.keys(items).length&&same(items,heldItems(items)),
      'Invalid equipment selection.');
    const changed=own(items,'readyWeapon'),paired=own(items,'secondWeapon');
    const held=changed?p.attacks.find(w=>w.id===items.readyWeapon):p.primary;
    const guard=own(items,'shieldWorn')?items.shieldWorn:p.shield;
    requireChoice(held&&(!changed||held.id!==p.primary.id)&&
      (!own(items,'shieldWorn')||guard===!p.shield)&&(!guard||p.canShield&&!held.twoHanded&&!held.ammo),
      'Incompatible held item or shield.');
    if(paired){
      const other=p.attacks.find(w=>w.id===items.secondWeapon);
      const light=w=>w?.kind==='melee'&&w.light;
      requireChoice(!guard&&light(held)&&light(other)&&(other.id!==held.id||held.copies>=2),
        'Incompatible second item.');
    }
    const primary=paired&&held.dueling?{...held,damage:held.damage-2,dueling:false}:held;
    return {primary,shield:guard,ac:p.ac+2*(Number(guard)-Number(p.shield)),weapon:primary.name,
      attack:primary.bonus,damage:primary.damage,dice:primary.dice,die:primary.die};
  }
  // One search after victory, rounded down per actor and ammunition type.
  // Square owns the location, elapsed minute and one-use receipt.
  function ammoRecovery(b){
    const result={};
    if(b?.result!=='victory')return result;
    for(const id of ['hero','ally']){
      const u=b.units[id];
      if(!u?.hp||u.dead||u.profile.creator!==2||!u.ammoSpent)continue;
      const max=u.profile.ammoMax,remaining=ammoCounts(u.ammo,max);
      requireChoice(u.id===id&&record(u.ammoSpent),'Invalid ammunition owner.');
      for(const [type,spent] of Object.entries(u.ammoSpent)){
        requireChoice(own(max,type)&&count(spent,max[type]-remaining[type]),'Invalid ammunition spent.');
        const found=Math.floor(spent/2);
        if(found)(result[id]??={})[type]=found;
      }
    }
    return result;
  }
  function recoverAmmo(a,counts){
    requireChoice(a.creator===2&&a.hp>0&&!a.dead&&record(counts)&&Object.keys(counts).length,
      'No ammunition to recover.');
    const max=CreatorGear.ammoMax(a.inventory);
    const after={...ammoCounts(a.ammo,max)};
    for(const [type,n] of Object.entries(counts)){
      requireChoice(own(max,type)&&n>0&&count(n,max[type]-after[type]),'Invalid ammunition recovery.');
      after[type]+=n;
    }
    setAmmo(a,after,max);
  }
  // Always apply exhaustion to a freshly rebuilt maximum. Recovering an
  // odd maximum must restore the point lost to rounding, too.
  const fatigue=a=>a.pugilist?.exhaustion??a.cardFatigue??0;
  const fatigueMax=(full,level)=>level>=4?Math.floor(full/2):full;
  function setFatigue(a,n){
    const pug=a.cls==='pugilist';
    requireChoice(a.creator===2&&(pug||a.cls==='tarocchi'&&a.subclass==='mau')&&count(n,6),
      'Invalid class exhaustion.');
    if(pug)a.pugilist.exhaustion=n;
    else if(n)a.cardFatigue=n;
    else delete a.cardFatigue;
    // Dig Deep may already have expired in a room timer. Rebuild with
    // zero HP so a previously valid balance can be clamped exactly once.
    if(n>=4)a.hp=Math.min(a.hp,profile({...a,hp:0}).maxHp);
  }
  function profile(a,tactical=false){
    const start=accepted(choicesOf(a),a.id,{carry:a.issuedCarry,racialFeat:!!a.racialAward});
    const {actor:base,profile:p}=own(a,'advances')?Characters.growth.rebuild(start,a.advances,a.preparedAt):start;
    for(const k of ['hp','hitDice','wind','surge','recovery']){
      requireChoice(count(a[k],base[k]),'Invalid character resource.');
      base[k]=a[k];
    }
    requireChoice(Array.isArray(a.slots)&&base.slots.every((n,i)=>count(a.slots[i],n)),'Invalid spell slots.');
    base.slots=base.slots.map((_,i)=>a.slots[i]);
    if(a.cls==='pugilist'&&a.tripleMoxie===true){
      base.tripleMoxie=true;
      if(base.level>=2)p.resourceLimits.moxie.max=base.resources.moxie*=3;
    }
    if(a.cls==='pugilist'&&a.moxieDebt){
      requireChoice(!a.tripleMoxie&&a.resources.moxie===0&&count(a.moxieDebt,2*base.resources.moxie),'Invalid spent Moxie.');
      base.moxieDebt=a.moxieDebt;
    }
    if(a.cls==='mystic'&&a.triplePsi===true){
      base.triplePsi=true;
      p.resourceLimits.psi.max=p.mystic.maxPsi=base.resources.psi*=3;
    }
    if(a.cls==='mystic'&&a.psiDebt){
      requireChoice(!a.triplePsi&&a.resources.psi===0&&count(a.psiDebt,2*base.resources.psi),'Invalid spent psi.');
      base.psiDebt=a.psiDebt;
    }
    for(const [k,limit] of Object.entries(base.resources)){
      requireChoice(count(a.resources?.[k],limit),'Invalid class resource.');
      if(racial?.held.includes(k))requireChoice(a.resources[k]===limit,'This racial spell cannot be spent here.');
      base.resources[k]=a.resources[k];
    }
    if(a.cls==='mystic'&&own(a,'strengthOfMind')){
      const event=a.strengthOfMind;
      requireChoice(exact(event,['rest','completed','save'])&&event.save!==null,'Invalid Strength of Mind choice.');
      const {proficiencies,saves}=mystic.strengthOfMind(p,event);
      base.strengthOfMind=copy(event);
      p.saveProficiencies=proficiencies;
      p.mystic.training.saves=proficiencies.slice();
      Object.assign(p,{saves,strSave:saves.str,dexSave:saves.dex,conSave:saves.con});
    }
    if(a.cls==='pugilist'){
      Pugilist44.validateState(a.pugilist,a.level,a.subclass);
      base.pugilist=copy(a.pugilist);
    }
    if(a.cls==='tarocchi'){
      TarocchiDeck44.validate(a.cards,ExpandedClasses44.profile(p));
      base.cards=copy(a.cards);
      if(own(a,'cardTemp')){
        const cap=(a.level>=5?2:1)*a.cards.removed.length/4;
        requireChoice(a.subclass==='euchre'&&count(a.cardTemp,cap)&&a.cardTemp>0,'Invalid card protection.');
        base.cardTemp=a.cardTemp;
      }
      if(own(a,'cardFatigue')){
        requireChoice(a.subclass==='mau'&&count(a.cardFatigue,6)&&a.cardFatigue>0,'Invalid card fatigue.');
        base.cardFatigue=a.cardFatigue;
      }
    }
    p.maxHp=fatigueMax(p.maxHp,fatigue(base));
    requireChoice(a.hp<=p.maxHp,'HP exceeds the current maximum.');
    if(own(a,'ammo')){
      setAmmo(base,a.ammo,p.ammoMax);
      p.loadHundredths=CreatorGear.carriedLoad(p,a.ammo);
    }
    if(own(a,'loadout')){
      const current=equipped(p,a.loadout);
      base.loadout=heldItems(a.loadout);
      // The tactical reducer layers the same selection over the issued
      // profile. Other consumers receive the actual AC and primary attack.
      if(!tactical)Object.assign(p,current);
    }
    // These two counters are owned by Square, never accepted on the wire.
    if(own(a,'potions')&&count(a.potions,99))base.potions=a.potions;
    if(own(a,'dead')&&typeof a.dead==='boolean'&&(!a.dead||a.hp===0))base.dead=a.dead;
    requireChoice(same(a,base),'Character does not match the saved choices.');
    return p;
  }
  function seedPack(actor,seed){
    if(actor.creator===2&&actor.cls==='tarocchi')
      actor.cards=TarocchiDeck44.create(seed,actor.id);
  }
  function syncClass(a,u){
    if(a.creator!==2)return;
    if(a.cls==='tarocchi'){
      requireChoice(u.id===a.id,'Invalid pack owner.');
      TarocchiDeck44.validate(u.cards,ExpandedClasses44.profile(u.profile));
      a.cards=copy(u.cards);
      if(u.cardTemp)a.cardTemp=u.cardTemp;else delete a.cardTemp;
      if(a.subclass==='mau'){
        if(u.fatigue)a.cardFatigue=u.fatigue;
        else delete a.cardFatigue;
      }
    }else if(a.cls==='pugilist'){
      requireChoice(u.id===a.id,'Invalid class owner.');
      Pugilist44.validateState(u.pugilist,a.level,a.subclass);
      a.pugilist=copy(u.pugilist);
    }
  }
  function members(d,values={}){
    requireChoice(exact(d,[...keys,'ally']),'Choose both adventurers.');
    const {ally,...hero}=d;
    const result={hero:actor(hero,'hero',values),ally:actor(ally,'ally',values)};
    requireChoice(hero.name.normalize().toLowerCase()!==ally.name.normalize().toLowerCase(),'Give your adventurers different names.');
    return result;
  }
  function party(hero,ally,values={}){
    requireChoice(exact(hero,keys),'Check your hero choices.');
    const draft={...hero,ally};
    members(draft,values);
    return copy(draft);
  }
  function fromDraft(d){
    if(d?.creator===2){actor(d);return copy(d)}
    // An explicit new-game edit may reuse an older preset name, never its
    // grants, scores or level. Old saves continue through their original reader.
    const base=defaults(d.cls);
    if(d.name)base.name=d.name;
    return base;
  }
  function refresh(a,long,choice={}){
    const p=profile(a),prior=fatigue(a);
    if(long&&a.cls==='mystic')delete a.psiDebt;
    // A completed rest expires the old substitution even if no new save
    // was chosen. Derive numeric saves afresh on every profile rebuild.
    if(choice?.strengthOfMind!==undefined){
      requireChoice(a.cls==='mystic','Strength of Mind requires a Mystic.');
      const event={rest:long?'long':'short',completed:true,save:choice.strengthOfMind};
      mystic.strengthOfMind(p,event);
      if(event.save!==null)a.strengthOfMind=event;
      else delete a.strengthOfMind;
    }else if(a.cls==='mystic')delete a.strengthOfMind;
    for(const k of Object.keys(a.resources)){
      const r=p.resourceLimits[k];
      if(r.reset==='short-rest'||(long&&r.reset==='long-rest'))a.resources[k]=Math.max(0,r.max);
    }
    if(a.cls==='warlock')a.slots=p.maxSlots.slice();
    if(a.cls==='pugilist'){
      delete a.moxieDebt;
      Pugilist44.elapsed(a.pugilist,long?28800:3600);
      Pugilist44.rest(a.pugilist,long?'long':'short');
    }
    if(a.cls==='tarocchi'){
      const command=long?{kind:'long',ranks:choice.ranks||[]}:{kind:'short',cards:choice.cards||[]};
      const reset=TarocchiDeck44.step(a.cards,ExpandedClasses44.profile(p),command);
      a.cards=reset.state;
      if(long){
        if(reset.effect.tempHp)a.cardTemp=reset.effect.tempHp;else delete a.cardTemp;
        if(a.cardFatigue&&!--a.cardFatigue)delete a.cardFatigue;
      }
    }
    const cap=prior<4?fatigueMax(p.maxHp,fatigue(a)):fatigue(a)<4?profile(a).maxHp:p.maxHp;
    a.hp=Math.min(a.hp,cap);
    return cap;
  }
  const enabled=typeof ANDND_CREATOR_PREVIEW!=='undefined'&&ANDND_CREATOR_PREVIEW===true;
  return Object.freeze({enabled,classes,origins,backgrounds,addStory,defaults,options,adjust,abilityPlan,review,profile,
    rollAbilities:Characters.creator.rollAbilities,rollFunds:mystic?
      ((cls,draw)=>CreatorGear.rollFunds(cls==='mystic'?'tarocchi':cls,draw)):CreatorGear.rollFunds,actor,party,members,fromDraft,validateChoices,refresh,
    itemWeight:CreatorGear.itemWeight,sameRecord:same,seedPack,syncClass,syncAmmo,ammoRecovery,recoverAmmo,fatigueMax,setFatigue,
    tacticalProfile:a=>profile(a,true),syncLoadout,matchesLoadout});
})();
