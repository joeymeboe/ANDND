// Death House release policy. Only new selections and incoming claims use
// this layer. Replay always uses the original edition's character rules.
Characters.house43=(()=>{
  'use strict';
  const K=Characters.creator2,G=Characters.growth;
  const spells=new Set(PlayableSpells43),rituals=new Set(PlayableRituals43);
  // Automatic subclass grants remain on their owner's sheet even when a
  // book entry has no player action. A later playable registration wins.
  const heldSpells=new Set(['beacon-of-hope','spiritual-weapon','water-breathing','water-walk','zone-of-truth','revivify']);
  const heldRituals=new Set(['beast-sense','speak-with-animals','water-breathing','water-walk']);
  function inactiveSpell(id,ritual=false){
    return (ritual?heldRituals:heldSpells).has(id)&&!(ritual?rituals:spells).has(id);
  }
  const paths={
    barbarian:['path-of-the-totem-warrior'],bard:['college-of-lore'],
    druid:['circle-of-the-land'],fighter:['champion','battle-master','eldritch-knight'],
    monk:['way-of-the-open-hand','way-of-the-four-elements'],
    paladin:['oath-of-devotion','oath-of-vengeance'],ranger:['hunter'],
    rogue:['assassin','mastermind'],wizard:['school-of-evocation']
  };
  const special={
    'growth-maneuvers':['precision-attack','lunging-attack','trip-attack','goading-attack','distracting-strike'],
    'growth-discipline':['fist-of-unbroken-air','water-whip'],
    'growth-prey':['colossus-slayer'],'growth-boon':['tome'],
    'growth-land':['coast','desert','forest','grassland','swamp'],
    'growth-invocations':['armor-of-shadows','beguiling-influence','eldritch-sight','fiendish-vigor',
      'agonizing-blast','eldritch-spear','book-of-ancient-secrets']
  };
  // The full sheet schema needs these fields. Retain its deterministic
  // defaults privately, without presenting nonfunctional player choices.
  const fixed={'class-terrain':'Favored terrain is inactive inside Death House.',
    'growth-metamagic':'Metamagic is unavailable in this playtest.'};
  const inactive=new Set(('slow-fall stunning-strike destroy-undead-cr-half wild-shape-cr-half-swim bardic-inspiration-d8 '+'natural-explorer wild-magic-surge wild-shape '+
    'metamagic careful-spell distant-spell song-of-rest cutting-words turn-undead primeval-awareness '+
    'deflect-missiles spirit-seeker weapon-bond elemental-attunement knowledge-of-the-ages '+
    'charm-animals-and-plants invoke-duplicity turn-the-unholy abjure-enemy').split(' '));
  if(typeof RacialFeat10!=='undefined')for(const pool of RacialFeat10.held)inactive.add(pool);
  const spellField=f=>f.group==='Spells'||['class-nature-cantrip','origin-cantrip'].includes(f.id);
  // One material policy at selection and use. An ancestry-only grant
  // needs an actual pouch. Class foci pay only for that class's magic.
  function sensoryMaterial(a,learned,spent){
    const foci=a.cls==='bard'?['bagpipes','drum','dulcimer','flute','lute','lyre','horn','panflute','shawm','viol']:
      ['wizard','sorcerer','warlock'].includes(a.cls)?['crystal','orb','rod','staff','wand']:[];
    return a.inventory.some(i=>i.quantity>0&&i.id!==spent&&
      (i.type==='components'||learned&&foci.includes(i.type)));
  }
  // Advisory only. Draft inventory describes starting gear. The field
  // reader rechecks ownership, spent items, target and method at use.
  function missingGear(a,id){
    const missing=[];
    if(a.cls==='wizard'&&rituals.has(id)&&!a.inventory.some(i=>i.type==='book'&&i.quantity>0))
      missing.push('Ritual needs a spellbook');
    if(id==='identify'&&['bard','wizard','warlock'].includes(a.cls)&&!sensoryMaterial(a,true))
      missing.push('Identify needs a class focus or component pouch');
    return missing;
  }
  function restrict(f,a,held,picks){
    const id=f.id;
    if(Object.hasOwn(fixed,id))return {...f,locked:fixed[id]};
    const allowed=id==='growth-subclass'?paths[a.cls]:special[id];
    if(!allowed&&!spellField(f))return f;
    const has=type=>a.inventory.some(i=>i.type===type&&i.quantity>0);
    const disabled={};
    for(const key of Object.keys(f.options)){
      const outsideClass=key==='jims-magic-missile'&&a.cls!=='wizard'||key==='ceremony'&&a.cls!=='cleric'&&
        !(a.cls==='paladin'&&id==='growth-spell-prepared'&&!held?.includes('ceremony-paladin'))||
        key==='silvery-barbs'&&!['wizard','sorcerer','bard'].includes(a.cls)||
        key==='illusory-script'&&!['wizard','warlock','bard'].includes(a.cls)||
        key==='disguise-self'&&!['wizard','sorcerer','bard','cleric'].includes(a.cls)||
        key==='frost-fingers'&&a.cls!=='wizard'||
        key==='tashas-caustic-brew'&&!['sorcerer','wizard'].includes(a.cls);
      if(outsideClass||(allowed?!allowed.includes(key):key!=='none'&&
         (held?.includes(key)||(key==='compelled-duel'||key==='zephyr-strike'||key==='grease'||key==='entangle'||key==='absorb-elements'||key==='protection-from-evil-and-good'||key==='thunderclap'||key==='mirror-image'||key==='dancing-lights'||key==='minor-illusion'||key==='comprehend-languages'||key==='silent-image')&&a.cls==='tarocchi'||key==='chaos-bolt'&&a.cls!=='sorcerer'||!(id==='growth-spell-rituals'?rituals:spells).has(key))))disabled[key]='Unavailable';
      else if((key==='dancing-lights'||key==='minor-illusion'||key==='comprehend-languages'||key==='silent-image')&&!sensoryMaterial(a,id!=='origin-cantrip'))
        disabled[key]=id==='origin-cantrip'?'Needs a component pouch':'Needs a class focus or component pouch';
      else if((key==='grease'||key==='tashas-caustic-brew')&&!sensoryMaterial(a,true))disabled[key]='Needs a focus or component pouch';
      else if(key==='jims-magic-missile'&&(!has('book')||K.profile(a).copper<100))
        disabled[key]='Needs a spellbook and 1 gp left over';
      else if(key==='ceremony'&&(!has('silver-25')||!has('vial')||
        !a.inventory.some(i=>i.type==='water'||i.contents?.some(j=>j.type==='water'))))
        disabled[key]='Buy powdered silver (25 gp), a vial and a full waterskin';
      else if(key==='illusory-script'&&(!has('lead-based-ink')||!has('pen')||!has('paper')&&!has('parchment')))
        disabled[key]='Buy lead-based ink (10 gp), ink pen and paper or parchment';
      else if(key==='protection-from-evil-and-good'&&!has('holy-water')&&
        !(has('silver-25')&&has('vial')&&has('water')&&
          (a.cls==='cleric'&&a.prepared?.includes('ceremony')||
           !held?.includes('ceremony-paladin')&&['cleric','paladin'].includes(a.cls)&&
           id==='growth-spell-prepared'&&picks[id]?.includes('ceremony'))))
        disabled[key]=!held?.includes('ceremony-paladin')&&['cleric','paladin'].includes(a.cls)&&
          has('silver-25')&&has('vial')&&has('water')?'Prepare Ceremony first or carry holy water':'Needs holy water (25 gp)';
      else if(key==='chromatic-orb'&&!has('diamond-50'))disabled[key]='Needs a 50 gp diamond';
      else if(key==='identify'&&!has('pearl-100'))disabled[key]='Needs a 100 gp pearl';
    }
    return {...f,disabled};
  }
  // Rebuild dependent menus after each repair. In particular the Wizard's
  // preparation list depends on the book, and the book can change with gear.
  function plan(read,input,held){
    let picks=input;
    for(let pass=0;pass<32;pass++){
      const {actor,fields,picks:values}=read(picks);
      const options=fields.map(f=>restrict(f,actor,held,values));
      let changed=false;
      for(const f of options){
        if(!f.locked&&!f.disabled)continue;
        const current=values[f.id];
        const pool=Object.keys(f.options).filter(k=>!Object.hasOwn(f.disabled||{},k));
        const repaired=[...new Set([...(f.locked?[]:current.filter(k=>pool.includes(k))),...pool])].slice(0,f.count);
        if(repaired.length!==f.count)throw Error('Insufficient available options for '+f.label+'.');
        if(!K.sameRecord(current,repaired)){
          picks={...values,[f.id]:repaired};
          changed=true;
          break;
        }
      }
      if(!changed)return {fields:options,picks:values};
    }
    throw Error('Check the dependent choices.');
  }
  const creation=d=>plan(picks=>{
    const candidate=K.adjust({...d,picks});
    const {actor}=K.review({...candidate,name:'Traveler'});
    return {...K.options(candidate),actor,picks:candidate.picks};
  },d.picks);
  const adjust=d=>({...K.adjust(d),picks:creation(d).picks});
  const level=(actor,n,picks={},held)=>plan(p=>({...G.options(actor,n,p),actor}),picks,held);
  function check(picks,expected){
    if(!K.sameRecord(picks,expected))throw Error('Choose available abilities for this playtest.');
  }
  function checkParty(d){
    const {ally,...hero}=d;
    for(const a of [hero,ally])check(a.picks,creation(a).picks);
  }
  function checkAdvance(actor,step){
    check(step.picks,level(actor,step.level,step.picks).picks);
  }
  const creator=Object.freeze({...K,adjust,defaults:c=>adjust(K.defaults(c)),
    options:d=>({origins:K.origins,backgrounds:K.backgrounds,fields:creation(d).fields}),
    fromDraft:d=>adjust(K.fromDraft(d)),
    party:(a,b,values={})=>{const d=K.party(a,b,values);checkParty(d);return d}});
  return Object.freeze({creator,level,inactiveSpell,sensoryMaterial,missingGear,checkParty,checkAdvance,inactive:(id,path)=>inactive.has(id)||path==='assassin'&&id==='uncanny-dodge'});
})();
