// Single-class, 2014 PHB, chapters 3 and 11. Choices for the next level only.
// Tables, spellbooks, concentration-independent preparation and Pact Magic:
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes
// Class lists, school restrictions and ritual tags (pp. 1–5):
// https://media.wizards.com/2015/downloads/dnd/DnD_SpellLists_1.0.pdf
// PHB pp. 59–63 (domains), 74–75 (Knight), 86–88 (oaths), 97–98
// (Trickster), 108–111 (patrons and invocations), 118 (Illusion).
const CreatorGrowthSpells=(()=>{
  'use strict';
  const {catalog,cantrips,spells,domains,patrons,ritualSpells}=CreatorClasses;
  const ids=s=>s.split(' ');
  const union=(...lists)=>[...new Set(lists.flat())];
  const except=(list,omit)=>list.filter(id=>!omit.includes(id));
  const check=ok=>{if(!ok)throw Error('Check the spell choices for this level.')};
  const first={
    paladin:ids('bless command compelled-duel cure-wounds detect-evil-and-good detect-magic detect-poison-and-disease divine-favor heroism protection-from-evil-and-good purify-food-and-drink searing-smite shield-of-faith thunderous-smite wrathful-smite ceremony'),
    ranger:ids('alarm animal-friendship cure-wounds detect-magic detect-poison-and-disease ensnaring-strike fog-cloud goodberry hail-of-thorns hunters-mark jump longstrider speak-with-animals absorb-elements zephyr-strike')
  };
  const second={
    bard:ids('animal-messenger blindness-deafness calm-emotions cloud-of-daggers crown-of-madness detect-thoughts enhance-ability enthrall heat-metal hold-person invisibility knock lesser-restoration locate-animals-or-plants locate-object magic-mouth phantasmal-force see-invisibility shatter silence suggestion zone-of-truth'),
    cleric:ids('aid augury blindness-deafness calm-emotions continual-flame enhance-ability find-traps gentle-repose hold-person lesser-restoration locate-object prayer-of-healing protection-from-poison silence spiritual-weapon warding-bond zone-of-truth'),
    druid:ids('animal-messenger barkskin beast-sense darkvision enhance-ability find-traps flame-blade flaming-sphere gust-of-wind heat-metal hold-person lesser-restoration locate-animals-or-plants locate-object moonbeam pass-without-trace protection-from-poison spike-growth'),
    sorcerer:ids('alter-self blindness-deafness blur cloud-of-daggers crown-of-madness darkness darkvision detect-thoughts enhance-ability enlarge-reduce gust-of-wind hold-person invisibility knock levitate mirror-image misty-step phantasmal-force scorching-ray see-invisibility shatter spider-climb suggestion web aganazzars-scorcher snillocs-snowball-swarm'),
    warlock:ids('cloud-of-daggers crown-of-madness darkness enthrall hold-person invisibility mirror-image misty-step ray-of-enfeeblement shatter spider-climb suggestion'),
    wizard:ids('alter-self arcane-lock blindness-deafness blur cloud-of-daggers continual-flame crown-of-madness darkness darkvision detect-thoughts enlarge-reduce flaming-sphere gentle-repose gust-of-wind hold-person invisibility knock levitate locate-object magic-mouth magic-weapon melfs-acid-arrow mirror-image misty-step nystuls-magic-aura phantasmal-force ray-of-enfeeblement rope-trick scorching-ray see-invisibility shatter spider-climb suggestion web aganazzars-scorcher snillocs-snowball-swarm')
  };
  const domainSpells={
    life:['lesser-restoration','spiritual-weapon'],knowledge:['augury','suggestion'],
    light:['flaming-sphere','scorching-ray'],nature:['barkskin','spike-growth'],
    tempest:['gust-of-wind','shatter'],trickery:['mirror-image','pass-without-trace'],
    war:['magic-weapon','spiritual-weapon']
  };
  const patronSpells={
    fiend:['blindness-deafness','scorching-ray'],archfey:['calm-emotions','phantasmal-force'],
    'great-old-one':['detect-thoughts','phantasmal-force']
  };
  const circleSpells={
    arctic:['hold-person','spike-growth'],coast:['mirror-image','misty-step'],
    desert:['blur','silence'],forest:['barkskin','spider-climb'],
    grassland:['invisibility','pass-without-trace'],mountain:['spider-climb','spike-growth'],
    swamp:['darkness','melfs-acid-arrow'],underdark:['spider-climb','web']
  };
  const oaths={
    'oath-of-devotion':['protection-from-evil-and-good','sanctuary'],
    'oath-of-the-ancients':['ensnaring-strike','speak-with-animals'],
    'oath-of-vengeance':['bane','hunters-mark']
  };
  const schools={
    fighter:ids('alarm burning-hands chromatic-orb mage-armor magic-missile protection-from-evil-and-good shield thunderwave witch-bolt'),
    rogue:ids('charm-person color-spray disguise-self illusory-script silent-image sleep tashas-hideous-laughter')
  };
  const rituals=union(ritualSpells,ids('animal-messenger augury beast-sense gentle-repose locate-animals-or-plants magic-mouth silence'));
  const label=id=>({'blindness-deafness':'Blindness/Deafness','enlarge-reduce':'Enlarge/Reduce',none:'Keep all known spells'})[id]||
    id.replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase())
      .replace(/\b(Of|From|The|Or|And|Without)\b/g,x=>x.toLowerCase())
      .replace(/^(Melf|Nystul|Hunter|Tasha|Tenser|Snilloc|Aganazzar)s /,'$1’s ');

  // As with CreatorClasses.resolve, this produces the editor's canonical
  // choices. A claim must separately match the complete canonical picks.
  // Slots are maxima. A new prepared list takes effect at legal preparation,
  // and only the party reducer can spend or restore resources.
  function resolve(a,level,subclass,picks={}){
    const {cls}=a;
    check(Object.hasOwn(catalog,cls)&&[2,3].includes(level)&&a.level===level-1);
    const prior=a.subclass??a.picks?.['class-subclass']?.[0];
    if(prior)check(!subclass||subclass===prior);
    const path=subclass||prior;
    const third=level===3;
    const arcane=third&&((cls==='fighter'&&path==='eldritch-knight')||(cls==='rogue'&&path==='arcane-trickster'));
    const casting=arcane?'int':cls==='paladin'?'cha':cls==='ranger'?'wis':catalog[cls].casting;
    const out={fields:[],picks:{},casting,cantrips:a.cantrips.slice(),learned:[],prepared:[],
      alwaysPrepared:[],expanded:[],bonusCantrips:[],rituals:[],slots:[0,0,0],maxPrepared:0,selectable:0,slotReset:null};
    if(!casting)return out;
    const pick=(suffix,title,options,count,defaults=[])=>{
      const id='growth-spell-'+suffix,values=Array.isArray(picks[id])?picks[id]:[];
      const selected=union(values.filter(x=>typeof x==='string'),defaults,options)
        .filter(x=>options.includes(x)).slice(0,count);
      check(selected.length===count);
      out.fields.push({id,label:title,group:'Spells',count,options:Object.fromEntries(options.map(x=>[x,label(x)]))});
      out.picks[id]=selected;
      return selected.slice();
    };
    const bonus=(options,n=1)=>{
      out.bonusCantrips=pick('bonus-cantrips','Additional cantrips',except(options,out.cantrips),n);
    };
    const pact=cls==='warlock',half=Object.hasOwn(first,cls);
    out.slotReset=pact?'short-rest':'long-rest';
    out.slots=pact?(third?[0,2,0]:[2,0,0]):arcane?[2,0,0]:half?[level,0,0]:third?[4,2,0]:[3,0,0];
    if(arcane){
      const trickster=cls==='rogue';
      if(trickster)out.cantrips.push('mage-hand');
      out.cantrips.push(...pick('cantrips','Wizard cantrips',except(cantrips.wizard,out.cantrips),2));
      const restricted=pick('school',trickster?'Enchantment or illusion':'Abjuration or evocation',schools[cls],2);
      out.learned=[...restricted,...pick('free','Any 1st-level wizard spell',except(spells.wizard,restricted),1)];
      out.prepared=out.learned.slice();
      out.maxPrepared=out.prepared.length;
      return out;
    }
    if(cls==='cleric'){
      check(Object.hasOwn(domains,path));
      out.alwaysPrepared=union(domains[path],third?domainSpells[path]:[]);
    }else if(cls==='druid'&&path==='circle-of-the-land'){
      if(third){
        const land=picks['growth-land']?.[0];
        check(Object.hasOwn(circleSpells,land));
        out.alwaysPrepared=circleSpells[land].slice();
      }else bonus(cantrips.druid);
    }else if(cls==='paladin'&&third){
      check(Object.hasOwn(oaths,path));
      out.alwaysPrepared=oaths[path].slice();
    }else if(cls==='wizard'&&!third&&path==='school-of-illusion'){
      const innate=a.innate?.includes('minor-illusion')||a.picks?.['origin-cantrip']?.[0]==='minor-illusion'||
        a.picks?.['origin-subrace']?.[0]==='Forest';
      if(innate||out.cantrips.includes('minor-illusion'))bonus(except(cantrips.wizard,['minor-illusion']));
      else out.bonusCantrips=['minor-illusion'];
    }else if(pact){
      check(Object.hasOwn(patrons,path));
      out.expanded=union(patrons[path],third?patronSpells[path]:[]);
      if(third){
        const boon=picks['growth-boon']?.[0],book=picks['growth-invocations']?.includes('book-of-ancient-secrets');
        check(['blade','chain','tome'].includes(boon)&&(!book||boon==='tome'));
        if(boon==='chain'){
          out.alwaysPrepared=['find-familiar'];
          out.rituals=['find-familiar'];
        }else if(boon==='tome'){
          bonus(union(...Object.values(cantrips)),3);
          if(book)out.rituals=pick('rituals','Book of Ancient Secrets',ritualSpells,2);
        }
      }
    }
    out.cantrips.push(...out.bonusCantrips);
    const pool=union(half?first[cls]:spells[cls],third&&!half?second[cls]:[],out.expanded);
    if(catalog[cls].known||cls==='ranger'){
      const old=a.learned;
      const total=cls==='ranger'?level:catalog[cls].known+level-1;
      check(old.length===(cls==='ranger'&&!third?0:total-1)&&union(old).length===old.length&&old.every(s=>pool.includes(s)));
      const remove=old.length?pick('replace','Replace one known spell',['none',...old],1)[0]:'none';
      const retained=old.filter(x=>x!==remove);
      const added=pick('learn','Learn spells',except(pool,old),total-retained.length);
      out.learned=[...retained,...added];
      out.prepared=union(out.learned,out.alwaysPrepared);
    }else{
      if(cls==='wizard'){
        const extra=pick('book','Add to your spellbook',except(pool,a.learned),2);
        out.learned=[...a.learned,...extra];
      }else out.learned=union(pool,out.alwaysPrepared);
      const mod=Math.floor((a.scores[casting]-10)/2);
      out.selectable=Math.max(1,mod+(half?Math.floor(level/2):level));
      const prepared=pick('prepared','Prepared spells',except(out.learned,out.alwaysPrepared),out.selectable,a.prepared);
      out.prepared=[...prepared,...out.alwaysPrepared];
    }
    out.maxPrepared=out.prepared.length;
    if(['bard','cleric','druid','wizard'].includes(cls)||pact&&out.rituals.length===2){
      const source=cls==='wizard'?out.learned:out.prepared;
      out.rituals=union(out.rituals,source.filter(s=>rituals.includes(s)||cls==='cleric'&&s==='ceremony'));
    }
    return out;
  }
  // Metadata only. No addition to the legal choices or saved actor.
  function describe(cls,path,id){
    if(cls==='tarocchi'&&typeof ExpandedClasses44!=='undefined'){
      const rank=ExpandedClasses44.spells.findIndex(pool=>pool.includes(id));
      return rank<0?null:{rank,source:'Tarocchi'};
    }
    if(cls==='fighter'&&path==='eldritch-knight'){
      const rank=cantrips.wizard.includes(id)?0:spells.wizard.includes(id)?1:-1;
      return rank<0?null:{rank,source:'Eldritch Knight'};
    }
    if(!Object.hasOwn(catalog,cls))return null;
    if(cls==='warlock'){
      if(patrons[path]?.includes(id))return {rank:1,source:label(path)};
      if(patronSpells[path]?.includes(id))return {rank:2,source:label(path)};
    }
    if(cantrips[cls]?.includes(id))return {rank:0,source:label(cls)};
    if((first[cls]??spells[cls])?.includes(id))return {rank:1,source:label(cls)};
    if(second[cls]?.includes(id))return {rank:2,source:label(cls)};
    if(cls==='warlock'&&ritualSpells.includes(id))return {rank:1,source:'Book of Ancient Secrets'};
    if(cls==='warlock'&&Object.values(cantrips).some(ids=>ids.includes(id)))return {rank:0,source:'Pact of the Tome'};
    return null;
  }
  return Object.freeze({resolve,describe});
})();
