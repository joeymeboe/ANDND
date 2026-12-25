// D&D 5e (2014) spell choices. The active actor owns preparation and slots.
// Level and effect use the lowest slot, with cantrips scaled to character level.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes
const SpellData = [
  {
    id: 'fire-bolt', name: 'Fire Bolt', level: 0, action: 'Action', range: '120 ft',
    summary: '2d10 fire on hit',
    detail: 'Roll a ranged spell attack against a creature or object. A hit deals 2d10 fire and ignites flammable objects nobody wears or carries.',
    icon: 'M3 15Q3 10 11 7L22 2l-4 11q-3 8-9 8a6 6 0 0 1-6-6Z M6 15a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z M14 10l3-3'
  },
  {
    id: 'light', name: 'Light', level: 0, action: 'Action', range: 'Touch',
    summary: '20 ft of bright light',
    detail: 'Touch an object up to 10 ft across to illuminate it for 1 hour. It casts bright light out to 20 ft and dim light for another 20 ft.',
    icon: 'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0Z M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5'
  },
  {
    id: 'mage-hand', name: 'Mage Hand', level: 0, action: 'Action', range: '30 ft',
    summary: 'Move objects up to 10 lb',
    detail: 'Summon a floating hand for 1 minute. Spend an action to handle objects or open unlocked doors within 30 ft of you.',
    icon: 'M9 22C6 20 4 15 2 12q1-3 4 0l1 1V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7q0 4-3 7M9 17q1-3 4-3'
  },
  {
    id: 'ray-of-frost', name: 'Ray of Frost', level: 0, action: 'Action', range: '60 ft',
    summary: '2d8 cold, −10 ft speed',
    detail: 'Make a ranged spell attack against a creature. On a hit, deal 2d8 cold and cut its speed by 10 ft until your next turn starts.',
    icon: 'M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l4-1-1-4M17 18l-1-4 4-1M4 13l4 1-1 4M17 6l-1 4 4 1'
  },
  {
    id: 'feather-fall', name: 'Feather Fall', level: 1, action: 'Reaction', range: '60 ft',
    summary: 'Slow up to 5 falls',
    detail: 'When you or a nearby creature falls, slow up to five falling creatures in range to 60 ft per round. They take no fall damage if they land within 1 minute.',
    icon: 'M3 21 15 9M6 18C3 12 9 3 21 3q0 4-2 8l-5 2h3q-3 6-11 5ZM12 21h9'
  },
  {
    id: 'magic-missile', name: 'Magic Missile', level: 1, action: 'Action', range: '120 ft',
    summary: '3 darts, 1d4 + 1 force each',
    detail: 'Divide three darts among visible creatures. All hit together without attack rolls, dealing 1d4 + 1 force each.',
    icon: 'M2 20Q3 10 8 6M5 21Q8 12 16 8M9 22Q14 17 20 17M7 4l2-2 2 2-2 2ZM15 6l2-2 2 2-2 2ZM18 16l2-2 2 2-2 2Z'
  },
  {
    id: 'shield', name: 'Shield', level: 1, action: 'Reaction', range: 'Self',
    summary: '+5 AC, blocks Magic Missile',
    detail: 'React to an attack hitting you or Magic Missile targeting you. Gain +5 AC against that hit and ignore Magic Missile damage, with both protections lasting until your next turn starts.',
    icon: 'M12 2Q8 5 4 5v6q0 7 8 11 8-4 8-11V5Q16 5 12 2ZM12 8v8M8 12h8'
  },
  {
    id: 'invisibility', name: 'Invisibility', level: 2, action: 'Action', range: 'Touch',
    summary: 'Turn one creature invisible',
    detail: 'Touch a creature and concentrate for up to 1 hour to hide it and its gear from sight. Attacking or casting a spell ends the effect for that creature.',
    icon: 'M2 12Q4 8 7 7M10 5.5Q17 4 22 12q-1 3-4 5M15 18Q7 21 2 12M9 10a4 4 0 0 0 5 5M3 3l18 18'
  },
  {
    id: 'misty-step', name: 'Misty Step', level: 2, action: 'Bonus action', range: 'Self',
    summary: 'Teleport up to 30 ft',
    detail: 'Choose an empty space you can see within 30 ft. Teleport there without spending movement.',
    icon: 'M2 7h7a2.5 2.5 0 1 0-2.5-2.5M5 12h17m-5-5 5 5-5 5M2 17h7a2.5 2.5 0 1 1-2.5 2.5'
  },
  {
    id: 'scorching-ray', name: 'Scorching Ray', level: 2, action: 'Action', range: '120 ft',
    summary: '3 rays, 2d6 fire per hit',
    detail: 'Aim three rays at one or more opponents. Each makes its own ranged spell attack and deals 2d6 fire on a hit.',
    icon: 'M3 20 17 6m-4 0h4v4M2 13l9-9H7m4 0v4M10 22l11-11h-4m4 0v4',
    optional: true
  },
  {
    id: 'counterspell', name: 'Counterspell', level: 3, action: 'Reaction', range: '60 ft',
    summary: 'Interrupt a spell',
    detail: 'When you see a creature casting in range, stop a spell of level 3 or lower. For higher levels, pass an Intelligence check against DC 10 + spell level to stop it.',
    icon: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0ZM5.5 18.5l13-13M11 6l-1 3-3 1M13 18l1-3 3-1'
  },
  {
    id: 'fireball', name: 'Fireball', level: 3, action: 'Action', range: '150 ft',
    summary: '8d6 fire, 20 ft radius',
    detail: 'Choose a point in range. Every creature within 20 ft of it, including allies, takes 8d6 fire or half on a successful Dexterity save.',
    icon: 'M13 2 9 8 3 5l3 7-5 4h7l1 6 5-5 6 3-2-7 5-3-8-1ZM10 13l2-3 2 3-2 2Z'
  },
  {
    id: 'fly', name: 'Fly', level: 3, action: 'Action', range: 'Touch',
    summary: 'Grant 60 ft flying speed',
    detail: 'Touch a willing creature to grant 60 ft of flying speed while you concentrate for up to 10 minutes. It may fall when the spell ends.',
    icon: 'M3 19Q3 9 10 8Q18 7 22 3Q22 10 14 11H20Q19 15 12 15H16Q15 19 9 19ZM3 19Q6 13 11 12'
  }
];
// The original spell catalog also defines the legacy preparation whitelist.
// Extend only the active edition 2 spell picker, leaving that whitelist intact.
const SpellData43 = [
  {
    id:'bless', name:'Bless', level:1, action:'Action', range:'30 ft',
    summary:'Add 1d4 to attacks and saves',
    detail:'Choose one or both party members. Each gains a d4 on attack rolls and saves while you concentrate for up to 1 minute.',
    icon:'M12 2v20M2 12h20M6 6l12 12M6 18 18 6'
  },
  {
    id:'shield-of-faith', name:'Shield of Faith', level:1, action:'Bonus action', range:'60 ft',
    summary:'+2 AC for a party member',
    detail:'Protect yourself or your companion while you concentrate for up to 10 minutes.',
    icon:'M12 2L3 5v6q1 7 9 11 8-4 9-11V5ZM12 7v10M8 11h8'
  },
  {
    id:'expeditious-retreat', name:'Expeditious Retreat', level:1, action:'Bonus action', range:'Self',
    summary:'Dash now and on later turns',
    detail:'Dash immediately. While concentrating for up to 10 minutes, you can use a bonus action to Dash on later turns.',
    icon:'M4 4l8 8-8 8M12 4l8 8-8 8'
  },
  // The phone and desktop share the same names, costs and usable ranges.
  // Only the desktop applies effects. Cantrip values cover levels 1–3.
  ...[
    ['jims-magic-missile',1,'enemy','120 ft','Three ranged attacks at one foe · 1 gp · Any kept 1 cancels all and deals 3 force to you'],
    ['spare-the-dying',0,'ally','Touch','Stabilize a dying companion'],
    ['cure-wounds',1,'ally','Touch','Recover 1d8 HP per slot level plus your casting modifier'],
    ['healing-word',1,'ally','60 ft','Recover 1d4 HP per slot level plus your casting modifier'],
    ['frostbite',0,'enemy','60 ft','CON save or 1d6 cold and disadvantage on the next weapon attack before the end of its next turn'],
    ['gust',0,'enemy','30 ft','STR save or push a Medium sentinel 5 ft directly away on a level board'],
    ['primal-savagery',0,'enemy','5 ft','Melee spell attack for 1d10 acid'],
    ['sword-burst',0,'instant','Self','Each other creature within 5 ft makes a DEX save or takes 1d6 force, including companions'],
    ['toll-the-dead',0,'enemy','60 ft','WIS save or 1d8 necrotic, increasing to 1d12 if the target is missing HP'],
    ['word-of-radiance',0,'enemy','5 ft','One visible foe within 5 ft makes a CON save or takes 1d6 radiant'],
    ['acid-splash',0,'enemy','60 ft','DEX save or 1d6 acid'],
    ['blade-ward',0,'instant','Self','Resist physical weapon damage through your next turn'],
    ['chill-touch',0,'enemy','120 ft','1d8 necrotic and prevent healing for one round'],
    ['eldritch-blast',0,'enemy','120 ft','Ranged attack for 1d10 force'],
    ['poison-spray',0,'enemy','10 ft','CON save or 1d12 poison'],
    ['produce-flame',0,'enemy','30 ft','Hurl the flame immediately for 1d8 fire'],
    ['sacred-flame',0,'enemy','60 ft','DEX save without cover or 1d8 radiant'],
    ['shillelagh',0,'instant','Self','Use your casting ability and 1d8 with your wooden club or quarterstaff for 1 minute'],
    ['shocking-grasp',0,'enemy','Touch','1d8 lightning and disable reactions'],
    ['thorn-whip',0,'enemy','30 ft','1d6 piercing with a melee spell attack · Optionally pull a Large or smaller target 5 or 10 ft closer'],
    ['true-strike',0,'enemy','30 ft','Concentrate for advantage on your first attack against this target on your next turn'],
    ['vicious-mockery',0,'enemy','60 ft','WIS save or 1d4 psychic and disadvantage on the next attack'],
    ['searing-smite',1,'instant','Self','Next melee weapon hit adds 1d6 fire · At each target turn CON ends or 1d6 fire · Action to douse · Concentrate up to 1 minute'],
    ['ensnaring-strike',1,'instant','Self','Next weapon hit · STR save or restrained and 1d6 piercing each target turn · Action to try freeing · Concentrate up to 1 minute'],
    ['thunderous-smite',1,'instant','Self','Next melee weapon hit adds 2d6 thunder · STR save or pushed 10 ft and prone · Audible 300 ft · Concentrate up to 1 minute'],
    ['hail-of-thorns',1,'instant','Self','Next ranged weapon hit bursts on target and everyone within 5 ft · 1d10 piercing · DEX halves · Concentrate up to 1 minute'],
    ['divine-favor',1,'instant','Self','Add 1d4 radiant damage to weapon hits · Concentrate up to 1 minute'],
    ['dissonant-whispers',1,'enemy','60 ft','3d6 psychic · WIS save for half or spend a reaction retreating'],
    ['armor-of-agathys',1,'instant','Self','Gain 5 temporary HP per slot level and chill melee attackers for 1 hour'],
    ['bane',1,'enemy','30 ft','CHA save or subtract 1d4 from attacks and saves · Concentrate up to 1 minute'],
    ['faerie-fire',1,'cell','60 ft','20 ft cube · DEX save or grant advantage to attackers · Concentrate up to 1 minute'],
    ['false-life',1,'instant','Self','Gain 1d4 + 4 temporary HP for 1 hour'],
    ['longstrider',1,'ally','Touch','Gain 10 ft of speed for 1 hour'],
    ['sanctuary',1,'ally','30 ft','Ward one ally or yourself for 1 minute · Foes must pass a WIS save to target the ward with attacks or harmful spells · No area protection · Ends on attacking, affecting a foe with a spell or damaging another creature'],
    ['mage-armor',1,'ally','Touch','Set unarmored base AC to 13 + Dexterity for 8 hours'],
    ['heroism',1,'ally','Touch','Grant temporary HP each turn · Concentrate up to 1 minute'],
    ['guiding-bolt',1,'enemy','120 ft','4d6 radiant and advantage on the next attack against the target'],
    ['chromatic-orb',1,'enemy','90 ft','Ranged spell attack · Choose the 3d8 damage type · Requires a reusable 50 gp diamond'],
    ['compelled-duel',1,'enemy','30 ft','WIS save or disadvantage attacking anyone else · Ally damage or a harmful spell against the foe ends the duel · Concentration up to 1 min'],
    ['zephyr-strike',1,'instant','Self','Move without provoking · Choose advantage on one weapon attack · +1d8 force on hit and +30 ft speed this turn even on a miss · Concentration up to 1 min'],
    ['silvery-barbs',1,'enemy','60 ft','Reaction to a visible sentinel slam or measured room hit on you · Keep the lower roll · Optional advantage on the next attack, check or save within 1 min'],
    ['frost-fingers',1,'cell','15 ft','15 ft cone · 2d8 cold · CON save for half · +1d8 per extra slot level'],
    ['tashas-caustic-brew',1,'cell','30 ft','30 × 5 ft line · DEX save or 2d4 acid per slot level at turn start · Action to scrape · Concentration up to 1 min'],
    ['entangle',1,'cell','90 ft','20 ft square · Difficult terrain · STR save or restrained · Escape with a STR check as an action · Concentration up to 1 min'],
    ['grease',1,'cell','60 ft','10 ft square · Difficult terrain · DEX save or prone on casting, entering or ending a turn there · 1 min'],
    ['absorb-elements',1,'instant','Self','Reaction to elemental damage · Resist until your next turn starts · First melee hit on that turn adds 1d6 per slot rank'],
    ['hellish-rebuke',1,'enemy','60 ft','React to damage from a visible enemy · 2d10 fire · DEX save for half'],
    ['hex',1,'enemy','90 ft','Add 1d6 necrotic to your hits and hinder one ability’s checks · Concentrate up to 1 hour'],
    ['hunters-mark',1,'enemy','90 ft','Add 1d6 damage to your weapon hits · Concentrate up to 1 hour'],
    ['inflict-wounds',1,'enemy','Touch','Melee attack for 3d10 necrotic'],
    ['ray-of-sickness',1,'enemy','60 ft','2d8 poison and a CON save against poisoning'],
    ['arms-of-hadar',1,'instant','Self','10 ft around you · 2d6 necrotic · STR save for half'],
    ['burning-hands',1,'cell','15 ft','15 ft cone · 3d6 fire · DEX save for half'],
    ['thunderwave',1,'cell','15 ft','15 ft cube · 2d8 thunder and push · CON save for half'],
    ['witch-bolt',1,'enemy','30 ft','1d12 lightning on hit · Spend later actions for 1d12 automatically · Concentrate up to 1 minute'],
    ['barkskin',2,'ally','Touch','Set a minimum AC of 16 · Concentrate up to 1 hour'],
    ['blur',2,'instant','Self','Attacks relying on sight suffer disadvantage · Concentrate up to 1 minute'],
    ['melfs-acid-arrow',2,'enemy','90 ft','4d4 acid and another 2d4 on the next turn · Half initial damage on a miss'],
    ['thunderclap',0,'instant','Self','All others within 5 ft · CON save or 1d6 thunder · Audible to 100 ft'],
    ['infestation',0,'enemy','30 ft','CON save or 1d6 poison and a random step if clear · Poison immunity prevents damage only'],
    ['green-flame-blade',0,'enemy','5 ft','Melee weapon attack · On hit, optional fire leap to another visible creature within 5 ft of the foe'],
    ['mind-sliver',0,'enemy','60 ft','INT save or 1d6 psychic and −1d4 on next save through your next turn · Psychic immunity prevents only damage'],
    ['booming-blade',0,'enemy','5 ft','Melee weapon attack · On hit, 1d8 thunder if the foe walks before your next turn'],
    ['lightning-lure',0,'enemy','15 ft','STR save or pull up to 10 ft · 1d8 lightning if it ends within 5 ft'],
    ['chaos-bolt',1,'enemy','120 ft','One attack · 2d8 + 1d6 · Choose the lower or higher d8 for the type · No leap'],
    ['ice-knife',1,'enemy','60 ft','1d10 piercing on hit · Hit or miss, 5 ft burst · DEX negates 2d6 cold (+1d6 at slot 2)'],
    ['aganazzars-scorcher',2,'cell','30 ft','30 × 5 ft line · 3d8 fire · DEX save for half'],
    ['snillocs-snowball-swarm',2,'cell','90 ft','5 ft radius · 3d6 cold · DEX save for half'],
    ['shatter',2,'cell','60 ft','10 ft radius · 3d8 thunder · CON save for half']
  ].map(([id,level,mode,range,summary])=>({
    id,level,mode,range,summary,detail:summary+'.',
    name:id==='jims-magic-missile'?'Jim’s Magic Missile':id==='green-flame-blade'?'Green-Flame Blade':id.replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase()).replace(/\b(The|Of)\b/g,w=>w.toLowerCase())
      .replace(/^(Melf|Snilloc|Aganazzar|Tasha)s /,'$1’s ').replace(/^Hunters /,'Hunter’s '),
    action:id==='silvery-barbs'||id==='absorb-elements'||id==='hellish-rebuke'?'Reaction':['zephyr-strike','compelled-duel','searing-smite','ensnaring-strike','thunderous-smite','hail-of-thorns','healing-word','divine-favor','hex','hunters-mark','shillelagh','sanctuary'].includes(id)?'Bonus action':'Action',
    icon:mode==='ally'?'M12 3v18M3 12h18':'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z'
  }))
];
// The edition 2 journal can distinguish spells with at least one game action
// from spellbook-only choices. Reaction and object actions require a trigger.
const PlayableSpells43=Object.freeze([...new Set([...SpellData.map(s=>s.id),...SpellData43.map(s=>s.id),
  'knock','ceremony','disguise-self','illusory-script','protection-from-evil-and-good','comprehend-languages','silent-image','dancing-lights','minor-illusion','control-flames','prestidigitation','druidcraft','thaumaturgy','message','create-or-destroy-water','goodberry','guidance',
  'resistance','identify','jump','darkvision','prayer-of-healing','lesser-restoration','mirror-image','aid','detect-magic','detect-evil-and-good','detect-poison-and-disease'])]);
const PlayableRituals43=Object.freeze(['ceremony','illusory-script','comprehend-languages','detect-magic','detect-poison-and-disease','identify']);
